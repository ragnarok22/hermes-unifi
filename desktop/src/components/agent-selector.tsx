import {
  Badge,
  Button,
  Codicon,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  profileColor,
} from '@hermes/plugin-sdk'
import { Fragment } from 'react'
import { routeKey } from '../api/unifi'
import type { AgentRoster, ProfileRoute } from '../types'
import { agentGroups, type AgentEntry } from '../utils/agent-groups'

function Avatar({ entry }: { entry: AgentEntry }) {
  const color = profileColor(entry.route.profile)
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full text-xs font-semibold"
      style={{
        width: 26,
        height: 26,
        color: color || 'var(--ui-text-primary)',
        background: color
          ? `color-mix(in srgb, ${color} 24%, transparent)`
          : 'var(--ui-bg-tertiary)',
      }}
    >
      {Array.from(entry.name.trim())[0]?.toUpperCase() || '?'}
    </span>
  )
}
function MachineIcon({ mode }: { mode: ProfileRoute['mode'] }) {
  return <Codicon name={mode === 'local' ? 'device-desktop' : 'server'} size="1rem" />
}
function Reachability({ reachable, machine = false }: { reachable?: boolean; machine?: boolean }) {
  if (typeof reachable !== 'boolean') return null
  const label = `${machine ? 'Machine' : 'Agent'} ${reachable ? 'reachable' : 'not reachable'} at last discovery`
  return (
    <span
      title={label}
      aria-label={label}
      role="img"
      className={reachable ? 'text-emerald-500' : 'text-muted-foreground'}
      style={{
        width: 7,
        height: 7,
        borderRadius: '50%',
        background: 'currentColor',
        flexShrink: 0,
      }}
    />
  )
}
export function AgentSelector({
  routes,
  route,
  metadata,
  loading,
  choose,
}: {
  routes: ProfileRoute[]
  route?: ProfileRoute
  metadata?: AgentRoster
  loading: boolean
  choose: (key: string) => void
}) {
  const groups = agentGroups(routes, metadata)
  const selectedKey = route ? routeKey(route) : ''
  const selectedGroup = groups.find((group) =>
    group.entries.some((entry) => routeKey(entry.route) === selectedKey),
  )
  const selected = selectedGroup?.entries.find((entry) => routeKey(entry.route) === selectedKey)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="secondary"
          aria-label="UniFi agent"
          disabled={loading || !routes.length}
          style={{ maxWidth: 320 }}
        >
          {selectedGroup && selected ? (
            <>
              <MachineIcon mode={selectedGroup.mode} />
              <span className="truncate text-muted-foreground">{selectedGroup.label}</span>
              <span className="text-muted-foreground">/</span>
              <Avatar entry={selected} />
              <span className="truncate">{selected.name}</span>
            </>
          ) : (
            <>
              <Codicon name="account" />
              {loading ? 'Loading agents…' : 'Choose an agent'}
            </>
          )}
          <Codicon name="chevron-down" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="p-1"
        style={{ width: 'min(340px, calc(100vw - 24px))' }}
      >
        <div className="px-2 py-1 text-xs font-medium text-muted-foreground">Agents</div>
        {groups.map((group, index) => (
          <Fragment key={group.id}>
            {index > 0 && <DropdownMenuSeparator />}
            {/* biome-ignore lint/a11y/useSemanticElements: ARIA menu groups are not form fieldsets. */}
            <div role="group" aria-label={group.label}>
              <div className="flex items-center gap-2 px-2 py-1 text-xs text-muted-foreground">
                <MachineIcon mode={group.mode} />
                <span className="mr-auto truncate font-medium">{group.label}</span>
                <Reachability reachable={group.reachable} machine />
              </div>
              {group.entries.map((entry) => {
                const key = routeKey(entry.route)
                const active = key === selectedKey
                return (
                  <DropdownMenuItem
                    key={key}
                    textValue={entry.name}
                    aria-label={`${entry.name} · ${group.label}${entry.route.targetProfile !== entry.route.profile ? ` · ${entry.route.targetProfile}` : ''}`}
                    onSelect={() => choose(key)}
                    className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2"
                    style={{
                      background: active ? 'var(--ui-control-active-background)' : undefined,
                    }}
                  >
                    <Avatar entry={entry} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <span className="truncate font-medium">{entry.name}</span>
                        {entry.route.targetProfile === 'default' && (
                          <Badge variant="muted">default</Badge>
                        )}
                      </div>
                      {entry.description && (
                        <div
                          className="truncate text-xs text-muted-foreground"
                          title={entry.description}
                        >
                          {entry.description}
                        </div>
                      )}
                    </div>
                    <Reachability reachable={entry.reachable} />
                    {active && (
                      <span aria-label="Selected" role="img">
                        <Codicon name="check" className="text-primary" />
                      </span>
                    )}
                  </DropdownMenuItem>
                )
              })}
            </div>
          </Fragment>
        ))}
        {selected && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => choose('')}>Clear selection</DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
