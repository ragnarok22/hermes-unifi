import { display, isNumber } from '../utils/formatters'
import { ACCENT, GRID, MUTED_STYLE, PANEL, STROKE } from './theme'

export type Metric = [label: string, value: unknown, note?: string, gauge?: number]
export function MetricCard({ metric: [label, value, note, gauge] }: { metric: Metric }) {
  return (
    <div style={PANEL} className="flex flex-col gap-2">
      <span style={MUTED_STYLE}>{label}</span>
      <span
        style={{ fontSize: '1.5rem', fontWeight: 650, lineHeight: 1.2, overflowWrap: 'anywhere' }}
      >
        {display(value)}
      </span>
      {isNumber(gauge) && gauge >= 0 && gauge <= 100 && (
        <div
          style={{ height: 5, background: STROKE, borderRadius: 8, overflow: 'hidden' }}
          role="progressbar"
          aria-label={label}
          aria-valuenow={gauge}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            style={{ height: '100%', width: gauge + '%', background: ACCENT, borderRadius: 8 }}
          />
        </div>
      )}
      {note && <span style={MUTED_STYLE}>{note}</span>}
    </div>
  )
}
export function Metrics({ items }: { items: Metric[] }) {
  return (
    <div style={GRID}>
      {items.map((item) => (
        <MetricCard key={item[0]} metric={item} />
      ))}
    </div>
  )
}
