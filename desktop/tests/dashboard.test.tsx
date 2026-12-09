import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { PluginContext } from '@hermes/plugin-sdk'
import { host, gatewayActivationEpoch, ROUTES_AREA, SIDEBAR_NAV_AREA } from './sdk-mock'
import plugin from '../src/index'
import { routeKey } from '../src/api/unifi'
import type { ProfileRoute, ViewResult } from '../src/types'

const remote: ProfileRoute = {
  connectionId: 'mini-pc',
  profile: 'hephaestus',
  targetProfile: 'hephaestus',
  mode: 'remote',
}
const other: ProfileRoute = {
  connectionId: 'mini-pc',
  profile: 'default',
  targetProfile: 'default',
  mode: 'remote',
}
const overview: ViewResult = {
  success: true,
  data: { device_count: 3, connected_client_count: 19, device_states_in_sample: { ONLINE: 3 } },
}
function harness(preference = '') {
  let stored = preference
  let pollGateway = () => {}
  const timers: Array<{ run: () => void; canceled: boolean }> = []
  const registerMany = vi.fn<PluginContext['registerMany']>(() => () => {})
  const ctx: PluginContext = {
    storage: {
      get: () => stored,
      set: (_, value) => {
        stored = String(value)
      },
      remove: () => {
        stored = ''
      },
    },
    setInterval: (run) => {
      pollGateway = run
      return () => {
        pollGateway = () => {}
      }
    },
    setTimeout: (run) => {
      const task = { run, canceled: false }
      timers.push(task)
      return () => {
        task.canceled = true
      }
    },
    registerMany,
  }
  plugin.register(ctx)
  const contributions = registerMany.mock.calls[0]?.[0] ?? []
  const page = contributions.find((item) => item.area === ROUTES_AREA)
  expect(page?.data.path).toBe('/hermes-unifi')
  expect(contributions).toContainEqual({
    id: 'nav',
    area: SIDEBAR_NAV_AREA,
    data: { path: '/hermes-unifi', label: 'UniFi', codicon: 'server' },
  })
  if (!page?.render) throw new Error('UniFi page was not registered')
  render(page.render())
  async function flush() {
    // Allow React to commit effects before draining the SDK's deferred callbacks.
    await act(async () => {})
    await act(async () => {
      for (const timer of timers.splice(0)) if (!timer.canceled) timer.run()
    })
  }
  const choose = (route: ProfileRoute) => {
    const trigger = screen.getByRole('button', { name: 'UniFi agent' })
    if (trigger.getAttribute('aria-expanded') !== 'true') fireEvent.click(trigger)
    fireEvent.click(
      screen.getByRole('menuitem', { name: `${route.profile} · ${route.connectionId}` }),
    )
  }
  const click = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name: name === 'Sites' ? 'Network sites' : name }))
  const ready = async () => {
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'UniFi agent' }) as HTMLButtonElement).disabled,
      ).toBe(false),
    )
    await act(async () => {})
  }
  const activateGateway = (epoch: number) => {
    gatewayActivationEpoch.mockReturnValue(epoch)
    act(pollGateway)
  }
  return { flush, choose, click, ready, activateGateway, stored: () => stored }
}

beforeEach(() => {
  gatewayActivationEpoch.mockReturnValue(1)
  host.profileRoutes.mockReset().mockResolvedValue([remote, other])
  host.agents.mockReset().mockResolvedValue({ agents: [], sources: [] })
  host.requestProfile.mockReset().mockResolvedValue(overview)
})
afterEach(cleanup)

test('explicit agent selection, tabs and refresh load automatically; only route is stored', async () => {
  const h = harness()
  await h.ready()
  await h.flush()
  expect(host.requestProfile).not.toHaveBeenCalled()
  h.choose(remote)
  await h.flush()
  await screen.findByText('19')
  expect(host.requestProfile).toHaveBeenCalledTimes(1)
  expect(host.requestProfile.mock.calls[0][0]).toEqual(remote)
  expect(host.requestProfile.mock.calls[0][2]).toMatchObject({
    view: 'overview',
    profile: 'hephaestus',
  })
  expect(h.stored()).toBe(routeKey(remote))
  h.click('Clients')
  await h.flush()
  expect(host.requestProfile.mock.calls[1][2]).toMatchObject({ view: 'clients' })
  h.click('Refresh')
  await h.flush()
  expect(host.requestProfile).toHaveBeenCalledTimes(3)
  await h.flush()
  expect(host.requestProfile).toHaveBeenCalledTimes(3)
})

test('opening with saved route loads once; missing route never queries another agent', async () => {
  const h = harness(routeKey(remote))
  await h.ready()
  await h.flush()
  expect(host.requestProfile).toHaveBeenCalledTimes(1)
  cleanup()
  host.requestProfile.mockClear()
  host.profileRoutes.mockResolvedValue([other])
  const missing = harness(routeKey(remote))
  await screen.findByText(/previously selected agent is not available/)
  await missing.flush()
  expect(host.requestProfile).not.toHaveBeenCalled()
})

test('Webapp uses its own served route rather than a saved Desktop route', async () => {
  const served: ProfileRoute = { ...remote, connectionId: 'local', mode: 'local' }
  host.profileRoutes.mockResolvedValue([served])
  const h = harness(routeKey(remote))
  await h.ready()
  await h.flush()
  expect(host.requestProfile).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'UniFi agent' }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'hephaestus · This device' }))
  await h.flush()
  await screen.findByText('19')
  expect(host.requestProfile).toHaveBeenCalledExactlyOnceWith(
    served,
    'plugin.hermes-unifi.desktop.view',
    { view: 'overview', profile: 'hephaestus', offset: 0 },
    60000,
    { spawnPriority: 'foreground' },
  )
  expect(h.stored()).toBe(routeKey(served))
})

test('a delayed roster cannot replace routes from a newer gateway activation', async () => {
  let finish: (routes: ProfileRoute[]) => void = () => {}
  host.profileRoutes.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  const h = harness(routeKey(remote))
  expect(host.profileRoutes).toHaveBeenCalledTimes(1)
  h.activateGateway(2)
  await h.ready()
  await h.flush()
  await screen.findByText('19')

  await act(async () => {
    finish([other])
  })

  expect(screen.getByText('19')).toBeTruthy()
  expect(host.requestProfile).toHaveBeenCalledTimes(1)
  expect(host.requestProfile.mock.lastCall?.[0]).toEqual(remote)
})

test('switching agents discards a delayed response', async () => {
  let finish: (value: ViewResult) => void = () => {}
  host.requestProfile.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  const h = harness(routeKey(remote))
  await h.ready()
  await h.flush()
  expect(host.requestProfile).toHaveBeenCalledTimes(1)
  host.requestProfile.mockResolvedValue({ success: false, error: { code: 'configuration' } })
  h.choose(other)
  await h.flush()
  await screen.findByRole('alert')
  expect(host.requestProfile.mock.calls[1][2]).toMatchObject({
    view: 'overview',
    profile: 'default',
  })
  await act(async () => {
    finish({ success: true, data: { device_count: 999 } })
  })
  expect(screen.queryByText('999')).toBeNull()
  expect(screen.getByRole('alert')).toBeTruthy()
})

test('rapid navigation coalesces pending reads', async () => {
  const h = harness(routeKey(remote))
  await h.ready()
  h.click('Clients')
  h.click('Wi-Fi')
  await h.flush()
  expect(host.requestProfile).toHaveBeenCalledTimes(1)
  expect(host.requestProfile.mock.calls[0][2]).toMatchObject({ view: 'wifi' })
})

test('site selection, details, stats and pagination use the same scoped RPC', async () => {
  host.requestProfile.mockResolvedValue({
    success: true,
    data: { data: [{ id: 'site-id', name: 'Home' }], count: 1, next_offset: 25 },
  })
  const h = harness(routeKey(remote))
  await h.ready()
  h.click('Sites')
  await h.flush()
  h.click('Use site')
  await h.flush()
  expect(host.requestProfile.mock.lastCall?.[2]).toMatchObject({
    view: 'overview',
    site_id: 'site-id',
  })
  host.requestProfile.mockResolvedValue({
    success: true,
    data: { data: [{ id: 'device-id', name: 'Gateway' }], count: 1, next_offset: 25 },
  })
  h.click('Devices')
  await h.flush()
  h.click('Next page')
  await h.flush()
  expect(host.requestProfile.mock.lastCall?.[2]).toMatchObject({
    view: 'devices',
    offset: 25,
    site_id: 'site-id',
  })
  h.click('Stats')
  await h.flush()
  expect(host.requestProfile.mock.lastCall?.[2]).toMatchObject({
    view: 'device-stats',
    identifier: 'device-id',
    site_id: 'site-id',
  })
  await waitFor(() => expect(screen.getByText('CPU utilization')).toBeTruthy())
})

test('native UI states and sidebar selection follow the loading lifecycle', async () => {
  const h = harness(routeKey(remote))
  await h.ready()
  expect(screen.getByRole('button', { name: 'Overview' }).getAttribute('aria-current')).toBe('page')
  expect(document.querySelector('[data-slot="skeleton"]')).not.toBeNull()
  await h.flush()
  await screen.findByText('19')
  expect(document.querySelector('[data-slot="skeleton"]')).toBeNull()
  host.requestProfile.mockResolvedValue({ success: true, data: { data: [], count: 0 } })
  h.click('Clients')
  expect(screen.getByRole('button', { name: 'Clients' }).getAttribute('aria-current')).toBe('page')
  await h.flush()
  expect(screen.getByText(/No records found/)).toBeTruthy()
  host.requestProfile.mockResolvedValue({ success: false, error: { code: 'configuration' } })
  h.click('Refresh')
  await h.flush()
  expect(screen.getByRole('alert')).toBeTruthy()
  expect(document.querySelector('[data-slot="error-state"]')).not.toBeNull()
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
})

test('overview status bar distinguishes the unsampled remainder', async () => {
  host.requestProfile.mockResolvedValue({
    success: true,
    data: {
      device_count: 10,
      devices_sampled: 4,
      device_states_in_sample: { ONLINE: 3, OFFLINE: 1 },
      device_states_complete: false,
    },
  })
  const h = harness(routeKey(remote))
  await h.ready()
  await h.flush()
  expect(screen.getByText('Sample: 4 of 10')).toBeTruthy()
  expect(screen.getByRole('img', { name: /6 Not sampled/ })).toBeTruthy()
})

test('device search and filters are page-local; details keep the loaded inventory', async () => {
  host.requestProfile.mockResolvedValue({
    success: true,
    data: {
      count: 2,
      total_count: 50,
      data: [
        { id: 'device-one', name: 'Gateway', state: 'ONLINE' },
        { id: 'device-two', name: 'Switch', state: 'OFFLINE' },
      ],
    },
  })
  const h = harness(routeKey(remote))
  await h.ready()
  h.click('Devices')
  await h.flush()
  const switchRow = screen.getByRole('row', { name: /Switch/ })
  const before = host.requestProfile.mock.calls.length
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search this page' }), {
    target: { value: 'switch' },
  })
  expect(screen.queryByText('Gateway')).toBeNull()
  expect(screen.getByRole('row', { name: /Switch/ })).toBe(switchRow)
  expect(host.requestProfile).toHaveBeenCalledTimes(before)
  host.requestProfile.mockResolvedValue({
    success: true,
    data: { name: 'Switch', state: 'OFFLINE' },
  })
  h.click('Details')
  await h.flush()
  expect(host.requestProfile.mock.lastCall?.[2]).toMatchObject({
    view: 'device',
    identifier: 'device-two',
  })
  expect(screen.getByText('Inventory · last loaded page')).toBeTruthy()
  expect(screen.getByText('Device information')).toBeTruthy()
  h.choose(other)
  await h.flush()
  expect(screen.queryByText('Inventory · last loaded page')).toBeNull()
})

test('grouped picker uses only exact registered routes and real roster metadata', async () => {
  const local: ProfileRoute = { ...other, connectionId: 'mac', mode: 'local' }
  host.profileRoutes.mockResolvedValue([remote, other, local])
  host.agents.mockResolvedValue({
    sources: [
      { connectionId: 'mini-pc', label: 'Hermes lab', reachable: true },
      { connectionId: 'mac', label: 'This Mac', reachable: false },
    ],
    agents: [
      {
        connectionId: 'mini-pc',
        profile: 'hephaestus',
        profileMetadata: { display_name: 'Hephaestus', description: 'Infrastructure' },
      },
      { connectionId: 'mac', profile: 'default', profileMetadata: { display_name: 'Claudio' } },
      {
        connectionId: 'mini-pc',
        profile: 'unregistered',
        profileMetadata: { display_name: 'Ghost' },
      },
    ],
  })
  const h = harness()
  await h.ready()
  fireEvent.click(screen.getByRole('button', { name: 'UniFi agent' }))
  const group = await screen.findByRole('group', { name: 'Hermes lab' })
  expect(within(group).getByText('Infrastructure')).toBeTruthy()
  expect(screen.queryByText('Ghost')).toBeNull()
  const machine = screen.getByRole('group', { name: 'This Mac' })
  fireEvent.click(within(machine).getByRole('menuitem', { name: 'Claudio · This Mac' }))
  await h.flush()
  expect(host.requestProfile.mock.lastCall?.[0]).toEqual(local)
  expect(h.stored()).toBe(routeKey(local))
  fireEvent.click(screen.getByRole('button', { name: 'UniFi agent' }))
  expect(
    within(screen.getByRole('menuitem', { name: 'Claudio · This Mac' })).getByLabelText('Selected'),
  ).toBeTruthy()
})

test('overview shortcuts apply only real page-local device filters and diagnose on demand', async () => {
  host.requestProfile.mockResolvedValue({
    success: true,
    data: {
      device_count: 3,
      firmware_updates_in_sample: 1,
      device_states_in_sample: { ONLINE: 1, OFFLINE: 1, UNKNOWN: 1 },
      device_states_complete: true,
    },
  })
  const h = harness(routeKey(remote))
  await h.ready()
  await h.flush()
  expect(screen.getByText('Worth a look')).toBeTruthy()
  host.requestProfile.mockResolvedValue({
    success: true,
    data: {
      count: 3,
      data: [
        { id: 'a', name: 'Gateway', model: 'UX7', state: 'ONLINE', firmwareUpdatable: true },
        { id: 'b', name: 'Switch', state: 'OFFLINE' },
        { id: 'c', name: 'Unknown', state: 'UNKNOWN' },
      ],
    },
  })
  h.click('Show non-online devices')
  await h.flush()
  expect(screen.getByText('Switch')).toBeTruthy()
  expect(screen.queryByText('Gateway')).toBeNull()
  expect(screen.queryByText('Unknown')).toBeNull()
  expect(host.requestProfile.mock.lastCall?.[2]).toMatchObject({ view: 'devices', offset: 0 })
  h.click('Updates')
  expect(screen.getByText('Gateway')).toBeTruthy()
  expect(screen.queryByText('Switch')).toBeNull()
  expect(host.requestProfile).toHaveBeenCalledTimes(2)
  h.click('Overview')
  host.requestProfile.mockResolvedValue({
    success: true,
    data: { device_count: 3, firmware_updates_in_sample: 1 },
  })
  await h.flush()
  h.click('Show firmware updates')
  host.requestProfile.mockResolvedValue({
    success: true,
    data: {
      data: [
        { id: 'a', name: 'Gateway', firmwareUpdatable: true },
        { id: 'b', name: 'Switch' },
      ],
    },
  })
  await h.flush()
  expect(screen.getByText('Gateway')).toBeTruthy()
  expect(screen.queryByText('Switch')).toBeNull()
  h.click('Overview')
  await h.flush()
  h.click('Diagnose')
  await h.flush()
  expect(host.requestProfile.mock.lastCall?.[2]).toMatchObject({ view: 'diagnostics' })
})

test('sidebar can collapse without changing the active view or issuing another RPC', async () => {
  const h = harness(routeKey(remote))
  await h.ready()
  await h.flush()
  const nav = screen.getByRole('navigation', { name: 'UniFi sections' })
  expect(within(nav).getByText('Inventory')).toBeTruthy()
  const before = host.requestProfile.mock.calls.length
  h.click('Collapse navigation')
  expect(within(nav).queryByText('Inventory')).toBeNull()
  expect(within(nav).getByRole('button', { name: 'Overview' }).getAttribute('aria-current')).toBe(
    'page',
  )
  await h.flush()
  expect(host.requestProfile).toHaveBeenCalledTimes(before)
  h.click('Expand navigation')
  expect(within(nav).getByText('Inventory')).toBeTruthy()
})

test('narrow pane automatically collapses navigation and keeps actions accessible', async () => {
  let notify: ResizeObserverCallback | undefined
  let disconnected = false
  class MockResizeObserver {
    constructor(callback: ResizeObserverCallback) {
      notify = callback
    }
    observe() {}
    disconnect() {
      disconnected = true
    }
  }
  vi.stubGlobal('ResizeObserver', MockResizeObserver)
  try {
    const h = harness(routeKey(remote))
    await h.ready()
    await h.flush()
    const nav = screen.getByRole('navigation', { name: 'UniFi sections' })
    const before = host.requestProfile.mock.calls.length
    await act(async () => {
      notify?.([{ contentRect: { width: 500 } } as ResizeObserverEntry], {} as ResizeObserver)
    })
    expect(within(nav).queryByText('Inventory')).toBeNull()
    expect(within(nav).getByRole('button', { name: 'Devices' })).toBeTruthy()
    expect(host.requestProfile).toHaveBeenCalledTimes(before)
    await act(async () => {
      notify?.([{ contentRect: { width: 1000 } } as ResizeObserverEntry], {} as ResizeObserver)
    })
    expect(within(nav).getByText('Inventory')).toBeTruthy()
    cleanup()
    expect(disconnected).toBe(true)
  } finally {
    cleanup()
    vi.unstubAllGlobals()
  }
})
