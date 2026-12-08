import type { CSSProperties, ReactNode } from 'react'
import { EmptyState } from '@hermes/plugin-sdk'
import { keyedRows } from '../utils/row-keys'
import { STROKE } from './theme'
export type Column<T> = [label: string, render: (row: T) => ReactNode]
export function DataTable<T>({
  rows,
  rowKey,
  columns,
  action,
}: {
  rows: T[]
  rowKey: (row: T) => string
  columns: Column<T>[]
  action?: (row: T) => ReactNode
}) {
  if (!rows.length) return <EmptyState title="No records found" />
  const cell: CSSProperties = {
    padding: '7px 10px',
    textAlign: 'left',
    borderBottom: `1px solid ${STROKE}`,
    verticalAlign: 'middle',
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-(--ui-stroke-secondary)">
      <table
        style={{
          width: '100%',
          minWidth: 'max-content',
          borderCollapse: 'collapse',
          fontSize: '0.78rem',
        }}
      >
        <thead style={{ background: 'var(--ui-bg-secondary)' }}>
          <tr>
            {columns.map(([label]) => (
              <th
                key={label}
                scope="col"
                className="whitespace-nowrap font-medium text-muted-foreground"
                style={cell}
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
          {keyedRows(rows, rowKey).map(([key, row]) => (
            <tr key={key}>
              {columns.map(([label, render], column) => (
                <td
                  key={label}
                  style={{
                    ...cell,
                    maxWidth: column === 0 ? 260 : 220,
                    minWidth: column === 0 ? 120 : 64,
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
