import { host, useValue, ROUTES_AREA, SIDEBAR_NAV_AREA, gatewayActivationEpoch } from '@hermes/plugin-sdk'
import { useEffect, useRef, useState } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'

const PATH = '/hermes-unifi'
const TABS = [
  ['overview', 'Overview'], ['sites', 'Sites'], ['devices', 'Devices'],
  ['clients', 'Clients'], ['networks', 'Networks & VLANs'], ['wifi', 'Wi-Fi'],
  ['diagnostics', 'Diagnostics'], ['cloud-hosts', 'Cloud consoles'],
  ['cloud-sites', 'Cloud sites']
]
const COLUMNS = {
  sites: [['name', 'Site'], ['internalReference', 'Reference'], ['id', 'Network UUID']],
  devices: [['name', 'Device'], ['model', 'Model'], ['state', 'State'], ['firmwareVersion', 'Firmware'], ['ipAddress', 'IP'], ['macAddress', 'MAC']],
  clients: [['name', 'Client'], ['type', 'Type'], ['connectedAt', 'Connected'], ['ipAddress', 'IP'], ['macAddress', 'MAC']],
  networks: [['name', 'Network'], ['vlanId', 'VLAN'], ['enabled', 'Enabled'], ['management', 'Management']],
  wifi: [['name', 'SSID'], ['enabled', 'Enabled'], ['type', 'Type'], ['security', 'Security'], ['network', 'Network']],
  'cloud-hosts': [['id', 'Host ID'], ['type', 'Type'], ['reportedState', 'Console'], ['isBlocked', 'Blocked']],
  'cloud-sites': [['siteId', 'Site Manager ID'], ['hostId', 'Host ID'], ['meta', 'Site'], ['permission', 'Permission']]
}
const cardStyle = { border: '1px solid var(--ui-border, #8884)', borderRadius: '8px', padding: '12px' }
const buttonStyle = { ...cardStyle, padding: '6px 12px', cursor: 'pointer' }
const text = value => value == null ? '—' : typeof value === 'object' ? JSON.stringify(value) : String(value)

function button(label, onClick, disabled = false, selected = false) {
  return jsx('button', {
    type: 'button', onClick, disabled,
    style: { ...buttonStyle, opacity: disabled ? 0.5 : 1, fontWeight: selected ? 700 : 400 },
    children: label
  })
}

function rowsTable(view, data, onSelect, onDetail, busy) {
  const rows = Array.isArray(data.data) ? data.data : []
  if (!rows.length) return jsx('p', { children: 'No records in this page.' })
  const cols = (COLUMNS[view] || []).filter(([key]) => rows.some(row => row[key] !== undefined))
  const actionable = ['sites', 'devices', 'clients'].includes(view)
  const cell = { padding: '8px', borderBottom: '1px solid var(--ui-border, #8884)', textAlign: 'left', verticalAlign: 'top' }
  return jsx('div', {
    style: { overflowX: 'auto' },
    children: jsxs('table', {
      style: { width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' },
      children: [
        jsx('thead', { children: jsx('tr', { children: [...cols.map(([key, label]) => jsx('th', { style: cell, children: label }, key)), ...(actionable ? [jsx('th', { style: cell, children: 'Actions' }, 'actions')] : [])] }) }),
        jsx('tbody', { children: rows.map((row, i) => jsx('tr', {
          children: [
            ...cols.map(([key]) => jsx('td', { style: { ...cell, overflowWrap: 'anywhere' }, children: text(row[key]) }, key)),
            ...(actionable ? [jsx('td', {
              style: cell,
              children: row.id ? view === 'sites'
                ? button('Use site', () => onSelect(row.id), busy)
                : jsxs('div', { className: 'flex flex-wrap gap-1', children: [
                    button('Details', () => onDetail(view === 'devices' ? 'device' : 'client', row.id), busy),
                    ...(view === 'devices' ? [button('Stats', () => onDetail('device-stats', row.id), busy)] : [])
                  ] }) : '—'
            }, 'actions')] : [])
          ]
        }, String(i))) })
      ]
    })
  })
}

function overview(data) {
  return jsxs('div', {
    className: 'flex flex-col gap-3',
    children: [
      jsx('div', { className: 'grid grid-cols-2 gap-2', children: [
        ['Devices', data.device_count], ['Connected clients', data.connected_client_count],
        ['Network version', data.application?.applicationVersion], ['Firmware updates (sample)', data.firmware_updates_in_sample]
      ].map(([label, value]) => jsxs('div', { style: cardStyle, children: [
        jsx('div', { className: 'text-xs opacity-70', children: label }),
        jsx('div', { className: 'text-xl font-semibold', children: text(value) })
      ] }, label)) }),
      jsx('div', { style: cardStyle, children: 'Device states: ' + text(data.device_states_in_sample) }),
      jsx('p', { className: 'text-xs opacity-70', children: data.note || 'Point-in-time controller inventory.' })
    ]
  })
}

function diagnostics(data) {
  return jsxs('div', {
    className: 'flex flex-col gap-2',
    children: [
      jsx('p', { children: 'Examined ' + text(data.devices_examined) + ' of ' + text(data.total_devices) + ' devices. Missing metrics are not treated as healthy.' }),
      ...(data.findings || []).map((item, i) => jsxs('div', { style: cardStyle, children: [
        jsx('strong', { children: text(item.severity) + ' · ' + text(item.code) }),
        jsx('p', { children: text(item.device_name || item.device_id) }),
        jsx('p', { children: text(item.suggestion) }),
        jsx('p', { className: 'text-xs opacity-70', children: text(item.evidence) })
      ] }, String(i))),
      jsx('p', { children: (data.findings || []).length ? '' : 'No findings in this sample.' }),
      jsx('details', { children: jsxs('div', { children: [
        jsx('summary', { children: 'Coverage and limitations' }),
        jsx('pre', { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }, children: JSON.stringify({ coverage: data.coverage, limitations: data.limitations, findings_truncated: data.findings_truncated }, null, 2) })
      ] }) })
    ]
  })
}

function UniFiPage({ ctx }) {
  const profile = useValue(host.state.profile)
  const gateway = useValue(host.state.gateway)
  const [epoch, setEpoch] = useState(() => gatewayActivationEpoch())
  const scope = String(profile) + ':' + String(gateway) + ':' + String(epoch)
  const [selection, setSelection] = useState({ scope, view: 'overview', site: '', offset: 0, identifier: '' })
  const [snapshot, setSnapshot] = useState(null)
  const [pending, setPending] = useState(null)
  const request = useRef(0)
  const alive = useRef(true)
  const active = selection.scope === scope ? selection : { scope, view: 'overview', site: '', offset: 0, identifier: '' }
  const view = active.view
  const busy = pending?.scope === scope
  const current = snapshot?.scope === scope && snapshot?.epoch === gatewayActivationEpoch() ? snapshot : null

  useEffect(() => {
    alive.current = true
    const stop = ctx.setInterval(() => setEpoch(gatewayActivationEpoch()), 250)
    return () => { alive.current = false; request.current++; stop() }
  }, [ctx])

  useEffect(() => {
    request.current++
    setSnapshot(null)
    setPending(null)
  }, [scope])

  function change(next) {
    request.current++
    setPending(null)
    setSnapshot(null)
    setSelection({ ...active, ...next, scope })
  }

  async function load(next = active) {
    if (!profile || gateway !== 'open' || busy) return
    const capturedEpoch = gatewayActivationEpoch()
    const capturedProfile = profile
    const id = ++request.current
    setSelection(next)
    setPending({ scope, id })
    setSnapshot(null)
    const params = new URLSearchParams({ profile: capturedProfile, offset: String(next.offset) })
    if (next.site) params.set('site_id', next.site)
    if (next.identifier) params.set('identifier', next.identifier)
    const stillCurrent = () => alive.current && request.current === id &&
      gatewayActivationEpoch() === capturedEpoch &&
      host.state.profile.get() === capturedProfile && host.state.gateway.get() === 'open'
    try {
      const result = await ctx.rest('/view/' + next.view + '?' + params.toString(), { timeoutMs: 60000 })
      if (stillCurrent()) setSnapshot({ scope, epoch: capturedEpoch, result })
    } catch {
      if (stillCurrent()) setSnapshot({ scope, epoch: capturedEpoch, result: { success: false, error: { message: 'Backend unavailable. Check the selected profile, plugin enablement and gateway connection.' } } })
    } finally {
      if (stillCurrent()) setPending(null)
    }
  }

  const data = current?.result?.success ? current.result.data : null
  const error = current?.result && !current.result.success ? current.result.error : null
  const title = TABS.find(([key]) => key === view)?.[1] || view
  const paged = data && Number.isInteger(data.next_offset)
  return jsxs('main', {
    className: 'flex h-full min-h-0 flex-col gap-3 overflow-auto p-4 text-sm',
    children: [
      jsxs('header', { className: 'flex flex-wrap items-center justify-between gap-2', children: [
        jsxs('div', { children: [jsx('h1', { className: 'text-xl font-semibold', children: 'UniFi Network' }), jsx('p', { className: 'text-xs opacity-70', children: 'Read-only · Profile: ' + (profile || 'unavailable') + ' · Gateway: ' + gateway })] }),
        button(busy ? 'Loading…' : 'Refresh', () => load(), busy || gateway !== 'open' || !profile)
      ] }),
      jsx('nav', { className: 'flex flex-wrap gap-1', children: TABS.map(([key, label]) => jsx('span', { children: button(label, () => change({ view: key, offset: 0, identifier: '' }), busy, view === key) }, key)) }),
      jsxs('div', { className: 'flex flex-wrap items-center gap-2', children: [
        jsx('strong', { children: title }),
        jsx('span', { className: 'text-xs opacity-70', children: active.site ? 'Site: ' + active.site : 'Configured or single site' }),
        ...(active.site ? [button('Clear site', () => change({ site: '', offset: 0, identifier: '' }), busy)] : []),
        ...(active.identifier ? [button('Back to inventory', () => change({ view: view === 'client' ? 'clients' : 'devices', identifier: '', offset: 0 }), busy)] : [])
      ] }),
      ...(error ? [jsx('p', { role: 'alert', style: cardStyle, children: text(error.message) })] : []),
      ...(!current && !busy ? [jsx('p', { className: 'opacity-70', children: 'Choose a view and refresh to load data for this profile.' })] : []),
      ...(data ? [
        jsx('p', { className: 'text-xs opacity-70', children: 'Connection: ' + (data.connection || (view.startsWith('cloud-') ? 'Site Manager' : 'local')) + (data.fallback_reason ? ' · Cloud unavailable; local fallback' : '') }),
        ...(view === 'overview' ? [overview(data)] : view === 'diagnostics' ? [diagnostics(data)] : COLUMNS[view] ? [
          rowsTable(view, data, site => change({ site, view: 'overview', offset: 0, identifier: '' }), (detail, identifier) => load({ ...active, view: detail, identifier, offset: 0 }), busy),
          jsx('p', { className: 'text-xs opacity-70', children: 'Records: ' + text(data.count) + (data.total_count == null ? '' : ' / ' + text(data.total_count)) + (data.complete === false ? ' · Inventory incomplete' : '') })
        ] : [jsx('pre', { style: { ...cardStyle, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }, children: JSON.stringify(data, null, 2) })]),
        ...(paged ? [button('Next page', () => load({ ...active, offset: data.next_offset }), busy)] : []),
        ...(active.offset > 0 ? [button('First page', () => load({ ...active, offset: 0 }), busy)] : [])
      ] : [])
    ]
  })
}

export default {
  id: 'hermes-unifi',
  name: 'UniFi',
  defaultEnabled: false,
  register(ctx) {
    ctx.registerMany([
      { id: 'page', area: ROUTES_AREA, data: { path: PATH }, render: () => jsx(UniFiPage, { ctx }) },
      { id: 'nav', area: SIDEBAR_NAV_AREA, data: { path: PATH, label: 'UniFi', codicon: 'server' } }
    ])
  }
}
