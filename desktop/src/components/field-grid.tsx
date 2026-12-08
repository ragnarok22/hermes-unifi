import type { ReactNode } from 'react'
import { GRID, MUTED_STYLE } from './theme'
export type Field = [label: string, value: ReactNode]
export function FieldGrid({ items }: { items: Field[] }) {
  return (
    <dl style={{ ...GRID, gap: '12px 20px' }}>
      {items
        .filter(([, value]) => value !== undefined && value !== null && value !== '')
        .map(([label, value]) => (
          <div key={label} style={{ minWidth: 0 }}>
            <dt style={MUTED_STYLE}>{label}</dt>
            <dd style={{ margin: '3px 0 0', overflowWrap: 'anywhere' }}>{value}</dd>
          </div>
        ))}
    </dl>
  )
}
