import type { AgentRoster, ProfileRoute, ViewResult } from '../src/types'
import { vi } from 'vitest'
export const host = {
  state: { gateway: { get: () => 'open' } },
  profileRoutes: vi.fn<() => Promise<ProfileRoute[]>>(),
  agents: vi.fn<() => Promise<AgentRoster>>(),
  requestProfile: vi.fn<(...args: unknown[]) => Promise<ViewResult>>(),
}
export function useValue<T>(atom: { get(): T }): T {
  return atom.get()
}
export const gatewayActivationEpoch = vi.fn(() => 1)
export const ROUTES_AREA = 'routes'
export const SIDEBAR_NAV_AREA = 'nav'

import {
  Children,
  cloneElement,
  useState,
  createContext,
  isValidElement,
  useContext,
  type ComponentProps,
  type ReactNode,
} from 'react'
import type { BadgeProps, ButtonProps, SelectProps } from '@hermes/plugin-sdk'

// Semantic doubles for React tests; Hermes supplies the real visual components.
export function Button({ loading, variant, size, children, disabled, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      data-slot="button"
      data-variant={variant}
      data-size={size}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {children}
    </button>
  )
}
export function Input(props: ComponentProps<'input'>) {
  return <input {...props} />
}
export function Badge({ variant, size, ...props }: BadgeProps) {
  return <span data-slot="badge" data-variant={variant} data-size={size} {...props} />
}
export function Skeleton(props: ComponentProps<'div'>) {
  return <div data-slot="skeleton" {...props} />
}
export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div data-slot="empty-state">
      <strong>{title}</strong>
      {description && <p>{description}</p>}
    </div>
  )
}
export function ErrorState({
  title,
  description,
  children,
}: {
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
}) {
  return (
    <div data-slot="error-state">
      <h2>{title}</h2>
      <p>{description}</p>
      {children}
    </div>
  )
}
export function ScrollArea(props: ComponentProps<'div'>) {
  return <div data-slot="scroll-area" {...props} />
}
export function Separator({ className }: { className?: string }) {
  return <hr className={className} />
}
export function SelectTrigger(_props: ComponentProps<'button'>) {
  return null
}
export function SelectValue(_props: { placeholder?: ReactNode }) {
  return null
}
export function SelectContent({ children }: { children?: ReactNode }) {
  return <>{children}</>
}
export function SelectItem({ value, children }: { value: string; children?: ReactNode }) {
  return <option value={value}>{children}</option>
}
export function Select({ children, value, disabled, onValueChange }: SelectProps) {
  const elements = Children.toArray(children)
  const trigger = elements.find(
    (node) => isValidElement<ComponentProps<'button'>>(node) && node.type === SelectTrigger,
  )
  const label = isValidElement<ComponentProps<'button'>>(trigger)
    ? trigger.props['aria-label']
    : undefined
  const content = elements.find((node) => isValidElement(node) && node.type === SelectContent)
  return (
    <select
      data-slot="select"
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onValueChange?.(event.target.value)}
    >
      {content}
    </select>
  )
}
const TabsContext = createContext<{ value?: string; onValueChange?: (value: string) => void }>({})
export function Tabs({
  children,
  value,
  onValueChange,
  className,
}: {
  children?: ReactNode
  value?: string
  onValueChange?: (value: string) => void
  className?: string
}) {
  return (
    <TabsContext.Provider value={{ value, onValueChange }}>
      <div className={className}>{children}</div>
    </TabsContext.Provider>
  )
}
export function TabsList(props: ComponentProps<'div'>) {
  return <div role="tablist" {...props} />
}
export function TabsTrigger({ value, ...props }: ComponentProps<'button'> & { value: string }) {
  const tabs = useContext(TabsContext)
  return (
    <button
      type="button"
      role="tab"
      aria-selected={tabs.value === value}
      onClick={() => tabs.onValueChange?.(value)}
      {...props}
    />
  )
}
function Icon(props: ComponentProps<'svg'>) {
  return <svg {...props} />
}
export const icons = { RefreshCw: Icon, Users: Icon }
export const cn = (...values: Array<string | false | null | undefined>) =>
  values.filter(Boolean).join(' ')

const MenuContext = createContext({ open: false, setOpen: (_open: boolean) => {} })
export function DropdownMenu({ children }: { children?: ReactNode }) {
  const [open, setOpen] = useState(false)
  return <MenuContext.Provider value={{ open, setOpen }}>{children}</MenuContext.Provider>
}
export function DropdownMenuTrigger({ children }: { children?: ReactNode; asChild?: boolean }) {
  const menu = useContext(MenuContext)
  return isValidElement<ComponentProps<'button'>>(children)
    ? cloneElement(children, {
        onClick: () => menu.setOpen(!menu.open),
        'aria-expanded': menu.open,
        'aria-haspopup': 'menu',
      })
    : null
}
export function DropdownMenuContent({
  align: _align,
  ...props
}: ComponentProps<'div'> & { align?: string }) {
  const menu = useContext(MenuContext)
  return menu.open ? <div role="menu" {...props} /> : null
}
export function DropdownMenuItem({
  onSelect,
  textValue: _textValue,
  children,
  ...props
}: Omit<ComponentProps<'div'>, 'onSelect'> & {
  onSelect?: (event: Event) => void
  textValue?: string
}) {
  const menu = useContext(MenuContext)
  return (
    <button
      type="button"
      role="menuitem"
      aria-label={props['aria-label']}
      onClick={() => {
        onSelect?.(new Event('select'))
        menu.setOpen(false)
      }}
    >
      {children}
    </button>
  )
}
export function DropdownMenuSeparator() {
  return <hr />
}
export function Codicon() {
  return <span aria-hidden="true" />
}
export function profileColor(name: string) {
  return name === 'default' ? null : 'var(--ui-accent)'
}
