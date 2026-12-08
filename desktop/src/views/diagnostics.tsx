import { EmptyState } from '@hermes/plugin-sdk'
import { DataTable } from '../components/data-table'
import { FieldGrid } from '../components/field-grid'
import { Metrics } from '../components/metric-card'
import { Badge, Button, Section } from '../components/primitives'
import type { ViewData } from '../types'
import { display, human, number } from '../utils/formatters'
import { keyedRows } from '../utils/row-keys'

export function Diagnostics({
  data,
  onDevice,
}: {
  data: ViewData
  onDevice: (id: string, name?: string) => void
}) {
  const findings = data.findings || []
  const warnings = findings.filter((item) => item.severity === 'warning')
  const info = findings.filter((item) => item.severity !== 'warning')
  const coverage = (data.coverage || []).filter(
    (item) => item.unavailable_checks?.length || item.errors?.length,
  )
  const missing = coverage.reduce((n, item) => n + (item.unavailable_checks?.length || 0), 0)
  return (
    <div className="flex flex-col gap-3">
      <Metrics
        items={[
          ['Examined', `${number(data.devices_examined)} / ${number(data.total_devices)}`],
          ['Warnings', number(warnings.length), data.findings_truncated ? 'Truncated' : undefined],
          ['Other findings', number(info.length)],
          ['Missing checks', number(missing)],
        ]}
      />
      <Section title="Findings">
        {findings.length ? (
          [
            { items: warnings, label: 'Warnings' },
            { items: info, label: 'Other findings' },
          ].map(({ items, label }) => {
            return items.length ? (
              <div key={String(label)} className="flex flex-col gap-1">
                <h3 className="text-xs font-semibold text-muted-foreground">{String(label)}</h3>
                {keyedRows(items, (item) =>
                  JSON.stringify([
                    item.device_id || item.device_name,
                    item.code,
                    item.evidence?.port,
                    item.evidence?.frequencyGHz,
                  ]),
                ).map(([key, { device_id: deviceId, device_name: deviceName, ...item }]) => (
                  <details
                    key={key}
                    className="rounded-md border border-(--ui-stroke-secondary) p-2"
                  >
                    <summary className="cursor-pointer text-sm">
                      <Badge variant={item.severity === 'warning' ? 'warn' : 'muted'}>
                        {human(item.severity)}
                      </Badge>{' '}
                      <strong>{human(item.code)}</strong>{' '}
                      <span className="text-xs text-muted-foreground">
                        {display(deviceName || deviceId)}
                      </span>
                    </summary>
                    <div className="mt-2 flex flex-col gap-2">
                      <FieldGrid
                        items={Object.entries(item.evidence || {}).map(([key, value]) => [
                          key
                            .replace(/([a-z])([A-Z])/g, '$1 $2')
                            .replace(/^./, (c) => c.toUpperCase()),
                          display(value),
                        ])}
                      />
                      {item.suggestion && <p className="text-xs">{item.suggestion}</p>}
                      {deviceId && (
                        <div>
                          <Button onClick={() => onDevice(deviceId, deviceName)}>
                            Open device
                          </Button>
                        </div>
                      )}
                    </div>
                  </details>
                ))}
              </div>
            ) : null
          })
        ) : (
          <EmptyState title="No findings in this sample" />
        )}
      </Section>
      <Section title="Missing data">
        {coverage.length ? (
          <DataTable
            rows={coverage}
            rowKey={(row) => row.device_id || JSON.stringify(row)}
            columns={[
              ['Device ID', (row) => display(row.device_id)],
              [
                'Missing checks',
                (row) => (row.unavailable_checks || []).map(human).join(', ') || '—',
              ],
              [
                'Errors',
                (row) => (row.errors || []).map((item) => human(item.code)).join(', ') || '—',
              ],
            ]}
          />
        ) : (
          <span className="text-xs text-muted-foreground">No missing checks reported</span>
        )}
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Limitations</summary>
          <ul className="list-disc pl-5">
            {keyedRows(data.limitations || [], (item) => item).map(([key, item]) => (
              <li key={key}>{item}</li>
            ))}
          </ul>
        </details>
      </Section>
    </div>
  )
}
