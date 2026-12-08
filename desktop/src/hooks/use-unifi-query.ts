import { gatewayActivationEpoch, type PluginContext } from '@hermes/plugin-sdk'
import { useEffect, useState, type MutableRefObject } from 'react'
import { backendError } from '../api/errors'
import { readView, routeKey } from '../api/unifi'
import type { ProfileRoute, Selection, Snapshot, ViewParams } from '../types'

export const freshSelection = (scope: string): Selection => ({
  scope,
  view: 'overview',
  site: '',
  siteName: '',
  offset: 0,
  identifier: '',
  detailName: '',
})
export const viewKey = (selection: Selection, revision: number): string =>
  JSON.stringify([
    selection.scope,
    selection.view,
    selection.site,
    selection.offset,
    selection.identifier,
    revision,
  ])

export function useUniFiQuery(
  ctx: PluginContext,
  route: ProfileRoute | undefined,
  epoch: number,
  invalidation: MutableRefObject<number>,
) {
  const scope = route ? JSON.stringify([epoch, routeKey(route)]) : ''
  const [selection, setSelection] = useState(() => freshSelection(''))
  const [revision, setRevision] = useState(0)
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const active = selection.scope === scope ? selection : freshSelection(scope)
  const { view, site, offset, identifier } = active
  const key = viewKey(active, revision)
  const current =
    snapshot?.key === key && snapshot.epoch === gatewayActivationEpoch() && route ? snapshot : null
  const busy = !!route && !current

  function change(next: Partial<Selection>) {
    invalidation.current++
    setSnapshot(null)
    setSelection({ ...active, ...next, scope })
    setRevision((value) => value + 1)
  }
  function refresh() {
    change({})
  }

  useEffect(() => {
    if (!route || gatewayActivationEpoch() !== epoch) return
    const capturedRoute = { ...route }
    const id = ++invalidation.current
    const stillCurrent = () => invalidation.current === id && gatewayActivationEpoch() === epoch
    const params: ViewParams = { view, profile: capturedRoute.targetProfile, offset }
    if (site) params.site_id = site
    if (identifier) params.identifier = identifier
    // Coalesce rapid navigation; RPCs already in flight cannot be cancelled.
    const cancel = ctx.setTimeout(async () => {
      if (!stillCurrent()) return
      try {
        const result = await readView(capturedRoute, params, stillCurrent)
        if (result && stillCurrent())
          setSnapshot({ key, epoch, result, loadedAt: new Date().toISOString() })
      } catch (error) {
        if (stillCurrent())
          setSnapshot({ key, epoch, result: { success: false, error: backendError(error) } })
      }
    }, 120)
    return () => {
      if (invalidation.current === id) invalidation.current++
      cancel()
    }
  }, [ctx, epoch, identifier, invalidation, key, offset, route, site, view])

  const data = current?.result.success ? current.result.data : null
  const error = current && !current.result.success ? current.result.error : null
  return { active, current, busy, data, error, change, refresh }
}
