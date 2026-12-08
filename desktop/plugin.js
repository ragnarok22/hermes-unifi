import { host, useValue, ROUTES_AREA, SIDEBAR_NAV_AREA, gatewayActivationEpoch } from '@hermes/plugin-sdk'
import { useEffect, useRef, useState } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'

const PATH = '/hermes-unifi'
const TABS = [
  ['overview', 'Overview'], ['sites', 'Sites'], ['devices', 'Devices'],
  ['clients', 'Clients'], ['networks', 'Networks'], ['wifi', 'Wi-Fi'],
  ['diagnostics', 'Diagnostics'], ['cloud-hosts', 'Cloud consoles'], ['cloud-sites', 'Cloud sites']
]
const TITLES = { device: 'Device details', 'device-stats': 'Device statistics', client: 'Client details' }
const STROKE = 'var(--ui-stroke-secondary)'
const MUTED = 'var(--ui-text-secondary)'
const ACCENT = 'var(--ui-accent)'
const PANEL = { border: '1px solid ' + STROKE, borderRadius: 10, padding: 14, minWidth: 0 }
const GRID = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 145px), 1fr))', gap: 10 }
const MUTED_STYLE = { color: MUTED, fontSize: '0.78rem' }
const EMPTY = '—'
const isNumber = value => typeof value === 'number' && Number.isFinite(value)
const human = value => typeof value === 'string' ? value.toLowerCase().replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()) : EMPTY
const display = value => value == null || value === '' ? EMPTY : typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value)
const number = value => isNumber(value) ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value) : EMPTY
const percent = value => isNumber(value) ? number(value) + '%' : EMPTY
const date = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : EMPTY
function duration(seconds) {
  if (!isNumber(seconds) || seconds < 0) return EMPTY
  let remaining = Math.floor(seconds)
  const days = Math.floor(remaining / 86400)
  remaining %= 86400
  const hours = Math.floor(remaining / 3600)
  const minutes = Math.floor((remaining % 3600) / 60)
  return [days ? days + 'd' : '', hours ? hours + 'h' : '', minutes ? minutes + 'm' : ''].filter(Boolean).join(' ') || (seconds < 60 ? Math.floor(seconds) + 's' : '0m')
}
function rate(bps) {
  if (!isNumber(bps) || bps < 0) return EMPTY
  const units = ['bps', 'kbps', 'Mbps', 'Gbps', 'Tbps']
  let i = 0
  while (bps >= 1000 && i < units.length - 1) { bps /= 1000; i++ }
  return number(bps) + ' ' + units[i]
}
function speed(mbps) { return isNumber(mbps) && mbps >= 0 ? rate(mbps * 1000000) : EMPTY }
function securityLabel(value) {
  const type = value?.type
  const known = { WPA2_WPA3_PERSONAL: 'WPA2 / WPA3 Personal', WPA2_PERSONAL: 'WPA2 Personal', WPA3_PERSONAL: 'WPA3 Personal', OPEN: 'Open' }
  return known[type] || (typeof type === 'string' ? type.replace(/_/g, ' ') : EMPTY)
}
function networkLabel(value) {
  if (value?.type === 'NATIVE') return 'Native network'
  if (value?.type === 'SPECIFIC') return 'Assigned network'
  return human(value?.type)
}
const routeKey = route => JSON.stringify([route.connectionId, route.profile, route.targetProfile])
const validRoute = route => route && ['connectionId', 'profile', 'targetProfile'].every(key => typeof route[key] === 'string' && route[key].length > 0)
const freshSelection = scope => ({ scope, view: 'overview', site: '', siteName: '', offset: 0, identifier: '', detailName: '' })
const viewKey = (scope, view, site, offset, identifier, revision) => JSON.stringify([scope, view, site, offset, identifier, revision])
const findRoute = (routes, key) => routes.find(item => validRoute(item) && routeKey(item) === key)
const STORAGE_KEY = 'selectedAgentRoute.v1'
function readPreference(ctx) {
  try {
    const value = ctx.storage.get(STORAGE_KEY, null)
    return typeof value === 'string' ? value : ''
  } catch { return '' }
}
function savePreference(ctx, key) {
  try {
    if (key) ctx.storage.set(STORAGE_KEY, key)
    else ctx.storage.remove(STORAGE_KEY)
  } catch { /* Session selection still works when persistence is unavailable. */ }
}

function button(label, onClick, disabled = false, selected = false) {
  return jsx('button', {
    type: 'button', onClick, disabled,
    style: {
      border: '1px solid ' + (selected ? ACCENT : STROKE),
      borderRadius: 7, padding: '7px 12px', cursor: disabled ? 'default' : 'pointer',
      color: selected ? ACCENT : 'inherit', opacity: disabled ? 0.5 : 1,
      fontWeight: selected ? 650 : 450, background: 'transparent', whiteSpace: 'nowrap'
    },
    children: label
  })
}
function badge(label, highlighted = false) {
  return jsx('span', {
    style: { border: '1px solid ' + (highlighted ? ACCENT : STROKE), color: highlighted ? ACCENT : MUTED, borderRadius: 20, padding: '3px 9px', fontSize: '0.75rem', display: 'inline-block', whiteSpace: 'nowrap' },
    children: label
  })
}
function heading(label, caption) {
  return jsxs('div', { className: 'flex flex-col gap-1', children: [
    jsx('h2', { className: 'text-base font-semibold', children: label }),
    ...(caption ? [jsx('p', { style: MUTED_STYLE, children: caption })] : [])
  ] })
}
function metric(label, value, note, gauge) {
  return jsxs('div', { style: PANEL, className: 'flex flex-col gap-2', children: [
    jsx('span', { style: MUTED_STYLE, children: label }),
    jsx('span', { style: { fontSize: '1.5rem', fontWeight: 650, lineHeight: 1.2, overflowWrap: 'anywhere' }, children: display(value) }),
    ...(isNumber(gauge) && gauge >= 0 && gauge <= 100 ? [jsx('div', {
      role: 'progressbar', 'aria-label': label, 'aria-valuenow': gauge, 'aria-valuemin': 0, 'aria-valuemax': 100,
      style: { height: 5, background: STROKE, borderRadius: 8, overflow: 'hidden' },
      children: jsx('div', { style: { height: '100%', width: gauge + '%', background: ACCENT, borderRadius: 8 } })
    })] : []),
    ...(note ? [jsx('span', { style: MUTED_STYLE, children: note })] : [])
  ] })
}
function metrics(items) {
  return jsx('div', { style: GRID, children: items.map(([label, value, note, gauge]) => jsx('div', { children: metric(label, value, note, gauge) }, label)) })
}
function fieldGrid(items) {
  const fields = items.filter(([, value]) => value !== undefined && value !== null && value !== '')
  return jsx('dl', { style: { ...GRID, gap: '12px 20px' }, children: fields.map(([label, value]) => jsxs('div', {
    style: { minWidth: 0 }, children: [
      jsx('dt', { style: MUTED_STYLE, children: label }),
      jsx('dd', { style: { margin: '3px 0 0', overflowWrap: 'anywhere' }, children: value })
    ]
  }, label)) })
}
function section(title, content) {
  return jsxs('section', { style: PANEL, className: 'flex flex-col gap-3', children: [heading(title), content] })
}
function technical(data) {
  return jsxs('details', { style: { ...PANEL, padding: 10 }, children: [
    jsx('summary', { style: { cursor: 'pointer', color: MUTED }, children: 'Technical data (JSON)' }),
    jsx('pre', { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: '0.75rem', marginTop: 10 }, children: JSON.stringify(data, null, 2) })
  ] })
}
function table(rows, columns, action) {
  if (!rows.length) return jsx('div', { style: PANEL, children: 'No records found.' })
  const cell = { padding: '11px 12px', textAlign: 'left', borderBottom: '1px solid ' + STROKE, verticalAlign: 'middle' }
  return jsx('div', { style: { border: '1px solid ' + STROKE, borderRadius: 10, overflowX: 'auto' }, children: jsxs('table', {
    style: { width: '100%', minWidth: 'max-content', borderCollapse: 'collapse', fontSize: '0.84rem' },
    children: [
      jsx('thead', { children: jsx('tr', { children: [
        ...columns.map(([label]) => jsx('th', { scope: 'col', style: { ...cell, color: MUTED, fontWeight: 550, whiteSpace: 'nowrap' }, children: label }, label)),
        ...(action ? [jsx('th', { scope: 'col', style: cell, children: 'Actions' }, 'actions')] : [])
      ] }) }),
      jsx('tbody', { children: rows.map((row, i) => jsx('tr', {
        children: [
          ...columns.map(([label, render], index) => jsx('td', {
            style: { ...cell, maxWidth: index === 0 ? 260 : 220, minWidth: index === 0 ? 150 : 80, overflowWrap: 'anywhere', fontWeight: index === 0 ? 550 : 400 },
            children: render(row)
          }, label)),
          ...(action ? [jsx('td', { style: cell, children: action(row) }, 'actions')] : [])
        ]
      }, String(i))) })
    ]
  }) })
}
const optionalColumn = (rows, key, label, formatter = display) => rows.some(row => row[key] != null) ? [[label, row => formatter(row[key])]] : []
function rowsTable(view, data, onSelect, onDetail) {
  const rows = Array.isArray(data.data) ? data.data : []
  const name = row => display(row.name)
  let columns = [], action
  switch (view) {
    case 'sites':
      columns = [['Site', name], ...optionalColumn(rows, 'internalReference', 'Reference')]
      action = row => row.id ? button('Use site', () => onSelect(row.id, row.name)) : EMPTY
      break
    case 'devices':
      columns = [['Device', name], ['Model', row => display(row.model)], ['Status', row => badge(human(row.state), row.state === 'ONLINE')],
        ['Firmware', row => display(row.firmwareVersion)], ...optionalColumn(rows, 'ipAddress', 'IP address'), ...optionalColumn(rows, 'macAddress', 'MAC address')]
      action = row => row.id ? jsxs('div', { className: 'flex gap-1', children: [
        button('Details', () => onDetail('device', row.id, row.name)),
        button('Stats', () => onDetail('device-stats', row.id, row.name))
      ] }) : EMPTY
      break
    case 'clients':
      columns = [['Client', name], ['Connection', row => badge(human(row.type))], ['Connected since', row => date(row.connectedAt)],
        ...optionalColumn(rows, 'ipAddress', 'IP address'), ...optionalColumn(rows, 'macAddress', 'MAC address')]
      action = row => row.id ? button('Details', () => onDetail('client', row.id, row.name)) : EMPTY
      break
    case 'networks':
      columns = [['Network', name], ['VLAN', row => display(row.vlanId)], ['Status', row => row.enabled == null ? EMPTY : badge(row.enabled ? 'Enabled' : 'Disabled', row.enabled)],
        ...optionalColumn(rows, 'management', 'Management', value => typeof value === 'string' ? human(value) : display(value))]
      break
    case 'wifi':
      columns = [['SSID', name], ['Status', row => row.enabled == null ? EMPTY : badge(row.enabled ? 'Enabled' : 'Disabled', row.enabled)],
        ['Type', row => human(row.type)], ['Security', row => securityLabel(row.security)], ['Network', row => networkLabel(row.network)]]
      break
    case 'cloud-hosts':
      columns = [['Console', row => display(row.reportedState?.name || row.reportedState?.hostname || row.id)], ['Type', row => human(row.type)],
        ['Access', row => row.isBlocked == null ? EMPTY : badge(row.isBlocked ? 'Blocked' : 'Available', !row.isBlocked)],
        ['Last connection change', row => date(row.lastConnectionStateChange)], ['Host ID', row => display(row.id)]]
      break
    case 'cloud-sites':
      columns = [['Site', row => display(row.meta?.name || row.meta?.desc || row.siteId)], ['Permission', row => human(row.permission)], ['Owner', row => display(row.isOwner)],
        ['Time zone', row => display(row.meta?.timezone)], ['Host ID', row => display(row.hostId)]]
      break
  }
  return table(rows, columns, action)
}
function overview(data) {
  return jsxs('div', { className: 'flex flex-col gap-3', children: [
    metrics([
      ['Devices', number(data.device_count)], ['Connected clients', number(data.connected_client_count)],
      ['Network version', data.application?.applicationVersion], ['Firmware updates', number(data.firmware_updates_in_sample), 'Devices in sample']
    ]),
    section('Device status', jsxs('div', { className: 'flex flex-wrap gap-2', children: [
      ...Object.entries(data.device_states_in_sample || {}).map(([state, count]) => jsx('span', { children: badge(human(state) + ' · ' + number(count), state === 'ONLINE') }, state)),
      ...(Object.keys(data.device_states_in_sample || {}).length === 0 ? [jsx('span', { children: 'No device status reported.' })] : []),
      ...(data.device_states_complete === false ? [jsx('span', { style: MUTED_STYLE, children: 'Partial sample' })] : [])
    ] })),
    jsx('p', { style: MUTED_STYLE, children: data.note || 'Point-in-time controller inventory.' })
  ] })
}
function deviceStats(data) {
  const radios = data.radios || []
  return jsxs('div', { className: 'flex flex-col gap-3', children: [
    metrics([
      ['CPU utilization', percent(data.cpuUtilizationPct), '', data.cpuUtilizationPct],
      ['Memory utilization', percent(data.memoryUtilizationPct), '', data.memoryUtilizationPct],
      ['Uptime', duration(data.uptimeSec)],
      ['Load average', number(data.loadAverage1Min), '1-minute average']
    ]),
    section('Uplink traffic', metrics([['Receive', rate(data.uplink?.rxRateBps)], ['Transmit', rate(data.uplink?.txRateBps)]])),
    section('System', fieldGrid([['1 min load', number(data.loadAverage1Min)], ['5 min load', number(data.loadAverage5Min)], ['15 min load', number(data.loadAverage15Min)], ['Last heartbeat', date(data.lastHeartbeatAt)], ['Next heartbeat', date(data.nextHeartbeatAt)]])),
    section('Radio statistics', table(radios, [['Band', row => isNumber(row.frequencyGHz) ? number(row.frequencyGHz) + ' GHz' : EMPTY], ['TX retries', row => percent(row.txRetriesPct)]]))
  ] })
}
function deviceDetail(data) {
  return jsxs('div', { className: 'flex flex-col gap-3', children: [
    metrics([['Model', data.model], ['Status', human(data.state)], ['Firmware', data.firmwareVersion], ['Update available', display(data.firmwareUpdatable)]]),
    section('Device information', fieldGrid([['Name', data.name], ['Supported', display(data.supported)], ['Adopted', date(data.adoptedAt)], ['Provisioned', date(data.provisionedAt)], ['IP address', data.ipAddress], ['MAC address', data.macAddress], ['Features', Array.isArray(data.features) ? data.features.map(human).join(', ') : undefined]])),
    section('Ports', table(data.ports || [], [['Port', row => display(row.idx)], ['Connector', row => display(row.connector)], ['Status', row => badge(human(row.state), row.state === 'UP')], ['Link speed', row => speed(row.speedMbps)], ['Maximum', row => speed(row.maxSpeedMbps)]])),
    section('Radios', table(data.radios || [], [['Band', row => isNumber(row.frequencyGHz) ? number(row.frequencyGHz) + ' GHz' : EMPTY], ['Channel', row => display(row.channel)], ['Width', row => isNumber(row.channelWidthMHz) ? number(row.channelWidthMHz) + ' MHz' : EMPTY], ['Standard', row => display(row.wlanStandard)]])),
    ...(data.interfaces_truncated ? [jsx('p', { style: MUTED_STYLE, children: 'Interface list is truncated.' })] : [])
  ] })
}
function clientDetail(data) {
  return section('Client information', fieldGrid([
    ['Name', data.name], ['Connection', human(data.type)], ['Connected since', date(data.connectedAt)],
    ['Access type', human(data.access?.type)], ['Authorized', display(data.access?.authorized)], ['IP address', data.ipAddress], ['MAC address', data.macAddress], ['Uplink device ID', data.uplink?.deviceId]
  ]))
}
function diagnostics(data) {
  const findings = data.findings || []
  const coverage = data.coverage || []
  const missing = coverage.reduce((n, item) => n + (item.unavailable_checks?.length || 0), 0)
  return jsxs('div', { className: 'flex flex-col gap-3', children: [
    metrics([['Devices examined', number(data.devices_examined) + ' / ' + number(data.total_devices)], ['Findings', number(findings.length), data.findings_truncated ? 'Truncated' : 'In this sample'], ['Unavailable checks', number(missing), 'Not evidence of health']]),
    heading('Findings'),
    ...(findings.length ? findings.map((item, i) => jsxs('div', { style: PANEL, className: 'flex flex-col gap-2', children: [
      jsxs('div', { className: 'flex flex-wrap items-center gap-2', children: [badge(human(item.severity), item.severity === 'warning'), jsx('strong', { children: human(item.code) })] }),
      jsx('div', { style: MUTED_STYLE, children: display(item.device_name || item.device_id) }),
      jsx('p', { children: display(item.suggestion) }),
      fieldGrid(Object.entries(item.evidence || {}).map(([key, value]) => [key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, c => c.toUpperCase()), display(value)]))
    ] }, String(i))) : [jsx('div', { style: PANEL, children: 'No findings in this sample. Unavailable checks are not treated as healthy.' })]),
    section('Coverage', table(coverage, [['Device ID', row => display(row.device_id)], ['Unavailable checks', row => (row.unavailable_checks || []).map(human).join(', ') || 'None reported'], ['Errors', row => (row.errors || []).map(item => human(item.code)).join(', ') || 'None reported']])),
    section('Limitations', jsx('ul', { style: { paddingLeft: 20, color: MUTED, listStyle: 'disc' }, children: (data.limitations || []).map((item, i) => jsx('li', { children: item }, String(i))) }))
  ] })
}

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
  const [selectedKey, setSelectedKey] = useState(() => readPreference(ctx))
  const route = roster.epoch === epoch ? findRoute(roster.routes, selectedKey) : null
  const scope = route ? JSON.stringify([epoch, routeKey(route)]) : ''
  const [selection, setSelection] = useState(() => freshSelection(''))
  const [revision, setRevision] = useState(0)
  const [snapshot, setSnapshot] = useState(null)
  const [pending, setPending] = useState(null)
  const request = useRef(0)
  const rosterRequest = useRef(0)
  const alive = useRef(true)
  const active = selection.scope === scope ? selection : freshSelection(scope)
  const { view, site, offset, identifier } = active
  const key = viewKey(scope, view, site, offset, identifier, revision)
  const current = snapshot?.key === key && snapshot?.epoch === gatewayActivationEpoch() && !!route ? snapshot : null
  const busy = !!route && (!current || pending === key)

  useEffect(() => {
    alive.current = true
    // This checks local SDK state only, not UniFi or a remote gateway.
    const stop = ctx.setInterval(() => setEpoch(gatewayActivationEpoch()), 250)
    return () => { alive.current = false; request.current++; rosterRequest.current++; stop() }
  }, [ctx])

  async function refreshRoutes() {
    const capturedEpoch = gatewayActivationEpoch()
    const id = ++rosterRequest.current
    const stillCurrent = () => alive.current && rosterRequest.current === id && gatewayActivationEpoch() === capturedEpoch
    request.current++
    setSnapshot(null)
    setPending(null)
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
  useEffect(() => { refreshRoutes() }, [epoch])

  function chooseAgent(nextKey) {
    if (nextKey && !findRoute(roster.routes, nextKey)) return
    request.current++
    setSnapshot(null)
    setPending(null)
    setSelectedKey(nextKey)
    savePreference(ctx, nextKey)
    setSelection(freshSelection(nextKey ? JSON.stringify([epoch, nextKey]) : ''))
  }
  function change(next) {
    request.current++
    setSnapshot(null)
    setPending(null)
    setSelection({ ...active, ...next, scope })
    // A same-view click should also reload, without changing the selected route.
    setRevision(value => value + 1)
  }
  function refresh() {
    request.current++
    setSnapshot(null)
    setPending(null)
    setRevision(value => value + 1)
  }

  useEffect(() => {
    if (!route || gatewayActivationEpoch() !== epoch) return
    const capturedEpoch = epoch
    const capturedRoute = { ...route }
    const id = ++request.current
    const stillCurrent = () => alive.current && request.current === id && gatewayActivationEpoch() === capturedEpoch
    const params = { view, profile: capturedRoute.targetProfile, offset }
    if (site) params.site_id = site
    if (identifier) params.identifier = identifier
    setPending(key)
    // Coalesce rapid navigation before opening a gateway request. Existing in-flight
    // reads cannot be cancelled by the SDK; their results are ignored on navigation.
    const cancel = ctx.setTimeout(async () => {
      if (!stillCurrent()) return
      try {
        const inventory = await host.profileRoutes()
        if (!stillCurrent()) return
        const registered = findRoute(inventory, routeKey(capturedRoute))
        if (!registered) {
          setSnapshot({ key, epoch: capturedEpoch, result: { success: false, error: { code: 'profile_scope' } } })
          return
        }
        const result = await host.requestProfile(registered, 'plugin.hermes-unifi.desktop.view', params, 60000, { spawnPriority: 'foreground' })
        if (stillCurrent()) setSnapshot({ key, epoch: capturedEpoch, result, loadedAt: new Date().toISOString() })
      } catch (error) {
        if (stillCurrent()) setSnapshot({ key, epoch: capturedEpoch, result: { success: false, error: backendError(error) } })
      } finally {
        if (stillCurrent()) setPending(null)
      }
    }, 120)
    return () => { if (request.current === id) request.current++; cancel() }
  }, [key, scope])

  const data = current?.result?.success ? current.result.data : null
  const error = current?.result && !current.result.success ? current.result.error : null
  const title = TITLES[view] || TABS.find(([id]) => id === view)?.[1] || view
  const routes = roster.epoch === epoch ? roster.routes : []
  const detail = ['device', 'device-stats', 'client'].includes(view)
  const activeTab = view === 'client' ? 'clients' : detail ? 'devices' : view
  const paged = data && Number.isInteger(data.next_offset)
  return jsxs('main', {
    className: 'flex h-full min-h-0 flex-col gap-4 overflow-auto p-4 text-sm',
    style: { maxWidth: 1440, width: '100%', margin: '0 auto' },
    children: [
      jsxs('header', { className: 'flex flex-col gap-3', children: [
        jsxs('div', { className: 'flex flex-wrap items-center justify-between gap-2', children: [
          jsxs('div', { children: [
            jsx('h1', { className: 'text-xl font-semibold', children: 'UniFi Network' }),
            jsx('p', { style: MUTED_STYLE, children: 'Network monitoring and diagnostics' })
          ] }),
          badge('Read only')
        ] }),
        jsxs('div', { className: 'flex flex-wrap items-center gap-2', children: [
          jsxs('label', { className: 'flex items-center gap-2', children: [
            jsx('span', { style: MUTED_STYLE, children: 'Agent' }),
            jsxs('select', {
              'aria-label': 'UniFi agent', value: route ? routeKey(route) : '',
              disabled: roster.loading || routes.length === 0,
              onChange: event => chooseAgent(event.target.value),
              style: { border: '1px solid ' + STROKE, borderRadius: 7, padding: '8px 10px', color: 'inherit', background: 'var(--ui-bg)', maxWidth: 300 },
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
          button('Refresh', refresh, busy || !route),
          ...(data ? [badge(data.connection === 'cloud' || view.startsWith('cloud-') ? 'Cloud' : 'Local', true)] : [])
        ] }),
        jsx('div', { style: MUTED_STYLE, children: route ? 'Backend: ' + route.targetProfile + ' · Gateway: ' + gateway + (current?.loadedAt ? ' · Updated ' + date(current.loadedAt) : '') : 'Choose the agent configured for UniFi.' })
      ] }),
      ...(roster.failed ? [jsx('p', { role: 'alert', style: PANEL, children: 'Unable to list Hermes agents. Check your connection and reload agents.' })] : []),
      jsx('nav', { 'aria-label': 'UniFi sections', className: 'flex flex-wrap gap-1', style: { paddingBottom: 10, borderBottom: '1px solid ' + STROKE }, children:
        TABS.map(([id, label]) => jsx('span', { children: button(label, () => change({ view: id, offset: 0, identifier: '', detailName: '' }), !route, activeTab === id) }, id))
      }),
      jsxs('div', { className: 'flex flex-wrap items-center justify-between gap-2', children: [
        heading(detail && active.detailName ? title + ' · ' + active.detailName : title, active.site ? 'Site: ' + (active.siteName || active.site) : 'Configured or single site'),
        jsxs('div', { className: 'flex flex-wrap gap-1', children: [
          ...(active.site ? [button('Clear site', () => change({ site: '', siteName: '', offset: 0, identifier: '', detailName: '', view: detail ? 'devices' : view }))] : []),
          ...(detail ? [button('Back to inventory', () => change({ view: activeTab, identifier: '', detailName: '', offset: 0 }))] : [])
        ] })
      ] }),
      ...(error ? [jsxs('div', { role: 'alert', style: PANEL, className: 'flex flex-col gap-2', children: [
        jsx('strong', { children: 'Unable to load ' + title.toLowerCase() }),
        jsx('p', { children: errorMessage(error) }),
        jsx('div', { children: button('Try again', refresh) })
      ] })] : []),
      ...(!route && !roster.failed ? [jsx('div', { style: PANEL, children: roster.loading ? 'Discovering available agents…' : selectedKey ? 'The previously selected agent is not available. Select an available agent or reload the list.' : 'Select an agent to load your network automatically.' })] : []),
      ...(busy ? [jsxs('div', { style: PANEL, role: 'status', className: 'flex flex-col gap-2', children: [jsx('strong', { children: 'Loading ' + title.toLowerCase() + '…' }), jsx('span', { style: MUTED_STYLE, children: 'Requesting data from ' + route.profile })] })] : []),
      ...(data ? [
        ...(data.fallback_reason ? [jsx('p', { style: MUTED_STYLE, children: 'Cloud unavailable; using verified local fallback.' })] : []),
        ...(view === 'overview' ? [overview(data)] : view === 'device-stats' ? [deviceStats(data)] : view === 'device' ? [deviceDetail(data)] : view === 'client' ? [clientDetail(data)] : view === 'diagnostics' ? [diagnostics(data)] : [
          rowsTable(view, data, (siteId, siteName) => change({ site: siteId, siteName: siteName || '', view: 'overview', offset: 0, identifier: '' }),
            (targetView, id, name) => change({ view: targetView, identifier: id, detailName: name || '', offset: 0 })),
          jsx('p', { style: MUTED_STYLE, children: 'Records: ' + display(data.count) + (data.total_count == null ? '' : ' / ' + display(data.total_count)) + (data.complete === false ? ' · Inventory incomplete' : '') })
        ]),
        jsxs('div', { className: 'flex flex-wrap gap-2', children: [
          ...(active.offset > 0 ? [button('First page', () => change({ offset: 0 }))] : []),
          ...(paged ? [button('Next page', () => change({ offset: data.next_offset }))] : [])
        ] }),
        technical(data)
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
