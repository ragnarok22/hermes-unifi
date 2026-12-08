import { DataTable } from '../components/data-table'
import { FieldGrid } from '../components/field-grid'
import { Metrics } from '../components/metric-card'
import { Badge, Heading, Section } from '../components/primitives'
import { MUTED, MUTED_STYLE, PANEL } from '../components/theme'
import type { ViewData } from '../types'
import { display, human, number } from '../utils/formatters'

export function Diagnostics({ data }: { data: ViewData }) {
  const findings = data.findings || []
  const coverage = data.coverage || []
  const missing = coverage.reduce((n, item) => n + (item.unavailable_checks?.length || 0), 0)
  return (
    <div className="flex flex-col gap-3">
      <Metrics
        items={[
          ['Devices examined', `${number(data.devices_examined)} / ${number(data.total_devices)}`],
          [
            'Findings',
            number(findings.length),
            data.findings_truncated ? 'Truncated' : 'In this sample',
          ],
          ['Unavailable checks', number(missing), 'Not evidence of health'],
        ]}
      />
      <Heading title="Findings" />
      {findings.length ? (
        findings.map((item, i) => (
          <div key={i} style={PANEL} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge highlighted={item.severity === 'warning'}>{human(item.severity)}</Badge>
              <strong>{human(item.code)}</strong>
            </div>
            <div style={MUTED_STYLE}>{display(item.device_name || item.device_id)}</div>
            <p>{display(item.suggestion)}</p>
            <FieldGrid
              items={Object.entries(item.evidence || {}).map(([key, value]) => [
                key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()),
                display(value),
              ])}
            />
          </div>
        ))
      ) : (
        <div style={PANEL}>
          No findings in this sample. Unavailable checks are not treated as healthy.
        </div>
      )}
      <Section title="Coverage">
        <DataTable
          rows={coverage}
          columns={[
            ['Device ID', (row) => display(row.device_id)],
            [
              'Unavailable checks',
              (row) => (row.unavailable_checks || []).map(human).join(', ') || 'None reported',
            ],
            [
              'Errors',
              (row) =>
                (row.errors || []).map((item) => human(item.code)).join(', ') || 'None reported',
            ],
          ]}
        />
      </Section>
      <Section title="Limitations">
        <ul style={{ paddingLeft: 20, color: MUTED, listStyle: 'disc' }}>
          {(data.limitations || []).map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      </Section>
    </div>
  )
}
