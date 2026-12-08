import { Codicon } from '@hermes/plugin-sdk'
import { useEffect, useRef, useState } from 'react'
import type { Tab } from '../types'
import { Button } from './primitives'

const groups: Array<{ label: string; items: Array<{ id: Tab; label: string; icon: string }> }> = [
  { label: '', items: [{ id: 'overview', label: 'Overview', icon: 'dashboard' }] },
  {
    label: 'Inventory',
    items: [
      { id: 'devices', label: 'Devices', icon: 'server' },
      { id: 'clients', label: 'Clients', icon: 'organization' },
      { id: 'networks', label: 'Networks', icon: 'type-hierarchy' },
      { id: 'wifi', label: 'Wi-Fi', icon: 'radio-tower' },
    ],
  },
  { label: 'Health', items: [{ id: 'diagnostics', label: 'Diagnostics', icon: 'pulse' }] },
  {
    label: 'Site Manager',
    items: [
      { id: 'cloud-hosts', label: 'Consoles', icon: 'cloud' },
      { id: 'cloud-sites', label: 'Cloud sites', icon: 'globe' },
    ],
  },
  { label: 'Setup', items: [{ id: 'sites', label: 'Network sites', icon: 'location' }] },
]

export function useCompactLayout() {
  const container = useRef<HTMLDivElement>(null)
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    const element = container.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width
      if (width !== undefined && width > 0) setCompact(width < 760)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return { container, compact }
}

export function SectionSidebar({
  active,
  disabled,
  compact,
  collapsed,
  toggle,
  onNavigate,
}: {
  active: Tab
  disabled: boolean
  compact: boolean
  collapsed: boolean
  toggle: () => void
  onNavigate: (id: Tab) => void
}) {
  const iconsOnly = compact || collapsed
  return (
    <nav
      aria-label="UniFi sections"
      className="flex min-h-0 shrink-0 flex-col gap-2 overflow-y-auto"
      style={{
        width: iconsOnly ? 48 : 176,
        padding: iconsOnly ? 5 : 10,
        borderRight: '1px solid var(--ui-stroke-secondary)',
      }}
    >
      <div className="flex flex-col gap-3">
        {groups.map((group) => (
          <div key={group.label || 'overview'} className="flex flex-col gap-1">
            {!iconsOnly && group.label && (
              <span className="px-2 text-xs text-muted-foreground">{group.label}</span>
            )}
            {group.items.map((item) => (
              <Button
                key={item.id}
                variant={active === item.id ? 'secondary' : 'ghost'}
                aria-current={active === item.id ? 'page' : undefined}
                aria-label={item.label}
                title={item.label}
                disabled={disabled}
                onClick={() => onNavigate(item.id)}
                className={iconsOnly ? 'w-full justify-center' : 'w-full justify-start'}
                style={{
                  minHeight: 30,
                  padding: iconsOnly ? '5px 0' : '6px 9px',
                  fontWeight: active === item.id ? 600 : 450,
                }}
              >
                <Codicon
                  name={item.icon}
                  size="1rem"
                  className={active === item.id ? 'text-primary' : 'text-muted-foreground'}
                />
                {!iconsOnly && <span>{item.label}</span>}
              </Button>
            ))}
          </div>
        ))}
      </div>
      {!compact && (
        <div className="mt-auto">
          <Button
            variant="ghost"
            onClick={toggle}
            aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
            title={collapsed ? 'Expand navigation' : 'Collapse navigation'}
            className="w-full"
          >
            <Codicon name={collapsed ? 'chevron-right' : 'chevron-left'} />
            {!collapsed && 'Collapse'}
          </Button>
        </div>
      )}
    </nav>
  )
}
