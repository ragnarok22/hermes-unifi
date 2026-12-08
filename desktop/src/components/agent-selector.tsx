import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@hermes/plugin-sdk'
import { routeKey } from '../api/unifi'
import type { ProfileRoute } from '../types'

const NO_AGENT = 'none'
function routeLabel(item: ProfileRoute, routes: ProfileRoute[]) {
  const target = item.targetProfile !== item.profile ? ` → ${item.targetProfile}` : ''
  const source =
    routes.filter((other) => other.profile === item.profile).length > 1
      ? ` · ${item.connectionId}`
      : ''
  return `${item.profile}${target} (${item.mode}${source})`
}
export function AgentSelector({
  routes,
  route,
  loading,
  choose,
}: {
  routes: ProfileRoute[]
  route?: ProfileRoute
  loading: boolean
  choose: (key: string) => void
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-muted-foreground">Agent</span>
      <Select
        value={route ? routeKey(route) : NO_AGENT}
        disabled={loading || routes.length === 0}
        onValueChange={(key) => choose(key === NO_AGENT ? '' : key)}
      >
        <SelectTrigger aria-label="UniFi agent" className="min-w-0" style={{ maxWidth: 300 }}>
          <SelectValue placeholder="Choose an agent" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_AGENT}>
            {loading ? 'Loading agents…' : 'Choose an agent'}
          </SelectItem>
          {routes.map((item) => (
            <SelectItem key={routeKey(item)} value={routeKey(item)}>
              {routeLabel(item, routes)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
