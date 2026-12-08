import { Badge as HermesBadge, Button as HermesButton } from '@hermes/plugin-sdk'
import type { ComponentProps, ReactNode } from 'react'

/** Compact native actions; callers can opt into primary and loading variants. */
export function Button(props: ComponentProps<typeof HermesButton>) {
  return <HermesButton type="button" size="sm" variant="outline" {...props} />
}
export function Badge({
  highlighted,
  variant,
  ...props
}: ComponentProps<typeof HermesBadge> & { highlighted?: boolean }) {
  return <HermesBadge variant={variant ?? (highlighted ? 'success' : 'muted')} {...props} />
}
export function Heading({ title, caption }: { title: string; caption?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h2 className="text-base font-semibold">{title}</h2>
      {caption && <p className="text-xs text-muted-foreground">{caption}</p>}
    </div>
  )
}
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-lg border border-(--ui-stroke-secondary) p-3">
      <Heading title={title} />
      {children}
    </section>
  )
}
export function TechnicalData({ data }: { data: unknown }) {
  return (
    <details className="rounded-lg border border-(--ui-stroke-secondary) p-3">
      <summary className="cursor-pointer text-xs text-muted-foreground">
        Technical data (JSON)
      </summary>
      <pre
        className="mt-2 whitespace-pre-wrap break-words text-xs"
        style={{ overflowWrap: 'anywhere' }}
      >
        {JSON.stringify(data, null, 2)}
      </pre>
    </details>
  )
}
