import { DataTable } from '../components/data-table'
import { FieldGrid } from '../components/field-grid'
import { Metrics } from '../components/metric-card'
import { Badge, Section } from '../components/primitives'
import { MUTED_STYLE } from '../components/theme'
import type { ViewData } from '../types'
import { EMPTY, date, display, human, isNumber, number, speed } from '../utils/formatters'

export function DeviceDetail({ data }: { data: ViewData }) {
  return (
    <div className="flex flex-col gap-3">
      <Metrics
        items={[
          ['Model', data.model],
          ['Status', human(data.state)],
          ['Firmware', data.firmwareVersion],
          ['Update available', display(data.firmwareUpdatable)],
        ]}
      />
      <Section title="Device information">
        <FieldGrid
          items={[
            ['Name', data.name],
            ['Supported', display(data.supported)],
            ['Adopted', date(data.adoptedAt)],
            ['Provisioned', date(data.provisionedAt)],
            ['IP address', data.ipAddress],
            ['MAC address', data.macAddress],
            ['Features', data.features?.map(human).join(', ')],
          ]}
        />
      </Section>
      <Section title="Ports">
        <DataTable
          rows={data.ports || []}
          columns={[
            ['Port', (row) => display(row.idx)],
            ['Connector', (row) => display(row.connector)],
            ['Status', (row) => <Badge highlighted={row.state === 'UP'}>{human(row.state)}</Badge>],
            ['Link speed', (row) => speed(row.speedMbps)],
            ['Maximum', (row) => speed(row.maxSpeedMbps)],
          ]}
        />
      </Section>
      <Section title="Radios">
        <DataTable
          rows={data.radios || []}
          columns={[
            [
              'Band',
              (row) => (isNumber(row.frequencyGHz) ? `${number(row.frequencyGHz)} GHz` : EMPTY),
            ],
            ['Channel', (row) => display(row.channel)],
            [
              'Width',
              (row) =>
                isNumber(row.channelWidthMHz) ? `${number(row.channelWidthMHz)} MHz` : EMPTY,
            ],
            ['Standard', (row) => display(row.wlanStandard)],
          ]}
        />
      </Section>
      {data.interfaces_truncated && <p style={MUTED_STYLE}>Interface list is truncated.</p>}
    </div>
  )
}
