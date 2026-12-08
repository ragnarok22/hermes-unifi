import { Metrics } from '../components/metric-card'
import { Badge, Section } from '../components/primitives'
import { MUTED_STYLE } from '../components/theme'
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
            <Badge key={state} highlighted={state === 'ONLINE'}>
              {human(state) + ' · ' + number(count)}
            </Badge>
          ))}
          {!states.length && <span>No device status reported.</span>}
          {data.device_states_complete === false && <span style={MUTED_STYLE}>Partial sample</span>}
        </div>
      </Section>
      <p style={MUTED_STYLE}>{data.note || 'Point-in-time controller inventory.'}</p>
    </div>
  )
}
