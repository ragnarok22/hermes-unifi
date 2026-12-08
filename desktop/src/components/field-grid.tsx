import type { ReactNode } from 'react'
import { GRID } from './theme'
export type Field = [label: string, value: ReactNode]
export function FieldGrid({ items }: { items: Field[] }) {
  return (
    <dl style={{ ...GRID, gap: '12px 20px' }}>
      {items
        .filter(([, value]) => value !== undefined && value !== null && value !== '')
        .map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd style={{ margin: '3px 0 0', overflowWrap: 'anywhere' }}>{value}</dd>
          </div>
        ))}
    </dl>
  )
}
