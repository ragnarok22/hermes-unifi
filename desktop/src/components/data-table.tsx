import type { CSSProperties, ReactNode } from 'react'
import { MUTED, PANEL, STROKE } from './theme'
export type Column<T> = [label: string, render: (row: T) => ReactNode]
export function DataTable<T>({
  rows,
  columns,
  action,
}: {
  rows: T[]
  columns: Column<T>[]
  action?: (row: T) => ReactNode
}) {
  if (!rows.length) return <div style={PANEL}>No records found.</div>
  const cell: CSSProperties = {
    padding: '11px 12px',
    textAlign: 'left',
    borderBottom: '1px solid ' + STROKE,
    verticalAlign: 'middle',
  }
  return (
    <div style={{ border: '1px solid ' + STROKE, borderRadius: 10, overflowX: 'auto' }}>
      <table
        style={{
          width: '100%',
          minWidth: 'max-content',
          borderCollapse: 'collapse',
          fontSize: '0.84rem',
        }}
      >
        <thead>
          <tr>
            {columns.map(([label]) => (
              <th
                key={label}
                scope="col"
                style={{ ...cell, color: MUTED, fontWeight: 550, whiteSpace: 'nowrap' }}
              >
                {label}
              </th>
            ))}
            {action && (
              <th scope="col" style={cell}>
                Actions
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {columns.map(([label, render], column) => (
                <td
                  key={label}
                  style={{
                    ...cell,
                    maxWidth: column === 0 ? 260 : 220,
                    minWidth: column === 0 ? 150 : 80,
                    overflowWrap: 'anywhere',
                    fontWeight: column === 0 ? 550 : 400,
                  }}
                >
                  {render(row)}
                </td>
              ))}
              {action && <td style={cell}>{action(row)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
