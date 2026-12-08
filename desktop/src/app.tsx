import {
  ScrollArea,
  Codicon,
  gatewayActivationEpoch,
  icons,
  type PluginContext,
} from '@hermes/plugin-sdk'
import { useState, type MutableRefObject } from 'react'
import { errorMessage } from './api/errors'
import { routeKey } from './api/unifi'
import { AgentSelector } from './components/agent-selector'
import { Badge, Button, Heading, TechnicalData } from './components/primitives'
import { SectionSidebar, useCompactLayout } from './components/section-sidebar'
import { NoAgent, ViewError, ViewLoading } from './components/view-states'
import { useAgents } from './hooks/use-agents'
import { useUniFiQuery } from './hooks/use-unifi-query'
import {
  tabs,
  type DetailView,
  type DeviceFilter,
  type Tab,
  type View,
  type ViewData,
  type Selection,
} from './types'
import { date, display } from './utils/formatters'
import { ClientDetail } from './views/client-detail'
import { DeviceDetail } from './views/device-detail'
import { DeviceStats } from './views/device-stats'
import { Diagnostics } from './views/diagnostics'
import { Inventory } from './views/inventory'
import { Overview } from './views/overview'

const titles: Partial<Record<View, string>> = {
  ...Object.fromEntries(tabs),
  device: 'Device details',
  'device-stats': 'Device statistics',
  client: 'Client details',
}
const detailTabs = {
  device: 'devices',
  'device-stats': 'devices',
  client: 'clients',
} as const

type InventoryView = (typeof detailTabs)[DetailView]
type InventoryPage = { view: InventoryView; data: ViewData; offset: number }
type InventorySnapshot = InventoryPage & { site: string; epoch: number }
type Navigate = (next: Partial<Selection>) => void
type Agents = ReturnType<typeof useAgents>
type UniFiQuery = ReturnType<typeof useUniFiQuery>

function isDetailView(view: View): view is DetailView {
  return Object.hasOwn(detailTabs, view)
}

function isInventoryView(view: View): view is InventoryView {
  return view === 'devices' || view === 'clients'
}

function matchingInventory(
  inventory: InventorySnapshot | null,
  tab: Tab,
  site: string,
  epoch: number,
) {
  return inventory?.site === site &&
    inventory.epoch === epoch &&
    inventory.view === tab &&
    epoch === gatewayActivationEpoch()
    ? inventory
    : null
}

function ViewContent({
  view,
  data,
  change,
  site,
  onDevices,
}: {
  view: View
  data: ViewData
  change: Navigate
  site: string
  onDevices: (filter: DeviceFilter) => void
}) {
  switch (view) {
    case 'overview':
      return (
        <Overview
          data={data}
          onDevices={onDevices}
          onDiagnostics={() =>
            change({ view: 'diagnostics', offset: 0, identifier: '', detailName: '' })
          }
        />
      )
    case 'device-stats':
      return <DeviceStats data={data} />
    case 'device':
      return <DeviceDetail data={data} />
    case 'client':
      return <ClientDetail data={data} />
    case 'diagnostics':
      return (
        <Diagnostics
          data={data}
          onDevice={(identifier, name) =>
            change({ view: 'device', identifier, detailName: name || '', offset: 0 })
          }
        />
      )
    default:
      return (
        <Inventory
          view={view}
          data={data}
          selectedSite={site}
          onSelect={(site, name) =>
            change({ site, siteName: name || '', view: 'overview', offset: 0, identifier: '' })
          }
          onDetail={(target, identifier, name) =>
            change({ view: target, identifier, detailName: name || '', offset: 0 })
          }
        />
      )
  }
}
export function App({ ctx }: { ctx: PluginContext }) {
  const agents = useAgents(ctx)
  const { epoch, route, reset, invalidation } = agents
  return (
    <Dashboard
      key={JSON.stringify([reset, epoch, route ? routeKey(route) : null])}
      ctx={ctx}
      agents={agents}
      invalidation={invalidation}
    />
  )
}

function DashboardHeader({
  agents,
  query,
  compact,
  onSites,
}: {
  agents: Agents
  query: UniFiQuery
  compact: boolean
  onSites: () => void
}) {
  const { route, roster, routes } = agents
  const { active, current, busy, data, refresh } = query
  return (
    <header
      className="flex shrink-0 flex-wrap items-center gap-2 px-3 py-2"
      style={{ borderBottom: '1px solid var(--ui-stroke-secondary)' }}
    >
      <div className="mr-auto flex min-w-0 items-center gap-2">
        <Codicon name="server" className="text-primary" size="1.1rem" />
        <h1 className="text-base font-semibold">UniFi Network</h1>
        <Badge variant="outline">Read only</Badge>
      </div>
      <AgentSelector
        routes={routes}
        metadata={roster.metadata}
        route={route}
        loading={roster.loading}
        choose={agents.choose}
      />
      <Button onClick={onSites} disabled={!route} title="Choose Network site">
        Site: {active.siteName || (active.site ? 'Selected' : 'Auto')}
      </Button>
      {data?.connection && (
        <Badge variant="success">{data.connection === 'cloud' ? 'Cloud' : 'Local'}</Badge>
      )}
      {current?.loadedAt && (
        <span className="text-xs text-muted-foreground" title={date(current.loadedAt)}>
          {new Date(current.loadedAt).toLocaleTimeString()}
        </span>
      )}
      <Button
        onClick={() => void agents.reload()}
        loading={roster.loading}
        title="Reload agents"
        aria-label="Reload agents"
      >
        <icons.Users aria-hidden="true" />
      </Button>
      <Button
        onClick={refresh}
        disabled={!route}
        loading={busy}
        variant="secondary"
        title="Refresh"
        aria-label="Refresh"
      >
        <icons.RefreshCw aria-hidden="true" />
        {!compact && 'Refresh'}
      </Button>
    </header>
  )
}

function ViewHeading({
  active,
  activeTab,
  title,
  navigate,
  onBack,
}: {
  active: Selection
  activeTab: Tab
  title: string
  navigate: Navigate
  onBack?: () => void
}) {
  const { view, detailName } = active
  const headingTitle =
    (isDetailView(view) && detailName) ||
    (view === 'sites' ? 'Network sites' : view === 'cloud-hosts' ? 'Consoles' : title)
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Heading title={headingTitle} />
      <div className="flex flex-wrap gap-1">
        {active.site && (
          <Button
            onClick={() =>
              navigate({
                site: '',
                siteName: '',
                offset: 0,
                identifier: '',
                detailName: '',
                view: activeTab,
              })
            }
          >
            Clear site
          </Button>
        )}
        {onBack && <Button onClick={onBack}>Back to inventory</Button>}
      </div>
    </div>
  )
}

function ViewFooter({
  active,
  data,
  change,
}: {
  active: Selection
  data: ViewData
  change: Navigate
}) {
  const { view, offset } = active
  const nextOffset = data.next_offset
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {!isDetailView(view) && view !== 'overview' && (
        <span className="text-xs text-muted-foreground">
          {display(data.count ?? data.devices_examined)}
          {data.total_count != null || data.total_devices != null
            ? ` / ${display(data.total_count ?? data.total_devices)}`
            : ''}
          {data.complete === false ? ' · Partial' : ''}
        </span>
      )}
      {offset > 0 && <Button onClick={() => change({ offset: 0 })}>First page</Button>}
      {typeof nextOffset === 'number' && Number.isInteger(nextOffset) && (
        <Button onClick={() => change({ offset: nextOffset })}>
          {view === 'diagnostics' ? 'Examine next 5' : 'Next page'}
        </Button>
      )}
    </div>
  )
}

function ViewPane({
  agents,
  query,
  title,
  showView,
  navigate,
  onDevices,
}: {
  agents: Agents
  query: UniFiQuery
  title: string
  showView: boolean
  navigate: Navigate
  onDevices: (filter: DeviceFilter) => void
}) {
  const { route, roster, selectedKey } = agents
  const { active, busy, data, error, change, refresh } = query
  const { view } = active
  return (
    <>
      {(view === 'device' || view === 'device-stats') && (
        <div className="flex gap-1">
          <Button
            variant={view === 'device' ? 'secondary' : 'ghost'}
            onClick={() => change({ view: 'device' })}
          >
            Details
          </Button>
          <Button
            variant={view === 'device-stats' ? 'secondary' : 'ghost'}
            onClick={() => change({ view: 'device-stats' })}
          >
            Statistics
          </Button>
        </div>
      )}
      {error && (
        <ViewError
          title={`Unable to load ${title.toLowerCase()}`}
          description={errorMessage(error)}
          retry={refresh}
        />
      )}
      {!route && !roster.failed && <NoAgent loading={roster.loading} unavailable={!!selectedKey} />}
      {busy && route && <ViewLoading title={title} agent={route.profile} />}
      {data && (
        <>
          {data.fallback_reason && (
            <p className="text-xs text-muted-foreground">
              Cloud unavailable; using verified local fallback.
            </p>
          )}
          {showView && (
            <ViewContent
              view={view}
              data={data}
              change={navigate}
              site={active.site}
              onDevices={onDevices}
            />
          )}
          <ViewFooter active={active} data={data} change={change} />
          <TechnicalData data={data} />
        </>
      )}
    </>
  )
}

function Dashboard({
  ctx,
  agents,
  invalidation,
}: {
  ctx: PluginContext
  agents: Agents
  invalidation: MutableRefObject<number>
}) {
  const { epoch, route, roster } = agents
  const query = useUniFiQuery(ctx, route, epoch, invalidation)
  const { active, data, change } = query
  const { view } = active
  const title = titles[view] ?? view
  const detail = isDetailView(view)
  const activeTab = detail ? detailTabs[view] : view
  const { container, compact } = useCompactLayout()
  const [collapsed, setCollapsed] = useState(false)
  const [deviceFilter, setDeviceFilter] = useState<DeviceFilter>('all')
  const [inventory, setInventory] = useState<InventorySnapshot | null>(null)
  const saved = detail ? matchingInventory(inventory, activeTab, active.site, epoch) : null
  const page: InventoryPage | null =
    saved ?? (data && isInventoryView(view) ? { view, data, offset: active.offset } : null)
  const showSplit = !!saved
  const inventoryFlex = showSplit ? '999 1 560px' : '1 1 100%'
  const viewStyle = showSplit
    ? { flex: '1 1 340px', minWidth: 0, maxWidth: 440 }
    : { flex: '1 1 100%', minWidth: 0 }

  function navigate(next: Partial<Selection>) {
    if (!next.view || !isDetailView(next.view) || next.site !== undefined) setInventory(null)
    change(next)
  }
  function navigateSection(id: Tab, filter: DeviceFilter = 'all') {
    setDeviceFilter(id === 'devices' ? filter : 'all')
    navigate({ view: id, offset: 0, identifier: '', detailName: '' })
  }
  function openDetail(target: DetailView, identifier: string, name?: string) {
    if (data && isInventoryView(view)) {
      setInventory({ view, data, offset: active.offset, site: active.site, epoch })
    }
    change({ view: target, identifier, detailName: name || '', offset: 0 })
  }
  function closeDetail() {
    navigate({ view: activeTab, identifier: '', detailName: '', offset: saved?.offset ?? 0 })
  }
  return (
    <div
      ref={container}
      className="flex h-full min-h-0 w-full flex-col text-sm"
      style={{ height: '100%', minHeight: 0 }}
    >
      <DashboardHeader
        agents={agents}
        query={query}
        compact={compact}
        onSites={() => navigateSection('sites')}
      />
      <div className="flex min-h-0 flex-1" style={{ minHeight: 0 }}>
        <SectionSidebar
          active={activeTab}
          disabled={!route}
          compact={compact}
          collapsed={collapsed}
          toggle={() => setCollapsed((value) => !value)}
          onNavigate={navigateSection}
        />
        <div className="min-w-0 flex-1" style={{ minWidth: 0 }}>
          <ScrollArea className="h-full min-h-0 w-full">
            <main className="mx-auto flex min-w-0 flex-col gap-4 p-4" style={{ maxWidth: 1440 }}>
              {roster.failed && (
                <ViewError
                  title="Unable to list Hermes agents"
                  description="Check your connection and reload agents."
                  retry={() => void agents.reload()}
                />
              )}
              <ViewHeading
                active={active}
                activeTab={activeTab}
                title={title}
                navigate={navigate}
                onBack={detail ? closeDetail : undefined}
              />
              {showSplit && (
                <div
                  className="text-xs text-muted-foreground"
                  title="The inventory is the last loaded page. Refresh reloads the selected detail."
                >
                  Inventory · last loaded page
                </div>
              )}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-start' }}>
                {page && (
                  <div style={{ flex: inventoryFlex, minWidth: 0 }}>
                    <Inventory
                      key={JSON.stringify([page.view, active.site, page.offset])}
                      view={page.view}
                      data={page.data}
                      selectedSite={active.site}
                      onSelect={() => {}}
                      onDetail={openDetail}
                      deviceFilter={deviceFilter}
                      onDeviceFilterChange={setDeviceFilter}
                    />
                  </div>
                )}
                <div style={viewStyle} className="flex flex-col gap-3">
                  <ViewPane
                    agents={agents}
                    query={query}
                    title={title}
                    showView={!page || detail}
                    navigate={navigate}
                    onDevices={(filter) => navigateSection('devices', filter)}
                  />
                </div>
              </div>
            </main>
          </ScrollArea>
        </div>
      </div>
    </div>
  )
}
