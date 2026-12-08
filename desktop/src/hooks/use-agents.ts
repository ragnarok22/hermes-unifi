import { gatewayActivationEpoch, host, type PluginContext } from '@hermes/plugin-sdk'
import { useCallback, useEffect, useRef, useState } from 'react'
import { findRoute, listRoutes } from '../api/unifi'
import type { Roster } from '../types'

const STORAGE_KEY = 'selectedAgentRoute.v1'
function readPreference(ctx: PluginContext): string {
  try {
    const value = ctx.storage.get(STORAGE_KEY, null)
    return typeof value === 'string' ? value : ''
  } catch {
    return ''
  }
}
function savePreference(ctx: PluginContext, key: string) {
  try {
    if (key) ctx.storage.set(STORAGE_KEY, key)
    else ctx.storage.remove(STORAGE_KEY)
  } catch {
    /* Session selection still works when persistence is unavailable. */
  }
}

export function useAgents(ctx: PluginContext) {
  const [epoch, setEpoch] = useState(() => gatewayActivationEpoch())
  const [roster, setRoster] = useState<Roster>({
    epoch: -1,
    routes: [],
    loading: false,
    failed: false,
  })
  const [selectedKey, setSelectedKey] = useState(() => readPreference(ctx))
  const [reset, setReset] = useState(0)
  const invalidation = useRef(0)
  const request = useRef<AbortController | null>(null)
  const route = roster.epoch === epoch ? findRoute(roster.routes, selectedKey) : undefined

  useEffect(() => {
    // Observe local SDK state only. Never poll UniFi.
    const stop = ctx.setInterval(() => setEpoch(gatewayActivationEpoch()), 250)
    return () => stop()
  }, [ctx])

  const invalidate = useCallback(() => {
    invalidation.current++
    setReset((value) => value + 1)
  }, [])
  const reload = useCallback(async () => {
    const capturedEpoch = gatewayActivationEpoch()
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const stillCurrent = () =>
      !controller.signal.aborted && gatewayActivationEpoch() === capturedEpoch
    invalidate()
    setRoster({ epoch: capturedEpoch, routes: [], loading: true, failed: false })
    try {
      const routes = await listRoutes()
      if (!stillCurrent()) return
      // Metadata is presentation-only. It must never supply or replace RPC routes.
      setRoster({ epoch: capturedEpoch, routes, loading: false, failed: false })
      if (typeof host.agents === 'function') {
        try {
          const metadata = await host.agents()
          if (stillCurrent()) setRoster((current) => ({ ...current, metadata }))
        } catch {
          /* Route selection still works when metadata is unavailable. */
        }
      }
    } catch {
      if (stillCurrent())
        setRoster({ epoch: capturedEpoch, routes: [], loading: false, failed: true })
    }
  }, [invalidate])
  useEffect(() => {
    void reload()
    return () => request.current?.abort()
  }, [ctx, epoch, reload])

  function choose(key: string) {
    if (key && !findRoute(roster.routes, key)) return false
    invalidate()
    setSelectedKey(key)
    savePreference(ctx, key)
    return true
  }
  return {
    epoch,
    route,
    reset,
    invalidation,
    selectedKey,
    roster,
    routes: roster.epoch === epoch ? roster.routes : [],
    reload,
    choose,
  }
}
