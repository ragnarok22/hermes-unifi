import type { CSSProperties } from 'react'
export const STROKE = 'var(--ui-stroke-secondary)'
export const MUTED = 'var(--ui-text-secondary)'
export const ACCENT = 'var(--ui-accent)'
export const PANEL: CSSProperties = {
  border: '1px solid ' + STROKE,
  borderRadius: 10,
  padding: 14,
  minWidth: 0,
}
export const GRID: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 145px), 1fr))',
  gap: 10,
}
export const MUTED_STYLE: CSSProperties = { color: MUTED, fontSize: '0.78rem' }
