import type { ProfileRoute, ViewResult } from '../src/types'
import { vi } from 'vitest'
export const host = {
  state: { gateway: { get: () => 'open' } },
  profileRoutes: vi.fn<() => Promise<ProfileRoute[]>>(),
  requestProfile: vi.fn<(...args: unknown[]) => Promise<ViewResult>>(),
}
export const useValue = <T,>(atom: { get(): T }): T => atom.get()
export const gatewayActivationEpoch = vi.fn(() => 1)
export const ROUTES_AREA = 'routes'
export const SIDEBAR_NAV_AREA = 'nav'
