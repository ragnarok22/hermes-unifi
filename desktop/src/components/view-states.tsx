import { EmptyState, ErrorState, Skeleton } from '@hermes/plugin-sdk'
import { Button } from './primitives'
import { GRID } from './theme'

export function ViewLoading({ title, agent }: { title: string; agent: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <output className="block text-xs text-muted-foreground">{`Loading ${title.toLowerCase()} from ${agent}…`}</output>
      <div style={GRID} aria-hidden="true">
        {['first', 'second', 'third', 'fourth'].map((id) => (
          <div
            key={id}
            className="flex min-w-0 flex-col gap-3 rounded-lg border border-(--ui-stroke-secondary) p-3"
          >
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-6 w-full" />
          </div>
        ))}
      </div>
      <Skeleton aria-hidden="true" className="h-24 w-full" />
    </div>
  )
}
export function ViewError({
  title,
  description,
  retry,
}: {
  title: string
  description: string
  retry: () => void
}) {
  return (
    <div role="alert" className="py-6">
      <ErrorState title={title} description={description}>
        <div className="flex justify-center">
          <Button onClick={retry}>Try again</Button>
        </div>
      </ErrorState>
    </div>
  )
}
export function NoAgent({ loading, unavailable }: { loading: boolean; unavailable: boolean }) {
  if (loading) return <ViewLoading title="Available agents" agent="Hermes" />
  return (
    <EmptyState
      title={unavailable ? 'Agent unavailable' : 'Select an agent'}
      description={
        unavailable
          ? 'The previously selected agent is not available. Select an available agent or reload the list.'
          : 'Select an agent to load your network automatically.'
      }
    />
  )
}
