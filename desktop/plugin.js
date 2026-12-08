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
      jsx('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: '10px' }, children: [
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

const routeKey = route => JSON.stringify([route.connectionId, route.profile, route.targetProfile])
const validRoute = route => route && ['connectionId', 'profile', 'targetProfile'].every(key => typeof route[key] === 'string' && route[key].length > 0)
const freshSelection = scope => ({ scope, view: 'overview', site: '', offset: 0, identifier: '' })

function backendError(error) {
  // Never render raw exception text: transport errors can carry internal details.
  const message = String(error?.message || '')
  if (/\b401\b|\b403\b|permission.denied|unauthori[sz]ed|forbidden/i.test(message)) {
    return { code: 'gateway_auth', message: 'Hermes denied access to this agent. Check its connection and session permissions.' }
  }
  if (/32601|unknown method|method not found|plugin-rpc-v1/i.test(message)) {
    return { code: 'rpc_unavailable', message: 'The selected agent does not expose UniFi Desktop RPC. Install or update the agent plugin, enable it and restart its gateway.' }
  }
  if (/timed? ?out|deadline/i.test(message)) {
    return { code: 'gateway_timeout', message: 'The selected agent did not respond in time. Check its connection and try again.' }
  }
  return { code: 'gateway_unavailable', message: 'Could not reach the selected agent. Check its connection and plugin enablement.' }
}

function errorMessage(error) {
  switch (error?.code) {
    case 'configuration': return 'UniFi is not configured correctly for this agent. Check its own .env on the Hermes server (cloud or local mode, API key and optional site settings).'
    case 'profile_scope': return 'Hermes routed this request to a different profile or could not verify its scope. No data was loaded. Refresh the agent list and select the agent again.'
    case 'unauthorized': return 'UniFi rejected this agent’s API key. Check the key on the Hermes server.'
    case 'forbidden': return 'The UniFi API key does not have permission for this operation.'
    case 'connection': return 'The UniFi connection or TLS validation failed. Check the configured endpoint and certificate trust.'
    case 'site_required': return 'Multiple Network sites are available. Load Sites and select one.'
    default: return error?.message || 'Unable to load this view.'
  }
}

function UniFiPage({ ctx }) {
  const gateway = useValue(host.state.gateway)
  const [epoch, setEpoch] = useState(() => gatewayActivationEpoch())
  const [roster, setRoster] = useState({ epoch: -1, routes: [], loading: false, failed: false })
  const [selected, setSelected] = useState(null)
  const route = selected?.epoch === epoch && roster.epoch === epoch ? roster.routes.find(item => routeKey(item) === selected.key) : null
  const scope = route ? JSON.stringify([epoch, routeKey(route)]) : ''
  const [selection, setSelection] = useState(() => freshSelection(''))
  const [snapshot, setSnapshot] = useState(null)
  const [pending, setPending] = useState(null)
  const request = useRef(0)
  const rosterRequest = useRef(0)
  const alive = useRef(true)
  const active = selection.scope === scope ? selection : freshSelection(scope)
  const view = active.view
  const busy = pending?.scope === scope && !!route
  const current = snapshot?.scope === scope && snapshot?.epoch === gatewayActivationEpoch() && !!route ? snapshot : null

  useEffect(() => {
    alive.current = true
    const stop = ctx.setInterval(() => setEpoch(gatewayActivationEpoch()), 250)
    return () => { alive.current = false; request.current++; rosterRequest.current++; stop() }
  }, [ctx])

  async function refreshRoutes() {
    const capturedEpoch = gatewayActivationEpoch()
    const id = ++rosterRequest.current
    const stillCurrent = () => alive.current && rosterRequest.current === id && gatewayActivationEpoch() === capturedEpoch
    // Invalidate data while refreshing routes, including when an agent was removed.
    request.current++
    setSnapshot(null)
    setPending(null)
    setSelected(null)
    setSelection(freshSelection(''))
    setRoster({ epoch: capturedEpoch, routes: [], loading: true, failed: false })
    try {
      const inventory = await host.profileRoutes()
      if (stillCurrent()) {
        const routes = [...new Map(inventory.filter(validRoute).map(item => [routeKey(item), item])).values()]
        setRoster({ epoch: capturedEpoch, routes, loading: false, failed: false })
      }
    } catch {
      if (stillCurrent()) setRoster({ epoch: capturedEpoch, routes: [], loading: false, failed: true })
    }
  }

  useEffect(() => {
    refreshRoutes()
  }, [epoch])

  function chooseAgent(key) {
    request.current++
    setSnapshot(null)
    setPending(null)
    setSelected(key ? { epoch, key } : null)
    setSelection(freshSelection(key ? JSON.stringify([epoch, key]) : ''))
  }

  function change(next) {
    request.current++
    setPending(null)
    setSnapshot(null)
    setSelection({ ...active, ...next, scope })
  }

  async function load(next = active) {
    if (!route || busy || gatewayActivationEpoch() !== epoch) return
    const capturedEpoch = gatewayActivationEpoch()
    const capturedRoute = { ...route }
    const id = ++request.current
    setSelection(next)
    setPending({ scope, id })
    setSnapshot(null)
    const params = { view: next.view, profile: capturedRoute.targetProfile, offset: next.offset }
    if (next.site) params.site_id = next.site
    if (next.identifier) params.identifier = next.identifier
    const stillCurrent = () => alive.current && request.current === id && gatewayActivationEpoch() === capturedEpoch
    try {
      // Recheck the exact connection/profile/target tuple, never route by bare profile name.
      const routes = await host.profileRoutes()
      if (!stillCurrent()) return
      const registered = routes.find(item => validRoute(item) && routeKey(item) === routeKey(capturedRoute))
      if (!registered) {
        setSnapshot({ scope, epoch: capturedEpoch, result: { success: false, error: { code: 'profile_scope' } } })
        return
      }
      const result = await host.requestProfile(registered, 'plugin.hermes-unifi.desktop.view', params, 60000, { spawnPriority: 'foreground' })
      if (stillCurrent()) setSnapshot({ scope, epoch: capturedEpoch, result })
    } catch (error) {
      if (stillCurrent()) setSnapshot({ scope, epoch: capturedEpoch, result: { success: false, error: backendError(error) } })
    } finally {
      if (stillCurrent()) setPending(null)
    }
  }

  const data = current?.result?.success ? current.result.data : null
  const error = current?.result && !current.result.success ? current.result.error : null
  const title = TABS.find(([key]) => key === view)?.[1] || view
  const paged = data && Number.isInteger(data.next_offset)
  const routes = roster.epoch === epoch ? roster.routes : []
  return jsxs('main', {
    className: 'flex h-full min-h-0 flex-col gap-4 overflow-auto p-4 text-sm',
    style: { maxWidth: '1440px', width: '100%', margin: '0 auto' },
    children: [
      jsxs('header', { className: 'flex flex-wrap items-center justify-between gap-3', children: [
        jsxs('div', { children: [
          jsx('h1', { className: 'text-xl font-semibold', children: 'UniFi Network' }),
          jsx('p', { className: 'text-xs opacity-70', children: 'Read-only network monitoring · ' + (route ? 'Agent: ' + route.profile : 'Select an agent') })
        ] }),
        jsxs('div', { className: 'flex flex-wrap items-center gap-2', children: [
          jsxs('label', { className: 'flex items-center gap-2', children: [
            jsx('span', { children: 'Agent' }),
            jsxs('select', {
              'aria-label': 'UniFi agent', value: route ? routeKey(route) : '',
              disabled: roster.loading || routes.length === 0,
              onChange: event => chooseAgent(event.target.value),
              style: { ...buttonStyle, color: 'inherit', background: 'var(--ui-bg, var(--background, #20232b))', maxWidth: '320px' },
              children: [
                jsx('option', { value: '', children: roster.loading ? 'Loading agents…' : 'Choose an agent' }),
                ...routes.map(item => jsx('option', {
                  value: routeKey(item),
                  children: item.profile + (item.targetProfile !== item.profile ? ' → ' + item.targetProfile : '') +
                    ' (' + item.mode + (routes.filter(other => other.profile === item.profile).length > 1 ? ' · ' + item.connectionId : '') + ')'
                }, routeKey(item)))
              ]
            })
          ] }),
          button('Reload agents', refreshRoutes, roster.loading),
          button(busy ? 'Loading…' : 'Refresh', () => load(), busy || !route)
        ] })
      ] }),
      ...(roster.failed ? [jsx('p', { role: 'alert', style: cardStyle, children: 'Unable to list Hermes agents. Check your Desktop connection, then reload agents.' })] : []),
      jsx('nav', { className: 'flex flex-wrap gap-1', children: TABS.map(([key, label]) => jsx('span', { children: button(label, () => change({ view: key, offset: 0, identifier: '' }), busy || !route, view === key) }, key)) }),
      jsxs('div', { className: 'flex flex-wrap items-center justify-between gap-2', children: [
        jsxs('div', { className: 'flex flex-wrap items-center gap-2', children: [
          jsx('strong', { children: title }),
          jsx('span', { className: 'text-xs opacity-70', children: active.site ? 'Site: ' + active.site : 'Configured or single site' }),
          ...(active.site ? [button('Clear site', () => change({ site: '', offset: 0, identifier: '' }), busy)] : []),
          ...(active.identifier ? [button('Back to inventory', () => change({ view: view === 'client' ? 'clients' : 'devices', identifier: '', offset: 0 }), busy)] : [])
        ] }),
        jsx('span', { className: 'text-xs opacity-70', children: route ? 'Backend profile: ' + route.targetProfile + ' · Desktop gateway: ' + gateway : 'No agent selected' })
      ] }),
      ...(error ? [jsxs('div', { role: 'alert', style: { ...cardStyle, borderColor: 'var(--ui-text-tertiary, #888)' }, children: [
        jsx('strong', { children: 'Unable to load ' + title.toLowerCase() }),
        jsx('p', { className: 'mt-1', children: errorMessage(error) })
      ] })] : []),
      ...(!route && !roster.failed ? [jsx('div', { style: cardStyle, children: roster.loading ? 'Discovering available Hermes agents…' : 'Select the agent where UniFi is installed and configured. Opening a chat does not change this panel’s agent.' })] : []),
      ...(busy ? [jsx('p', { role: 'status', className: 'opacity-70', children: 'Loading ' + title.toLowerCase() + ' from ' + route.profile + '…' })] : []),
      ...(!current && !busy && route ? [jsx('div', { style: cardStyle, children: 'Press Refresh to load this view from the selected agent.' })] : []),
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
