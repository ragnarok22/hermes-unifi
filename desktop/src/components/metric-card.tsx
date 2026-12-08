import { display, isNumber } from '../utils/formatters'
import { ACCENT, GRID, STROKE } from './theme'

export type Metric = [label: string, value: unknown, note?: string, gauge?: number]
export function MetricCard({ metric: [label, value, note, gauge] }: { metric: Metric }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-(--ui-stroke-secondary) p-3">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span
        className="break-words text-2xl font-semibold tabular-nums"
        style={{ overflowWrap: 'anywhere' }}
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
            style={{ height: '100%', width: `${gauge}%`, background: ACCENT, borderRadius: 8 }}
          />
        </div>
      )}
      {note && <span className="text-xs text-muted-foreground">{note}</span>}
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
