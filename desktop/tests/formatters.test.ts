import { expect, test } from 'vitest'
import { duration, rate, percent, securityLabel, networkLabel } from '../src/utils/formatters'
import { findRoute, routeKey } from '../src/api/unifi'
import type { ProfileRoute } from '../src/types'

test('human-friendly units and Wi-Fi labels', () => {
  expect(duration(218273)).toBe('2d 12h 37m')
  expect(rate(668056)).toBe('668.06 kbps')
  expect(rate(0)).toBe('0 bps')
  expect(percent(undefined)).toBe('—')
  expect(securityLabel({ type: 'WPA2_WPA3_PERSONAL' })).toBe('WPA2 / WPA3 Personal')
  expect(networkLabel({ type: 'SPECIFIC' })).toBe('Assigned network')
})
test('route identity is exact; never fall back to the same name on another machine', () => {
  const route: ProfileRoute = {
    connectionId: 'mini-pc',
    profile: 'hephaestus',
    targetProfile: 'hephaestus',
    mode: 'remote',
  }
  const duplicate = { ...route, connectionId: 'another-machine' }
  expect(findRoute([duplicate], routeKey(route))).toBeUndefined()
  expect(findRoute([duplicate, route], routeKey(route))).toBe(route)
})
