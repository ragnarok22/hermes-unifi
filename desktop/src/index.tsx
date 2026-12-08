import { ROUTES_AREA, SIDEBAR_NAV_AREA, type PluginContext } from '@hermes/plugin-sdk'
import { App } from './app'

const path = '/hermes-unifi'
export default {
  id: 'hermes-unifi',
  name: 'UniFi',
  defaultEnabled: false,
  register(ctx: PluginContext) {
    ctx.registerMany([
      { id: 'page', area: ROUTES_AREA, data: { path }, render: () => <App ctx={ctx} /> },
      { id: 'nav', area: SIDEBAR_NAV_AREA, data: { path, label: 'UniFi', codicon: 'server' } },
    ])
  },
}
