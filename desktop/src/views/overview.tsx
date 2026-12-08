import { Metrics } from '../components/metric-card'
import { Badge, Section } from '../components/primitives'
import type { ViewData } from '../types'
import { human, number } from '../utils/formatters'

export function Overview({ data }: { data: ViewData }) {
  const states = Object.entries(data.device_states_in_sample || {})
  return (
    <div className="flex flex-col gap-3">
      <Metrics
        items={[
          ['Devices', number(data.device_count)],
          ['Connected clients', number(data.connected_client_count)],
          ['Network version', data.application?.applicationVersion],
          ['Firmware updates', number(data.firmware_updates_in_sample), 'Devices in sample'],
        ]}
      />
      <Section title="Device status">
        <div className="flex flex-wrap gap-2">
          {states.map(([state, count]) => (
            <Badge
              key={state}
              variant={state === 'ONLINE' ? 'success' : state === 'OFFLINE' ? 'warn' : 'muted'}
            >
              {`${human(state)} · ${number(count)}`}
            </Badge>
          ))}
          {!states.length && <span>No device status reported.</span>}
          {data.device_states_complete === false && (
            <span className="text-xs text-muted-foreground">Partial sample</span>
          )}
        </div>
      </Section>
      <p className="text-xs text-muted-foreground">
        {data.note || 'Point-in-time controller inventory.'}
      </p>
    </div>
  )
}
