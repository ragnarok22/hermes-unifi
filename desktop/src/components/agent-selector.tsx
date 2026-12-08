import { routeKey } from '../api/unifi'
import type { ProfileRoute } from '../types'
import { MUTED_STYLE, STROKE } from './theme'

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
    <label className="flex items-center gap-2">
      <span style={MUTED_STYLE}>Agent</span>
      <select
        aria-label="UniFi agent"
        value={route ? routeKey(route) : ''}
        disabled={loading || routes.length === 0}
        onChange={(event) => choose(event.target.value)}
        style={{
          border: '1px solid ' + STROKE,
          borderRadius: 7,
          padding: '8px 10px',
          color: 'inherit',
          background: 'var(--ui-bg)',
          maxWidth: 300,
        }}
      >
        <option value="">{loading ? 'Loading agents…' : 'Choose an agent'}</option>
        {routes.map((item) => (
          <option key={routeKey(item)} value={routeKey(item)}>
            {item.profile +
              (item.targetProfile !== item.profile ? ' → ' + item.targetProfile : '') +
              ' (' +
              item.mode +
              (routes.filter((other) => other.profile === item.profile).length > 1
                ? ' · ' + item.connectionId
                : '') +
              ')'}
          </option>
        ))}
      </select>
    </label>
  )
}
