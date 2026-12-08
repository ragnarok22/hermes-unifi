import { Input, EmptyState } from '@hermes/plugin-sdk'
import { useState, type ReactNode } from 'react'
import { DataTable, type Column } from '../components/data-table'
import { Badge, Button } from '../components/primitives'
import type { DetailView, InventoryRow, View, ViewData } from '../types'
import { EMPTY, date, display, human, networkLabel, securityLabel } from '../utils/formatters'

function optionalColumn<K extends keyof InventoryRow>(
  rows: InventoryRow[],
  key: K,
  label: string,
  formatter: (value: InventoryRow[K]) => string = display,
): Column<InventoryRow>[] {
  return rows.some((row) => row[key] != null) ? [[label, (row) => formatter(row[key])]] : []
}
export function Inventory({
  view,
  data,
  selectedSite,
  onSelect,
  onDetail,
}: {
  view: View
  data: ViewData
  selectedSite?: string
  onSelect: (id: string, name?: string) => void
  onDetail: (view: DetailView, id: string, name?: string) => void
}) {
  const sourceRows = Array.isArray(data.data) ? data.data : []
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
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
            (filter === 'other'
              ? row.state !== 'ONLINE' && row.state !== 'OFFLINE'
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
          ['other', 'Other'],
        ]
      : [
          ['all', 'All'],
          ...Array.from(
            new Set(sourceRows.map((row) => row.type).filter((type): type is string => !!type)),
          ).map((type) => [type, human(type)]),
        ]
  const name = (row: InventoryRow) => display(row.name)
  let columns: Column<InventoryRow>[] = []
  let action: ((row: InventoryRow) => ReactNode) | undefined
  switch (view) {
    case 'sites':
      columns = [['Site', name], ...optionalColumn(rows, 'internalReference', 'Reference')]
      action = (row) =>
        row.id ? (
          row.id === selectedSite ? (
            <Badge variant="success">Selected</Badge>
          ) : (
            <Button onClick={() => onSelect(row.id!, row.name)}>Use site</Button>
          )
        ) : (
          EMPTY
        )
      break
    case 'devices':
      columns = [
        ['Device', name],
        ['Model', (row) => display(row.model)],
        [
          'Status',
          (row) => (
            <Badge
              variant={
                row.state === 'ONLINE' ? 'success' : row.state === 'OFFLINE' ? 'warn' : 'muted'
              }
            >
              {human(row.state)}
            </Badge>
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
        ...optionalColumn(rows, 'ipAddress', 'IP address'),
        ...optionalColumn(rows, 'macAddress', 'MAC address'),
      ]
      action = (row) =>
        row.id ? (
          <div className="flex gap-1">
            <Button onClick={() => onDetail('device', row.id!, row.name)}>Details</Button>
            <Button onClick={() => onDetail('device-stats', row.id!, row.name)}>Stats</Button>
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
      action = (row) =>
        row.id ? (
          <Button onClick={() => onDetail('client', row.id!, row.name)}>Details</Button>
        ) : (
          EMPTY
        )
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
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {searchable && (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="search"
            aria-label="Search this page"
            placeholder={view === 'devices' ? 'Name, model, IP or MAC' : 'Name, IP or MAC'}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            style={{ minWidth: 150, maxWidth: 270, flex: '1 1 180px' }}
          />
          {filters.map(([id, label]) => (
            <Button
              key={id}
              variant={filter === id ? 'secondary' : 'ghost'}
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
            >
              {label}
            </Button>
          ))}
          <span
            className="ml-auto text-xs text-muted-foreground"
            title="Search and filters apply to the loaded page only"
          >
            {rows.length} / {sourceRows.length} · This page only
          </span>
        </div>
      )}
      {searchable && sourceRows.length > 0 && !rows.length ? (
        <EmptyState title="No matches" />
      ) : (
        <DataTable rows={rows} columns={columns} action={action} />
      )}
    </div>
  )
}
