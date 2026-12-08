import { routeKey } from '../api/unifi'
import type { AgentRoster, ProfileRoute } from '../types'

export interface AgentEntry {
  route: ProfileRoute
  name: string
  description?: string
  reachable?: boolean
}
export interface AgentGroup {
  id: string
  label: string
  mode: ProfileRoute['mode']
  reachable?: boolean
  entries: AgentEntry[]
}
export function agentGroups(routes: ProfileRoute[], metadata?: AgentRoster): AgentGroup[] {
  const sources = new Map<string, AgentRoster['sources'][number]>()
  for (const source of metadata?.sources ?? []) {
    if (!sources.has(source.connectionId)) sources.set(source.connectionId, source)
  }
  const agents = new Map<string, AgentRoster['agents'][number]>()
  for (const agent of metadata?.agents ?? []) {
    const key = routeKey({ ...agent, targetProfile: agent.targetProfile || agent.profile })
    if (!agents.has(key)) agents.set(key, agent)
  }

  const groups = new Map<string, AgentGroup>()
  for (const route of routes) {
    const source = sources.get(route.connectionId)
    const row = agents.get(routeKey(route))
    const group = groups.get(route.connectionId) ?? {
      id: route.connectionId,
      label:
        source?.label ||
        row?.connectionLabel ||
        (route.mode === 'local' ? 'This device' : route.connectionId),
      mode: route.mode,
      reachable: source?.reachable,
      entries: [],
    }
    group.entries.push({
      route,
      name: row?.profileMetadata?.display_name || route.profile,
      description: row?.profileMetadata?.title || row?.profileMetadata?.description,
      reachable: row?.reachable,
    })
    groups.set(route.connectionId, group)
  }
  return [...groups.values()]
}
