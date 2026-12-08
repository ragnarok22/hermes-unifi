export const tabs = [
  ['overview', 'Overview'],
  ['devices', 'Devices'],
  ['clients', 'Clients'],
  ['networks', 'Networks'],
  ['wifi', 'Wi-Fi'],
  ['diagnostics', 'Diagnostics'],
  ['sites', 'Sites'],
  ['cloud-hosts', 'Cloud consoles'],
  ['cloud-sites', 'Cloud sites'],
] as const
export type Tab = (typeof tabs)[number][0]
export type DeviceFilter = 'all' | 'ONLINE' | 'OFFLINE' | 'not-online' | 'updates'
export type DetailView = 'device' | 'device-stats' | 'client'
export type View = Tab | DetailView

export interface ProfileRoute {
  connectionId: string
  profile: string
  targetProfile: string
  mode: 'local' | 'remote'
  primary?: true
}
export interface Selection {
  scope: string
  view: View
  site: string
  siteName: string
  offset: number
  identifier: string
  detailName: string
}
export interface AgentRoster {
  agents: Array<{
    connectionId: string
    profile: string
    targetProfile?: string
    connectionLabel?: string
    reachable?: boolean
    profileMetadata?: { display_name?: string; description?: string; title?: string }
  }>
  sources: Array<{ connectionId: string; label: string; reachable: boolean; needsSignIn?: boolean }>
}
export interface Roster {
  epoch: number
  routes: ProfileRoute[]
  metadata?: AgentRoster
  loading: boolean
  failed: boolean
}
export interface ViewParams {
  view: View
  profile: string
  offset: number
  site_id?: string
  identifier?: string
}
export interface ViewError {
  code: string
  message?: string
}
export interface InventoryRow {
  id?: string
  name?: string
  internalReference?: string
  model?: string
  state?: string
  firmwareVersion?: string
  firmwareUpdatable?: boolean
  adoptedAt?: string
  uplink?: { rxRateBps?: number; txRateBps?: number; deviceId?: string }
  ipAddress?: string
  macAddress?: string
  type?: string
  connectedAt?: string
  vlanId?: number
  enabled?: boolean
  management?: boolean | string
  default?: boolean
  hideName?: boolean
  security?: { type?: string }
  network?: { type?: string; networkId?: string }
  reportedState?: { name?: string; hostname?: string }
  isBlocked?: boolean
  lastConnectionStateChange?: string
  meta?: { name?: string; desc?: string; timezone?: string }
  siteId?: string
  hostId?: string
  permission?: string
  isOwner?: boolean
}
export interface Radio {
  frequencyGHz?: number
  txRetriesPct?: number
  channel?: number
  channelWidthMHz?: number
  wlanStandard?: string
}
export interface Port {
  idx?: number
  connector?: string
  state?: string
  speedMbps?: number
  maxSpeedMbps?: number
}
export interface Finding {
  severity?: string
  code?: string
  device_name?: string
  device_id?: string
  suggestion?: string
  evidence?: Record<string, unknown>
}
export interface Coverage {
  device_id?: string
  unavailable_checks?: string[]
  errors?: ViewError[]
}
// All data is a bounded, projected snapshot from the backend; fields may be absent.
export interface ViewData extends InventoryRow {
  connection?: 'cloud' | 'local'
  fallback_reason?: string
  site_id?: string
  data?: InventoryRow[]
  count?: number
  total_count?: number
  next_offset?: number | null
  complete?: boolean
  device_count?: number
  devices_sampled?: number
  connected_client_count?: number
  application?: { applicationVersion?: string }
  firmware_updates_in_sample?: number
  device_states_in_sample?: Record<string, number>
  device_states_complete?: boolean
  note?: string
  cpuUtilizationPct?: number
  memoryUtilizationPct?: number
  uptimeSec?: number
  loadAverage1Min?: number
  loadAverage5Min?: number
  loadAverage15Min?: number
  lastHeartbeatAt?: string
  nextHeartbeatAt?: string
  radios?: Radio[]
  ports?: Port[]
  supported?: boolean
  provisionedAt?: string
  features?: string[]
  interfaces_truncated?: boolean
  access?: { type?: string; authorized?: boolean }
  findings?: Finding[]
  coverage?: Coverage[]
  devices_examined?: number
  total_devices?: number
  findings_truncated?: boolean
  limitations?: string[]
}
export type ViewResult = { success: true; data: ViewData } | { success: false; error: ViewError }
export interface Snapshot {
  key: string
  epoch: number
  result: ViewResult
  loadedAt?: string
}
