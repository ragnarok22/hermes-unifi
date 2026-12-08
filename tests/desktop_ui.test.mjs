import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import vm from 'node:vm'

const source = readFileSync(new URL('../desktop/plugin.js', import.meta.url), 'utf8')
const remote = { connectionId: 'mini-pc', profile: 'hephaestus', targetProfile: 'hephaestus', mode: 'remote' }
const other = { connectionId: 'mini-pc', profile: 'default', targetProfile: 'default', mode: 'remote' }
const makeKey = route => JSON.stringify([route.connectionId, route.profile, route.targetProfile])

// Execute the uncompiled SDK module with a minimal deterministic hook/JSX host.
function harness(preference = '', inventory = [remote, other]) {
  let hooks = [], cursor = 0, effects = [], dirty = true, tree, epoch = 1
  let timers = [], sequence = [], stored = preference, resultFactory = () => Promise.resolve({ success: true, data: { device_count: 3, connected_client_count: 19, device_states_in_sample: { ONLINE: 3 } } })
  const host = {
    state: { gateway: 'open' },
    profileRoutes: async () => inventory,
    requestProfile: (...args) => { sequence.push(args); return resultFactory(...args) }
  }
  const ctx = {
    storage: { get: () => stored, set: (_, value) => { stored = value }, remove: () => { stored = '' } },
    setInterval: () => () => {},
    setTimeout: fn => { const job = { fn, cancelled: false }; timers.push(job); return () => { job.cancelled = true } }
  }
  const jsx = (tag, props) => ({ tag, ...props })
  const useState = init => {
    const i = cursor++
    if (!(i in hooks)) hooks[i] = typeof init === 'function' ? init() : init
    return [hooks[i], value => {
      const next = typeof value === 'function' ? value(hooks[i]) : value
      if (!Object.is(next, hooks[i])) { hooks[i] = next; dirty = true }
    }]
  }
  const useRef = value => { const i = cursor++; return hooks[i] ?? (hooks[i] = { current: value }) }
  const useEffect = (fn, deps) => {
    const i = cursor++
    const old = hooks[i]
    if (!old || deps.some((value, j) => !Object.is(value, old.deps[j]))) {
      effects.push(() => { old?.cleanup?.(); hooks[i] = { deps, cleanup: fn() } })
    }
  }
  const sandbox = { host, jsx, jsxs: jsx, useState, useRef, useEffect, useValue: x => x, gatewayActivationEpoch: () => epoch, ROUTES_AREA: 'routes', SIDEBAR_NAV_AREA: 'nav' }
  vm.createContext(sandbox)
  const code = source.replace(/^import .*$/gm, '').replace('export default {', 'const plugin = {')
  vm.runInContext(code + '\nthis.api = { UniFiPage, routeKey, viewKey, findRoute, duration, rate, securityLabel, networkLabel, percent, deviceStats, diagnostics }', sandbox)
  const api = sandbox.api
  async function settle() {
    for (let i = 0; i < 25; i++) {
      if (dirty) { dirty = false; cursor = 0; tree = api.UniFiPage({ ctx }); const work = effects; effects = []; work.forEach(fn => fn()) }
      // Drain the VM and host promise queues before checking for a pending render.
      await setImmediate()
      if (!dirty) break
    }
    assert.equal(dirty, false, 'hooks did not settle')
  }
  async function flush() { await settle(); const jobs = timers; timers = []; for (const job of jobs) if (!job.cancelled) void job.fn(); await setImmediate(); await settle() }
  function find(predicate, node = tree) {
    if (!node || typeof node !== 'object') return undefined
    if (Array.isArray(node)) { for (const child of node) { const hit = find(predicate, child); if (hit) return hit } return undefined }
    return predicate(node) ? node : find(predicate, node.children)
  }
  const click = label => { const el = find(n => n.tag === 'button' && n.children === label); assert.ok(el, label); assert.equal(el.disabled, false); el.onClick() }
  return { api, sequence, settle, flush, find, click, choose: route => find(n => n.tag === 'select').onChange({ target: { value: makeKey(route) } }), stored: () => stored, setResult: factory => { resultFactory = factory }, setInventory: next => { inventory = next } }
}

test('human-friendly units and Wi-Fi labels', () => {
  const { api } = harness()
  assert.equal(api.duration(218273), '2d 12h 37m')
  assert.equal(api.rate(668056), '668.06 kbps')
  assert.equal(api.rate(0), '0 bps')
  assert.equal(api.percent(undefined), '—')
  assert.equal(api.securityLabel({ type: 'WPA2_WPA3_PERSONAL' }), 'WPA2 / WPA3 Personal')
  assert.equal(api.networkLabel({ type: 'SPECIFIC' }), 'Assigned network')
})

test('route identity is exact; no fallback to same name on another machine', () => {
  const { api } = harness()
  const duplicate = { ...remote, connectionId: 'another-machine' }
  assert.equal(api.findRoute([duplicate], makeKey(remote)), undefined)
  assert.equal(api.findRoute([duplicate, remote], makeKey(remote)), remote)
})

test('first explicit selection, tabs and refresh load automatically; only route is saved', async () => {
  const h = harness()
  await h.flush()
  assert.equal(h.sequence.length, 0)
  h.choose(remote)
  await h.flush()
  assert.equal(h.sequence.length, 1)
  assert.equal(h.sequence[0][0].connectionId, 'mini-pc')
  assert.equal(h.sequence[0][2].profile, 'hephaestus')
  assert.equal(h.sequence[0][2].view, 'overview')
  assert.equal(h.stored(), makeKey(remote))
  h.click('Clients')
  await h.flush()
  assert.equal(h.sequence.length, 2)
  assert.equal(h.sequence[1][2].view, 'clients')
  h.click('Refresh')
  await h.flush()
  assert.equal(h.sequence.length, 3)
  await h.flush()
  assert.equal(h.sequence.length, 3, 'no polling or duplicate request')
})

test('opening with saved route loads once, unavailable saved route never queries another agent', async () => {
  const h = harness(makeKey(remote))
  await h.flush()
  assert.equal(h.sequence.length, 1)
  const missing = harness(makeKey(remote), [other])
  await missing.flush()
  assert.equal(missing.sequence.length, 0)
})

test('switching agents discards delayed results and never reuses site scope', async () => {
  const h = harness(makeKey(remote))
  let finish
  h.setResult(() => new Promise(resolve => { finish = resolve }))
  await h.flush()
  assert.equal(h.sequence.length, 1)
  h.setResult(() => Promise.resolve({ success: false, error: { code: 'configuration' } }))
  h.choose(other)
  await h.flush()
  assert.equal(h.sequence.length, 2)
  assert.equal(h.sequence[1][2].profile, 'default')
  finish({ success: true, data: { device_count: 999 } })
  await h.settle()
  assert.ok(h.find(n => n.role === 'alert'))
  assert.equal(h.find(n => n.children === '999'), undefined)
})

test('rapid tab navigation coalesces pending reads', async () => {
  const h = harness(makeKey(remote))
  await h.settle()
  h.click('Clients')
  await h.settle()
  h.click('Wi-Fi')
  await h.flush()
  assert.equal(h.sequence.length, 1)
  assert.equal(h.sequence[0][2].view, 'wifi')
})
