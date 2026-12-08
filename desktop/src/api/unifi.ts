import { host } from '@hermes/plugin-sdk'
import type { ProfileRoute, ViewParams, ViewResult } from '../types'

export const routeKey = (
  route: Pick<ProfileRoute, 'connectionId' | 'profile' | 'targetProfile'>,
): string => JSON.stringify([route.connectionId, route.profile, route.targetProfile])
export const validRoute = (route: ProfileRoute): boolean =>
  !!route &&
  [route.connectionId, route.profile, route.targetProfile].every(
    (value) => typeof value === 'string' && value.length > 0,
  )
export const findRoute = (routes: ProfileRoute[], key: string): ProfileRoute | undefined =>
  routes.find((item) => validRoute(item) && routeKey(item) === key)

export async function listRoutes(): Promise<ProfileRoute[]> {
  const inventory = await host.profileRoutes()
  return [...new Map(inventory.filter(validRoute).map((item) => [routeKey(item), item])).values()]
}
export async function readView(
  route: ProfileRoute,
  params: ViewParams,
  stillCurrent: () => boolean,
): Promise<ViewResult | undefined> {
  const inventory = await host.profileRoutes()
  if (!stillCurrent()) return undefined
  const registered = findRoute(inventory, routeKey(route))
  if (!registered) return { success: false, error: { code: 'profile_scope' } }
  return host.requestProfile<ViewResult>(
    registered,
    'plugin.hermes-unifi.desktop.view',
    { ...params },
    60000,
    { spawnPriority: 'foreground' },
  )
}
