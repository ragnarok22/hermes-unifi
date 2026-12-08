import { ACCENT, STROKE } from './theme'
import { isNumber, percent } from '../utils/formatters'

export function RingGauge({ label, value }: { label: string; value?: number }) {
  const known = isNumber(value) && value >= 0 && value <= 100
  return (
    <div className="flex flex-1 flex-col items-center gap-1 p-3">
      <div className="relative flex items-center justify-center" style={{ width: 88, height: 88 }}>
        <svg
          viewBox="0 0 100 100"
          width="88"
          height="88"
          aria-hidden="true"
          style={{ transform: 'rotate(-90deg)' }}
        >
          <circle cx="50" cy="50" r="41" fill="none" stroke={STROKE} strokeWidth="8" />
          {known && (
            <circle
              cx="50"
              cy="50"
              r="41"
              fill="none"
              stroke={ACCENT}
              strokeWidth="8"
              pathLength="100"
              strokeDasharray={`${value} 100`}
              strokeLinecap="round"
            />
          )}
        </svg>
        <span className="absolute text-lg font-semibold tabular-nums">
          {known ? percent(value) : '—'}
        </span>
      </div>
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  )
}
