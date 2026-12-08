import { DataTable } from '../components/data-table'
import { FieldGrid } from '../components/field-grid'
import { Metrics } from '../components/metric-card'
import { Section } from '../components/primitives'
import type { ViewData } from '../types'
import { EMPTY, date, duration, isNumber, number, percent, rate } from '../utils/formatters'

export function DeviceStats({ data }: { data: ViewData }) {
  return (
    <div className="flex flex-col gap-3">
      <Metrics
        items={[
          ['CPU utilization', percent(data.cpuUtilizationPct), '', data.cpuUtilizationPct],
          ['Memory utilization', percent(data.memoryUtilizationPct), '', data.memoryUtilizationPct],
          ['Uptime', duration(data.uptimeSec)],
          ['Load average', number(data.loadAverage1Min), '1-minute average'],
        ]}
      />
      <Section title="Uplink traffic">
        <Metrics
          items={[
            ['Receive', rate(data.uplink?.rxRateBps)],
            ['Transmit', rate(data.uplink?.txRateBps)],
          ]}
        />
      </Section>
      <Section title="System">
        <FieldGrid
          items={[
            ['1 min load', number(data.loadAverage1Min)],
            ['5 min load', number(data.loadAverage5Min)],
            ['15 min load', number(data.loadAverage15Min)],
            ['Last heartbeat', date(data.lastHeartbeatAt)],
            ['Next heartbeat', date(data.nextHeartbeatAt)],
          ]}
        />
      </Section>
      <Section title="Radio statistics">
        <DataTable
          rows={data.radios || []}
          columns={[
            [
              'Band',
              (row) => (isNumber(row.frequencyGHz) ? `${number(row.frequencyGHz)} GHz` : EMPTY),
            ],
            ['TX retries', (row) => percent(row.txRetriesPct)],
          ]}
        />
      </Section>
    </div>
  )
}
