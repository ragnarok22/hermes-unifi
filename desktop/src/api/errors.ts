import type { ViewError } from '../types'

export function backendError(error: unknown): ViewError {
  // Never render raw exception text: transport errors can carry internal details.
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String(error.message)
        : ''
  if (/\b401\b|\b403\b|permission.denied|unauthori[sz]ed|forbidden/i.test(message)) {
    return {
      code: 'gateway_auth',
      message: 'Hermes denied access to this agent. Check its connection and session permissions.',
    }
  }
  if (/32601|unknown method|method not found|plugin-rpc-v1/i.test(message)) {
    return {
      code: 'rpc_unavailable',
      message:
        'The selected agent does not expose UniFi Desktop RPC. Install or update the agent plugin, enable it and restart its gateway.',
    }
  }
  if (/timed? ?out|deadline/i.test(message)) {
    return {
      code: 'gateway_timeout',
      message: 'The selected agent did not respond in time. Check its connection and try again.',
    }
  }
  return {
    code: 'gateway_unavailable',
    message: 'Could not reach the selected agent. Check its connection and plugin enablement.',
  }
}

export function errorMessage(error: ViewError): string {
  switch (error?.code) {
    case 'configuration':
      return 'UniFi is not configured correctly for this agent. Check its own .env on the Hermes server (cloud or local mode, API key and optional site settings).'
    case 'profile_scope':
      return 'Hermes routed this request to a different profile or could not verify its scope. No data was loaded. Refresh the agent list and select the agent again.'
    case 'unauthorized':
      return 'UniFi rejected this agent’s API key. Check the key on the Hermes server.'
    case 'forbidden':
      return 'The UniFi API key does not have permission for this operation.'
    case 'connection':
      return 'The UniFi connection or TLS validation failed. Check the configured endpoint and certificate trust.'
    case 'site_required':
      return 'Multiple Network sites are available. Load Sites and select one.'
    default:
      return error?.message || 'Unable to load this view.'
  }
}
