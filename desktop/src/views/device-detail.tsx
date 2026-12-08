import { DataTable } from '../components/data-table'
import { FieldGrid } from '../components/field-grid'
import { Metrics } from '../components/metric-card'
import { Section } from '../components/primitives'
import type { ViewData } from '../types'
import { EMPTY, date, display, human, isNumber, number, speed } from '../utils/formatters'
import { keyedRows } from '../utils/row-keys'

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
            ['Uplink', data.uplink?.deviceId],
          ]}
        />
      </Section>
      <Section title="Ports">
        {data.ports?.length ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(75px, 1fr))',
              gap: 6,
            }}
          >
            {keyedRows(data.ports, (port) =>
              port.idx == null ? JSON.stringify(port) : JSON.stringify([port.idx, port.connector]),
            ).map(([key, port]) => {
              const up = port.state === 'UP'
              const measured = isNumber(port.speedMbps) && isNumber(port.maxSpeedMbps)
              const below = up && measured && (port.speedMbps ?? 0) < (port.maxSpeedMbps ?? 0)
              return (
                <div
                  key={key}
                  title={`${human(port.state)} · ${speed(port.speedMbps)} / ${speed(port.maxSpeedMbps)}`}
                  className="flex flex-col items-center gap-1 rounded-md border border-(--ui-stroke-secondary) p-2 text-xs"
                  style={{
                    background:
                      up && measured
                        ? below
                          ? 'color-mix(in srgb, var(--color-amber-500, #f59e0b) 12%, transparent)'
                          : 'color-mix(in srgb, var(--color-emerald-500, #10b981) 12%, transparent)'
                        : undefined,
                  }}
                >
                  <strong>{display(port.idx)}</strong>
                  <span>{up ? speed(port.speedMbps) : human(port.state)}</span>
                </div>
              )
            })}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">No ports reported</span>
        )}
      </Section>
      <Section title="Radios">
        <DataTable
          rows={data.radios || []}
          rowKey={(row) => JSON.stringify([row.frequencyGHz, row.channel, row.wlanStandard])}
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
      {data.interfaces_truncated && (
        <p className="text-xs text-muted-foreground">Interface list is truncated.</p>
      )}
    </div>
  )
}
