import type { ReactNode } from 'react'
import { ACCENT, STROKE, MUTED, PANEL, MUTED_STYLE } from './theme'

export function Button({
  children,
  onClick,
  disabled = false,
  selected = false,
}: {
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  selected?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        border: '1px solid ' + (selected ? ACCENT : STROKE),
        borderRadius: 7,
        padding: '7px 12px',
        cursor: disabled ? 'default' : 'pointer',
        color: selected ? ACCENT : 'inherit',
        opacity: disabled ? 0.5 : 1,
        fontWeight: selected ? 650 : 450,
        background: 'transparent',
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </button>
  )
}
export function Badge({
  children,
  highlighted = false,
}: {
  children: ReactNode
  highlighted?: boolean
}) {
  return (
    <span
      style={{
        border: '1px solid ' + (highlighted ? ACCENT : STROKE),
        color: highlighted ? ACCENT : MUTED,
        borderRadius: 20,
        padding: '3px 9px',
        fontSize: '0.75rem',
        display: 'inline-block',
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </span>
  )
}
export function Heading({ title, caption }: { title: string; caption?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h2 className="text-base font-semibold">{title}</h2>
      {caption && <p style={MUTED_STYLE}>{caption}</p>}
    </div>
  )
}
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={PANEL} className="flex flex-col gap-3">
      <Heading title={title} />
      {children}
    </section>
  )
}
export function TechnicalData({ data }: { data: unknown }) {
  return (
    <details style={{ ...PANEL, padding: 10 }}>
      <summary style={{ cursor: 'pointer', color: MUTED }}>Technical data (JSON)</summary>
      <pre
        style={{
          whiteSpace: 'pre-wrap',
          overflowWrap: 'anywhere',
          fontSize: '0.75rem',
          marginTop: 10,
        }}
      >
        {JSON.stringify(data, null, 2)}
      </pre>
    </details>
  )
}
