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
  const groups = new Map<string, AgentGroup>()
  for (const route of routes) {
    const source = metadata?.sources?.find((item) => item.connectionId === route.connectionId)
    const row = metadata?.agents?.find(
      (item) =>
        item.connectionId === route.connectionId &&
        item.profile === route.profile &&
        (item.targetProfile || item.profile) === route.targetProfile,
    )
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
