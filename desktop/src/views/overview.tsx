import { Codicon } from '@hermes/plugin-sdk'
import { Badge, Button } from '../components/primitives'
import { Metrics } from '../components/metric-card'
import { ACCENT, STROKE } from '../components/theme'
import type { DeviceFilter, ViewData } from '../types'
import { human, isNumber, number } from '../utils/formatters'

const stateColors: Record<string, string> = {
  ONLINE: 'var(--color-emerald-500, #10b981)',
  OFFLINE: 'var(--color-red-500, #ef4444)',
  UPDATING: 'var(--color-violet-500, #8b5cf6)',
  CONNECTION_INTERRUPTED: 'var(--color-amber-500, #f59e0b)',
  PENDING_ADOPTION: ACCENT,
}
export function deviceSegments(data: ViewData) {
  const entries = Object.entries(data.device_states_in_sample || {}).filter(
    ([, count]) => Number.isInteger(count) && count > 0,
  )
  const sampled = entries.reduce((sum, [, count]) => sum + count, 0)
  const total =
    isNumber(data.device_count) && data.device_count >= sampled ? data.device_count : sampled
  const segments = entries.map(([state, count]) => ({
    label: human(state),
    count,
    color: stateColors[state] || 'var(--ui-text-tertiary)',
  }))
  if (total > sampled)
    segments.push({
      label: 'Not sampled',
      count: total - sampled,
      color: `repeating-linear-gradient(135deg, ${STROKE} 0 4px, transparent 4px 8px)`,
    })
  return { segments, sampled, total }
}
export function Overview({
  data,
  onDevices,
  onDiagnostics,
}: {
  data: ViewData
  onDevices: (filter: DeviceFilter) => void
  onDiagnostics: () => void
}) {
  const { segments, sampled, total } = deviceSegments(data)
  const states = data.device_states_in_sample
  const notOnline = Object.entries(states || {})
    .filter(
      ([state, count]) =>
        state !== 'ONLINE' && state !== 'UNKNOWN' && Number.isInteger(count) && count > 0,
    )
    .reduce((sum, [, count]) => sum + count, 0)
  const updates = data.firmware_updates_in_sample
  const partial = data.device_states_complete === false || total > sampled
  const scopeLabel = partial ? ' in sample' : ''
  return (
    <div className="flex flex-col gap-3">
      <Metrics
        items={[
          [
            'Devices',
            number(data.device_count),
            notOnline > 0 ? `${number(notOnline)} not online${scopeLabel}` : undefined,
          ],
          ['Connected clients', number(data.connected_client_count)],
          ['Firmware updates', number(updates), partial ? 'Sample' : undefined],
          ['UniFi Network', data.application?.applicationVersion],
        ]}
      />
      <section className="flex flex-col gap-3 rounded-lg border border-(--ui-stroke-secondary) p-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="mr-auto text-sm font-semibold">Device status</h3>
          {data.device_states_complete === false && (
            <Badge variant="warn">{`Sample: ${number(sampled)} of ${number(total)}`}</Badge>
          )}
          <Button variant="ghost" onClick={() => onDevices('all')}>
            View devices →
          </Button>
        </div>
        {segments.length > 0 && total > 0 ? (
          <>
            <div
              role="img"
              aria-label={segments.map((s) => `${s.count} ${s.label}`).join(', ')}
              style={{ display: 'flex', height: 12, borderRadius: 4, overflow: 'hidden', gap: 2 }}
            >
              {segments.map((s) => (
                <div
                  key={s.label}
                  title={`${s.label}: ${s.count}`}
                  style={{ flex: s.count, minWidth: 0, background: s.color }}
                />
              ))}
            </div>
            <div className="flex flex-wrap gap-3 text-xs">
              {segments.map((s) => (
                <span key={s.label} className="flex items-center gap-1 text-muted-foreground">
                  <span
                    aria-hidden="true"
                    style={{ width: 9, height: 9, borderRadius: 2, background: s.color }}
                  />
                  {s.label} <strong className="tabular-nums text-foreground">{s.count}</strong>
                </span>
              ))}
            </div>
          </>
        ) : (
          <span className="text-xs text-muted-foreground">No device status reported</span>
        )}
      </section>
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Worth a look</h3>
        <div className="overflow-hidden rounded-lg border border-(--ui-stroke-secondary)">
          {notOnline > 0 && (
            <OverviewAction
              icon="warning"
              tone="warn"
              title={`${notOnline} not online${scopeLabel}`}
              button="Show non-online devices"
              onClick={() => onDevices('not-online')}
            />
          )}
          {isNumber(updates) && updates > 0 && (
            <OverviewAction
              icon="cloud-download"
              tone="info"
              title={`${updates} firmware update${updates === 1 ? '' : 's'}${scopeLabel}`}
              button="Show firmware updates"
              onClick={() => onDevices('updates')}
            />
          )}
          <OverviewAction
            icon="pulse"
            title="Check device health"
            button="Diagnose"
            onClick={onDiagnostics}
            last
          />
        </div>
      </section>
      {data.note && (
        <p title={data.note} className="text-xs text-muted-foreground">
          Snapshot only · Internet connectivity not tested
        </p>
      )}
    </div>
  )
}

function OverviewAction({
  icon,
  title,
  button,
  onClick,
  tone,
  last,
}: {
  icon: string
  title: string
  button: string
  onClick: () => void
  tone?: 'warn' | 'info'
  last?: boolean
}) {
  return (
    <div
      className="flex items-center gap-3 p-3"
      style={{ borderBottom: last ? undefined : '1px solid var(--ui-stroke-secondary)' }}
    >
      <span
        className={
          tone === 'warn'
            ? 'text-amber-500'
            : tone === 'info'
              ? 'text-primary'
              : 'text-muted-foreground'
        }
      >
        <Codicon name={icon} size="1rem" />
      </span>
      <span className="mr-auto min-w-0 font-medium">{title}</span>
      <Button variant="secondary" onClick={onClick} aria-label={button}>
        {button === 'Diagnose' ? 'Diagnose' : 'Show'} <Codicon name="arrow-right" />
      </Button>
    </div>
  )
}
