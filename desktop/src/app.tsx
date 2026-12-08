import {
  ScrollArea,
  Separator,
  Tabs,
  TabsList,
  TabsTrigger,
  host,
  icons,
  useValue,
  type PluginContext,
} from '@hermes/plugin-sdk'
import { useId, useRef, useState, type MutableRefObject } from 'react'
import { errorMessage } from './api/errors'
import { routeKey } from './api/unifi'
import { AgentSelector } from './components/agent-selector'
import { Badge, Button, Heading, TechnicalData } from './components/primitives'
import { NoAgent, ViewError, ViewLoading } from './components/view-states'
import { useAgents } from './hooks/use-agents'
import { useUniFiQuery } from './hooks/use-unifi-query'
import { tabs, type DetailView, type View, type ViewData, type Selection } from './types'
import { date, display } from './utils/formatters'
import { ClientDetail } from './views/client-detail'
import { DeviceDetail } from './views/device-detail'
import { DeviceStats } from './views/device-stats'
import { Diagnostics } from './views/diagnostics'
import { Inventory } from './views/inventory'
import { Overview } from './views/overview'

const titles: Partial<Record<View, string>> = {
  device: 'Device details',
  'device-stats': 'Device statistics',
  client: 'Client details',
}

function ViewContent({
  view,
  data,
  change,
}: {
  view: View
  data: ViewData
  change: (next: Partial<Selection>) => void
}) {
  switch (view) {
    case 'overview':
      return <Overview data={data} />
    case 'device-stats':
      return <DeviceStats data={data} />
    case 'device':
      return <DeviceDetail data={data} />
    case 'client':
      return <ClientDetail data={data} />
    case 'diagnostics':
      return <Diagnostics data={data} />
    default:
      return (
        <>
          <Inventory
            view={view}
            data={data}
            onSelect={(site, name) =>
              change({ site, siteName: name || '', view: 'overview', offset: 0, identifier: '' })
            }
            onDetail={(target: DetailView, identifier, name) =>
              change({ view: target, identifier, detailName: name || '', offset: 0 })
            }
          />
          <p className="text-xs text-muted-foreground">
            {'Records: ' +
              display(data.count) +
              (data.total_count == null ? '' : ` / ${display(data.total_count)}`) +
              (data.complete === false ? ' · Inventory incomplete' : '')}
          </p>
        </>
      )
  }
}
export function App({ ctx }: { ctx: PluginContext }) {
  const gateway = useValue(host.state.gateway)
  const invalidation = useRef(0)
  const [reset, setReset] = useState(0)
  const agents = useAgents(ctx, () => {
    invalidation.current++
    setReset((value) => value + 1)
  })
  const { epoch, route } = agents
  return (
    <Dashboard
      key={JSON.stringify([reset, epoch, route ? routeKey(route) : null])}
      ctx={ctx}
      agents={agents}
      gateway={gateway}
      invalidation={invalidation}
    />
  )
}

function Dashboard({
  ctx,
  agents,
  gateway,
  invalidation,
}: {
  ctx: PluginContext
  agents: ReturnType<typeof useAgents>
  gateway: string
  invalidation: MutableRefObject<number>
}) {
  const { epoch, route, roster, routes, selectedKey } = agents
  const { active, current, busy, data, error, change, refresh } = useUniFiQuery(
    ctx,
    route,
    epoch,
    invalidation,
  )
  const panelId = useId()
  const { view } = active
  const title = titles[view] || tabs.find(([id]) => id === view)?.[1] || view
  const detail = view === 'device' || view === 'device-stats' || view === 'client'
  const activeTab = view === 'client' ? 'clients' : detail ? 'devices' : view
  return (
    <ScrollArea className="h-full min-h-0 w-full">
      <main className="mx-auto flex w-full flex-col gap-4 p-4 text-sm" style={{ maxWidth: 1440 }}>
        <header className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-xl font-semibold">UniFi Network</h1>
              <p className="text-xs text-muted-foreground">Network monitoring and diagnostics</p>
            </div>
            <Badge variant="outline">Read only</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AgentSelector
              routes={routes}
              route={route}
              loading={roster.loading}
              choose={agents.choose}
            />
            <Button onClick={() => void agents.reload()} loading={roster.loading}>
              <icons.Users aria-hidden="true" /> Reload agents
            </Button>
            <Button onClick={refresh} disabled={!route} loading={busy} variant="secondary">
              <icons.RefreshCw aria-hidden="true" /> Refresh
            </Button>
            {data && (
              <Badge highlighted>
                {data.connection === 'cloud' || view.startsWith('cloud-') ? 'Cloud' : 'Local'}
              </Badge>
            )}
          </div>
          <div className="text-xs text-muted-foreground">
            {route
              ? 'Backend: ' +
                route.targetProfile +
                ' · Gateway: ' +
                gateway +
                (current?.loadedAt ? ` · Updated ${date(current.loadedAt)}` : '')
              : 'Choose the agent configured for UniFi.'}
          </div>
        </header>
        {roster.failed && (
          <ViewError
            title="Unable to list Hermes agents"
            description="Check your connection and reload agents."
            retry={() => void agents.reload()}
          />
        )}
        <Separator />
        <Tabs
          value={activeTab}
          onValueChange={(id) => {
            const tab = tabs.find(([key]) => key === id)
            if (tab && route) change({ view: tab[0], offset: 0, identifier: '', detailName: '' })
          }}
          className="gap-4"
        >
          <TabsList aria-label="UniFi sections" className="h-auto flex-wrap justify-start">
            {tabs.map(([id, label]) => (
              <TabsTrigger
                key={id}
                value={id}
                id={`${panelId}-${id}`}
                aria-controls={panelId}
                disabled={!route}
              >
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          <div
            id={panelId}
            role="tabpanel"
            aria-labelledby={`${panelId}-${activeTab}`}
            className="flex min-w-0 flex-col gap-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Heading
                title={detail && active.detailName ? `${title} · ${active.detailName}` : title}
                caption={
                  active.site
                    ? `Site: ${active.siteName || active.site}`
                    : 'Configured or single site'
                }
              />
              <div className="flex flex-wrap gap-1">
                {active.site && (
                  <Button
                    onClick={() =>
                      change({
                        site: '',
                        siteName: '',
                        offset: 0,
                        identifier: '',
                        detailName: '',
                        view: detail ? 'devices' : view,
                      })
                    }
                  >
                    Clear site
                  </Button>
                )}
                {detail && (
                  <Button
                    onClick={() =>
                      change({ view: activeTab, identifier: '', detailName: '', offset: 0 })
                    }
                  >
                    Back to inventory
                  </Button>
                )}
              </div>
            </div>
            {error && (
              <ViewError
                title={`Unable to load ${title.toLowerCase()}`}
                description={errorMessage(error)}
                retry={refresh}
              />
            )}
            {!route && !roster.failed && (
              <NoAgent loading={roster.loading} unavailable={!!selectedKey} />
            )}
            {busy && route && <ViewLoading title={title} agent={route.profile} />}
            {data && (
              <>
                {data.fallback_reason && (
                  <p className="text-xs text-muted-foreground">
                    Cloud unavailable; using verified local fallback.
                  </p>
                )}
                <ViewContent view={view} data={data} change={change} />
                <div className="flex flex-wrap gap-2">
                  {active.offset > 0 && (
                    <Button onClick={() => change({ offset: 0 })}>First page</Button>
                  )}
                  {typeof data.next_offset === 'number' && Number.isInteger(data.next_offset) && (
                    <Button onClick={() => change({ offset: data.next_offset as number })}>
                      Next page
                    </Button>
                  )}
                </div>
                <TechnicalData data={data} />
              </>
            )}
          </div>
        </Tabs>
      </main>
    </ScrollArea>
  )
}
