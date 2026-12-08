// Narrow declaration of the public SDK surface used by this plugin.
// Source: Hermes Agent v0.23.6, desktop-plugin-sdk.md and sdk/profile-request.ts.
// Hermes supplies the actual implementation; this is not an SDK shim at runtime.
declare module '@hermes/plugin-sdk' {
  import type { ComponentProps, ComponentType, ReactNode } from 'react'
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
    agents?(): Promise<import('./types').AgentRoster>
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
  // Public native UI kit: mirrored only for props used by this plugin.
  export type ButtonProps = ComponentProps<'button'> & {
    variant?: 'default' | 'outline' | 'secondary' | 'ghost' | 'text'
    size?: 'default' | 'xs' | 'sm' | 'lg' | 'icon'
    loading?: boolean
  }
  export const Button: ComponentType<ButtonProps>
  export const DropdownMenu: ComponentType<{ children?: ReactNode }>
  export const DropdownMenuTrigger: ComponentType<{ asChild?: boolean; children?: ReactNode }>
  export const DropdownMenuContent: ComponentType<
    ComponentProps<'div'> & { align?: 'start' | 'center' | 'end' }
  >
  export const DropdownMenuItem: ComponentType<
    Omit<ComponentProps<'div'>, 'onSelect'> & {
      onSelect?: (event: Event) => void
      textValue?: string
    }
  >
  export const DropdownMenuSeparator: ComponentType<{ className?: string }>
  export const Codicon: ComponentType<{ name: string; size?: string | number; className?: string }>
  export function profileColor(name: string): string | null
  export const Input: ComponentType<ComponentProps<'input'>>
  export type BadgeProps = ComponentProps<'span'> & {
    variant?: 'default' | 'muted' | 'success' | 'warn' | 'destructive' | 'outline' | 'solid'
    size?: 'default' | 'xs'
  }
  export const Badge: ComponentType<BadgeProps>
  export interface SelectProps {
    children?: ReactNode
    value?: string
    disabled?: boolean
    onValueChange?: (value: string) => void
  }
  export const Select: ComponentType<SelectProps>
  export const SelectTrigger: ComponentType<ComponentProps<'button'>>
  export const SelectValue: ComponentType<{ placeholder?: ReactNode }>
  export const SelectContent: ComponentType<{ children?: ReactNode }>
  export const SelectItem: ComponentType<{ children?: ReactNode; value: string }>
  export const Tabs: ComponentType<{
    children?: ReactNode
    value?: string
    onValueChange?: (value: string) => void
    className?: string
  }>
  export const TabsList: ComponentType<ComponentProps<'div'>>
  export const TabsTrigger: ComponentType<ComponentProps<'button'> & { value: string }>
  export const ScrollArea: ComponentType<ComponentProps<'div'>>
  export const Separator: ComponentType<{ className?: string }>
  export const Skeleton: ComponentType<ComponentProps<'div'>>
  export const EmptyState: ComponentType<{
    title: string
    description?: string
    className?: string
  }>
  export const ErrorState: ComponentType<{
    title: ReactNode
    description?: ReactNode
    children?: ReactNode
    className?: string
  }>
  export const icons: {
    RefreshCw: ComponentType<ComponentProps<'svg'>>
    Users: ComponentType<ComponentProps<'svg'>>
  }
  export function cn(...values: Array<string | false | null | undefined>): string
}
