// Narrow declaration of the public SDK surface used by this plugin.
// Source: Hermes Agent v0.23.6, desktop-plugin-sdk.md and sdk/profile-request.ts.
// Hermes supplies the actual implementation; this is not an SDK shim at runtime.
declare module '@hermes/plugin-sdk' {
  import type { ReactNode } from 'react'
  type ProfileRoute = import('./types').ProfileRoute
  export interface ReadableAtom<T> {
    get(): T
  }
  export interface PluginContext {
    storage: {
      get<T>(key: string, fallback: T): unknown
      set(key: string, value: unknown): void
      remove(key: string): void
    }
    setInterval(callback: () => void, ms: number): () => void
    setTimeout(callback: () => void, ms: number): () => void
    registerMany(
      contributions: Array<{
        id: string
        area: string
        data: Record<string, unknown>
        render?: () => ReactNode
      }>,
    ): () => void
  }
  export const host: {
    state: { gateway: ReadableAtom<string> }
    profileRoutes(): Promise<ProfileRoute[]>
    requestProfile<T>(
      route: ProfileRoute,
      method: string,
      params: Record<string, unknown>,
      timeoutMs?: number,
      options?: { spawnPriority: 'foreground' | 'background' },
    ): Promise<T>
  }
  export function useValue<T>(atom: ReadableAtom<T>): T
  export function gatewayActivationEpoch(): number
  export const ROUTES_AREA: string
  export const SIDEBAR_NAV_AREA: string
}
