import { Input, EmptyState, Codicon } from '@hermes/plugin-sdk'
import { useState, type ReactNode } from 'react'
import { DataTable, type Column } from '../components/data-table'
import { Badge, Button } from '../components/primitives'
import type { DetailView, DeviceFilter, InventoryRow, View, ViewData } from '../types'
import { EMPTY, date, display, human, networkLabel, securityLabel } from '../utils/formatters'

function optionalColumn<K extends keyof InventoryRow>(
  rows: InventoryRow[],
  key: K,
  label: string,
  formatter: (value: InventoryRow[K]) => string = display,
): Column<InventoryRow>[] {
  return rows.some((row) => row[key] != null) ? [[label, (row) => formatter(row[key])]] : []
}
interface InventoryProps {
  view: View
  data: ViewData
  selectedSite?: string
  onSelect: (id: string, name?: string) => void
  onDetail: (view: DetailView, id: string, name?: string) => void
  deviceFilter?: DeviceFilter
  onDeviceFilterChange?: (filter: DeviceFilter) => void
}

function inventoryTable(
  { view, selectedSite, onSelect, onDetail }: InventoryProps,
  rows: InventoryRow[],
  sourceRows: InventoryRow[],
) {
  const name = (row: InventoryRow) => display(row.name)
  let columns: Column<InventoryRow>[] = []
  let action: ((row: InventoryRow) => ReactNode) | undefined
  switch (view) {
    case 'sites':
      columns = [['Site', name], ...optionalColumn(rows, 'internalReference', 'Reference')]
      action = ({ id, name }) =>
        id ? (
          id === selectedSite ? (
            <Badge variant="success">Selected</Badge>
          ) : (
            <Button onClick={() => onSelect(id, name)}>Use site</Button>
          )
        ) : (
          EMPTY
        )
      break
    case 'devices':
      columns = [
        [
          'Device',
          (row) => (
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">
                <Codicon name="server" size="1rem" />
              </span>
              <div className="min-w-0">
                <div className="font-medium">{name(row)}</div>
                {row.model && (
                  <div className="font-mono text-xs text-muted-foreground">{row.model}</div>
                )}
              </div>
            </div>
          ),
        ],
        [
          'Status',
          (row) => (
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <span
                aria-hidden="true"
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background:
                    row.state === 'ONLINE'
                      ? 'var(--color-emerald-500, #10b981)'
                      : row.state === 'OFFLINE'
                        ? 'var(--color-red-500, #ef4444)'
                        : 'var(--ui-text-tertiary)',
                }}
              />
              {human(row.state)}
            </span>
          ),
        ],
        [
          'Firmware',
          (row) => (
            <span className="font-mono text-xs">
              {display(row.firmwareVersion)}
              {row.firmwareUpdatable === true && (
                <Badge variant="warn" title="Firmware update available">
                  Update
                </Badge>
              )}
            </span>
          ),
        ],
        ...(sourceRows.some((row) => row.uplink?.deviceId)
          ? [
              [
                'Uplink',
                (row: InventoryRow) => {
                  const id = row.uplink?.deviceId
                  return id ? (
                    <span title={id}>
                      {sourceRows.find((item) => item.id === id)?.name || 'Unresolved'}
                    </span>
                  ) : (
                    EMPTY
                  )
                },
              ] as Column<InventoryRow>,
            ]
          : []),
        ...optionalColumn(sourceRows, 'ipAddress', 'IP address'),
        ...optionalColumn(sourceRows, 'macAddress', 'MAC address'),
        ...optionalColumn(sourceRows, 'adoptedAt', 'Adopted', date),
      ]
      action = ({ id, name }) =>
        id ? (
          <div className="flex gap-1">
            <Button onClick={() => onDetail('device', id, name)}>Details</Button>
            <Button onClick={() => onDetail('device-stats', id, name)}>Stats</Button>
          </div>
        ) : (
          EMPTY
        )
      break
    case 'clients':
      columns = [
        ['Client', name],
        ['Connection', (row) => <Badge>{human(row.type)}</Badge>],
        ['Connected since', (row) => date(row.connectedAt)],
        ...optionalColumn(rows, 'ipAddress', 'IP address'),
        ...optionalColumn(rows, 'macAddress', 'MAC address'),
      ]
      action = ({ id, name }) =>
        id ? <Button onClick={() => onDetail('client', id, name)}>Details</Button> : EMPTY
      break
    case 'networks':
      columns = [
        ['Network', name],
        ['VLAN', (row) => display(row.vlanId)],
        ...optionalColumn(rows, 'default', 'Default'),
        [
          'Status',
          (row) =>
            row.enabled == null ? (
              EMPTY
            ) : (
              <Badge highlighted={row.enabled}>{row.enabled ? 'Enabled' : 'Disabled'}</Badge>
            ),
        ],
        ...optionalColumn(rows, 'management', 'Management', (value) =>
          typeof value === 'string' ? human(value) : display(value),
        ),
      ]
      break
    case 'wifi':
      columns = [
        ['SSID', name],
        [
          'Status',
          (row) =>
            row.enabled == null ? (
              EMPTY
            ) : (
              <Badge highlighted={row.enabled}>{row.enabled ? 'Enabled' : 'Disabled'}</Badge>
            ),
        ],
        ['Type', (row) => human(row.type)],
        ['Security', (row) => securityLabel(row.security)],
        ...optionalColumn(rows, 'hideName', 'Hidden'),
        ['Network', (row) => networkLabel(row.network)],
      ]
      break
    case 'cloud-hosts':
      columns = [
        [
          'Console',
          (row) => display(row.reportedState?.name || row.reportedState?.hostname || row.id),
        ],
        ['Type', (row) => human(row.type)],
        [
          'Access',
          (row) =>
            row.isBlocked == null ? (
              EMPTY
            ) : (
              <Badge variant={row.isBlocked ? 'warn' : 'success'}>
                {row.isBlocked ? 'Blocked' : 'Available'}
              </Badge>
            ),
        ],
        ['Last connection change', (row) => date(row.lastConnectionStateChange)],
        ['Host ID', (row) => display(row.id)],
      ]
      break
    case 'cloud-sites':
      columns = [
        ['Site', (row) => display(row.meta?.name || row.meta?.desc || row.siteId)],
        ['Permission', (row) => human(row.permission)],
        ['Owner', (row) => display(row.isOwner)],
        ['Time zone', (row) => display(row.meta?.timezone)],
        ['Host ID', (row) => display(row.hostId)],
      ]
      break
  }
  return { columns, action }
}

export function Inventory(props: InventoryProps) {
  const { view, data, deviceFilter = 'all', onDeviceFilterChange } = props
  const sourceRows = Array.isArray(data.data) ? data.data : []
  const [query, setQuery] = useState('')
  const [clientFilter, setClientFilter] = useState('all')
  const filter = view === 'devices' ? deviceFilter : clientFilter
  const searchable = view === 'devices' || view === 'clients'
  const needle = query.trim().toLocaleLowerCase()
  const rows = searchable
    ? sourceRows.filter((row) => {
        if (
          needle &&
          ![row.name, row.model, row.ipAddress, row.macAddress, row.type].some((value) =>
            value?.toLocaleLowerCase().includes(needle),
          )
        )
          return false
        return (
          filter === 'all' ||
          (view === 'devices' &&
            (filter === 'updates'
              ? row.firmwareUpdatable === true
              : filter === 'not-online'
                ? !!row.state && row.state !== 'ONLINE' && row.state !== 'UNKNOWN'
                : row.state === filter)) ||
          (view === 'clients' && row.type === filter)
        )
      })
    : sourceRows
  const filters =
    view === 'devices'
      ? [
          ['all', 'All'],
          ['ONLINE', 'Online'],
          ['OFFLINE', 'Offline'],
          ['updates', 'Updates'],
          ...(deviceFilter === 'not-online' ? [['not-online', 'Not online']] : []),
        ]
      : [
          ['all', 'All'],
          ...Array.from(
            new Set(sourceRows.map((row) => row.type).filter((type): type is string => !!type)),
          ).map((type) => [type, human(type)]),
        ]
  const { columns, action } = inventoryTable(props, rows, sourceRows)
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {searchable && (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="search"
            aria-label="Search this page"
            placeholder={view === 'devices' ? 'Filter by name or model' : 'Filter clients'}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            style={{ minWidth: 150, maxWidth: 270, flex: '1 1 180px' }}
          />
          {filters.map(([id, label]) => (
            <Button
              key={id}
              variant={filter === id ? 'secondary' : 'ghost'}
              aria-pressed={filter === id}
              onClick={() =>
                view === 'devices'
                  ? onDeviceFilterChange?.(id as DeviceFilter)
                  : setClientFilter(id)
              }
            >
              {label}
            </Button>
          ))}
          <span
            className="ml-auto text-xs text-muted-foreground"
            title="Search and filters apply to the loaded page only"
          >
            {rows.length} / {sourceRows.length} · Page only
          </span>
        </div>
      )}
      {searchable && sourceRows.length > 0 && !rows.length ? (
        <EmptyState title="No matches" />
      ) : (
        <DataTable
          rows={rows}
          rowKey={(row) =>
            row.id || (row.siteId ? JSON.stringify([row.hostId, row.siteId]) : JSON.stringify(row))
          }
          columns={columns}
          action={action}
        />
      )}
    </div>
  )
}
