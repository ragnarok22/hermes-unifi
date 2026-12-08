export const EMPTY = '—'
export const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)
export const human = (value: unknown): string =>
  typeof value === 'string'
    ? value
        .toLowerCase()
        .replace(/_/g, ' ')
        .replace(/^./, (c) => c.toUpperCase())
    : EMPTY
export const display = (value: unknown): string =>
  value == null || value === ''
    ? EMPTY
    : typeof value === 'boolean'
      ? value
        ? 'Yes'
        : 'No'
      : String(value)
const numberFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 })
export const number = (value: unknown): string =>
  isNumber(value) ? numberFormatter.format(value) : EMPTY
export const percent = (value: unknown): string => (isNumber(value) ? `${number(value)}%` : EMPTY)
export const date = (value: unknown): string =>
  typeof value === 'string' && Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
    : EMPTY
export function duration(seconds: unknown): string {
  if (!isNumber(seconds) || seconds < 0) return EMPTY
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  return (
    [days ? `${days}d` : '', hours ? `${hours}h` : '', minutes ? `${minutes}m` : '']
      .filter(Boolean)
      .join(' ') || (seconds < 60 ? `${Math.floor(seconds)}s` : '0m')
  )
}
export function rate(value: unknown): string {
  if (!isNumber(value) || value < 0) return EMPTY
  let bps = value
  const units = ['bps', 'kbps', 'Mbps', 'Gbps', 'Tbps']
  let i = 0
  while (bps >= 1000 && i < units.length - 1) {
    bps /= 1000
    i++
  }
  return `${number(bps)} ${units[i]}`
}
export const speed = (mbps: unknown): string =>
  isNumber(mbps) && mbps >= 0 ? rate(mbps * 1000000) : EMPTY
export function securityLabel(value?: { type?: string }): string {
  const known: Record<string, string> = {
    WPA2_WPA3_PERSONAL: 'WPA2 / WPA3 Personal',
    WPA2_PERSONAL: 'WPA2 Personal',
    WPA3_PERSONAL: 'WPA3 Personal',
    OPEN: 'Open',
  }
  const type = value?.type
  return typeof type === 'string' ? known[type] || type.replace(/_/g, ' ') : EMPTY
}
export function networkLabel(value?: { type?: string }): string {
  if (value?.type === 'NATIVE') return 'Native network'
  if (value?.type === 'SPECIFIC') return 'Assigned network'
  return human(value?.type)
}
