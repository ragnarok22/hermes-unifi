# UniFi Network Insights

![UniFi Network Insights for Hermes Agent — Your network. One conversation away.](assets/marketplace-cover.webp)

Ask [Hermes Agent](https://github.com/NousResearch/hermes-agent) **“Why is the Wi-Fi slow in my office?”** It can check radio retries, port speeds and device load, then explain what the controller can tell you and what to try next.

Use **12 read-only tools** in chat or explore the same data in **Hermes Desktop and Webapp**. Connect directly to your UniFi Network application or through UniFi Site Manager. No separate MCP server is required.

[Install](#install) · [Setup](#setup) · [Dashboard](#dashboard) · [Gallery](#gallery) · [Tools](#tools) · [Security](SECURITY.md)

An independent community plugin by [Reinier Hernandez](https://github.com/ragnarok22) · [Limbatus](https://limbatus.com). Unaffiliated with Ubiquiti or Nous Research.

## What you can ask

| Ask Hermes | What it checks |
| --- | --- |
| “Which devices are offline?” | Adopted devices, reported state and missing observations |
| “Who's connected over Wi-Fi?” | Connected clients, connection type and connection time |
| “Is the office switch running at full speed?” | Reported link speeds against each active port's advertised capability |
| “Which VLANs and Wi-Fi networks do I have?” | Network names, VLAN IDs, broadcasts and security modes when available |

For a guided check, ask Hermes to load `hermes-unifi:network-troubleshooting`. Diagnostics use a controller snapshot. They cannot verify internet reachability, measure client signal strength or prove radio interference.

## Before you connect

- **Local** sends the Network API key to your configured HTTPS origin. **Cloud** sends a separate Site Manager key to `api.ui.com`. **Auto** can use both. The plugin makes GET requests only. A key may have broader permissions.
- **Data in chat** can include names, identifiers, network details and performance metrics. Hermes and your model provider may retain results. Explicit IP and MAC fields are hidden by default. Names can still contain addresses.
- **On the host**, Hermes resolves credentials for the active profile. The plugin reads settings and the optional trusted CA file. The dashboard remembers the selected agent route. It never receives API keys or saves inventory snapshots.
- The plugin runs no shell commands, sends no telemetry and performs no background network polling. [Security details](SECURITY.md)

## Install

Requires **Hermes Agent 0.23.6+** and a UniFi Network or Site Manager API key.

*Choose one UniFi plugin per profile. `hermes-unifi` and `unifi` both register `unifi_status` and `unifi_diagnose`.*

Already installed through Hermes Market? Enable the plugin in your profile and continue with [setup](#setup).

For a **Git install**, replace `RELEASE_SHA` with the full commit SHA from the [latest stable release](https://github.com/ragnarok22/hermes-unifi/releases/latest).

```bash
hermes plugins install ragnarok22/hermes-unifi --ref RELEASE_SHA
hermes plugins enable hermes-unifi
```

For a named profile, add `-p my-profile` after `hermes`. Review the dependency prompt and enable the `unifi` toolset for your channel.

Prefer guided setup? Send this to Hermes.

> Install the latest stable release of https://github.com/ragnarok22/hermes-unifi and guide me through setup. Never ask for API keys in chat.

## Setup

Choose **one** connection mode. Set its variables in the Hermes profile that will run the tools.

- Default profile: `~/.hermes/.env`
- Named profile: `~/.hermes/profiles/my-profile/.env`

Use your actual Hermes home if it differs. Keep the file private (permissions `0600`) and use literal values. Never paste keys into chat or commit them to Git.

### Cloud

1. Open [UniFi Site Manager → Settings → API Keys](https://unifi.ui.com/settings/api-keys).
2. Create a key with **Site Manager** and **UniFi Applications → Network** enabled. Remove Protect and limit access to your intended sites where possible.
3. Add the key to your profile.

```dotenv
UNIFI_CONNECTION_MODE=cloud
UNIFI_CLOUD_API_KEY=your-cloud-key
```

If there is exactly one eligible, unblocked console in the complete host listing, Hermes selects it automatically. For multiple consoles, ask Hermes to run `unifi_list_cloud_hosts` and set `UNIFI_CLOUD_HOST_ID` to the desired console's ID.

Requires Cloud Connector support (UniFi OS console firmware 5.0.3+), Internet access and the appropriate API permissions. Cloud TLS verification is always enabled.

### Local

1. Open your local UniFi console and enter **Network → Integrations**.
2. Create a local Network API key with the narrowest permissions available.
3. Set the HTTPS address and key.

```dotenv
UNIFI_HOST=https://192.168.1.1
UNIFI_API_KEY=your-local-key
```

Local is the default mode. Set `UNIFI_CONNECTION_MODE=local` explicitly if switching from cloud.

For self-signed certificates, use a verified certificate or trusted CA with `UNIFI_CA_BUNDLE`. The certificate must match the hostname or IP. Never disable TLS verification in production.

### Automatic fallback

Auto mode tries the cloud first and switches to local access for supported connectivity failures. Automated tests cover this mode. Live fallback testing is still pending.

```dotenv
UNIFI_CONNECTION_MODE=auto
UNIFI_CLOUD_API_KEY=your-cloud-key
UNIFI_CLOUD_HOST_ID=your-console-id
UNIFI_HOST=https://192.168.1.1
UNIFI_API_KEY=your-local-key
UNIFI_SITE_ID=your-network-site-uuid
```

Obtain the console ID with `unifi_list_cloud_hosts` and the Network site UUID with `unifi_list_sites`. Both connections must target the same site. Auto mode requires separate keys and trusted local TLS, and never falls back on authentication, permission or TLS validation errors.

### Optional settings

| Variable | Default | Description |
| --- | --- | --- |
| `UNIFI_SITE_ID` | Automatic | Network site UUID, required in auto mode |
| `UNIFI_API_MODE` | `console` | `console` or `standalone` for local connections |
| `UNIFI_VERIFY_SSL` | `true` | Local TLS verification |
| `UNIFI_CA_BUNDLE` | System trust | Trusted PEM CA bundle |
| `UNIFI_TIMEOUT` | `10` | HTTP timeout in seconds (1–20) |
| `UNIFI_INCLUDE_ADDRESSES` | `false` | Include device/client IP and MAC fields |

Profile `.env` settings take precedence over optional plugin settings. See [all environment variables](.env.example).

### Check the connection

Start a new session or restart the gateway after changing profile settings. Ask Hermes to run `unifi_list_sites`, then `unifi_status`. If it finds several sites, select the Network site UUID you want. A Site Manager site ID is different.

## Dashboard

Open **UniFi** in the sidebar, choose the configured **Agent** and select **Network sites** if needed. The overview loads automatically. Use **Refresh** for a new snapshot.

1. Enable the agent plugin in the profile on the backend. Use the same reviewed version for the UI and backend.
2. **Desktop** needs the UI on the machine running the app, even for a remote agent. For a manual install, open **Hermes Market → Install from Git**, enter `ragnarok22/hermes-unifi` and select **Desktop**. Some versions use **Capabilities → Plugins → Install**.
3. **Webapp** uses the same `desktop/plugin.js` bundle. Install the unified package on the machine serving `hermes webapp`. The gateway publishes the UI automatically. After an update, rescan or run **Reload desktop plugins**.
4. Enable the UI in the client plugin settings. It has a separate switch from the agent plugin.

The agent menu groups routes by machine. Opening a chat does not select an agent for this panel. If an agent is missing, check the gateway connection, profile and plugin enablement. The [Webapp](https://hermesagent.com/docs/user-guide/desktop) can only display routes exposed by its host. Changing agent or gateway discards stale results.

## Gallery

| [Network overview](assets/screenshots/overview.webp) | [Troubleshooting in chat](assets/screenshots/troubleshooting.webp) |
| --- | --- |
| ![Device status, clients and firmware updates](assets/screenshots/overview.webp) | ![Example Hermes CLI response about high Wi-Fi retries](assets/screenshots/troubleshooting.webp) |
| [**Connected clients**](assets/screenshots/clients.webp) | [**Device inventory**](assets/screenshots/devices.webp) |
| ![Clients by connection type and time](assets/screenshots/clients.webp) | ![Adopted devices and firmware versions](assets/screenshots/devices.webp) |
| [**Device statistics**](assets/screenshots/device-statistics.webp) | [**Diagnostics**](assets/screenshots/diagnostics.webp) |
| ![CPU, memory, uplink traffic and radio statistics](assets/screenshots/device-statistics.webp) | ![Diagnostic findings and unavailable checks](assets/screenshots/diagnostics.webp) |

The clients view uses a sample inventory. The CLI example illustrates a response to simulated radio statistics. The other images are redacted Desktop captures.

## Tools

| Tool | Purpose |
| --- | --- |
| `unifi_status` | Network overview |
| `unifi_list_sites` | Network sites and UUIDs |
| `unifi_list_devices` | Adopted devices |
| `unifi_get_device` | Device details |
| `unifi_device_stats` | Device statistics |
| `unifi_list_clients` | Connected clients |
| `unifi_get_client` | Client details |
| `unifi_list_networks` | Networks and VLANs |
| `unifi_list_wifi` | Wi-Fi broadcasts |
| `unifi_diagnose` | Device health checks |
| `unifi_list_cloud_hosts` | Cloud console IDs |
| `unifi_list_cloud_sites` | Site Manager sites |

## Updates

For catalog installs, `hermes plugins update hermes-unifi` follows the reviewed catalog pin. The plugin never downloads replacement code itself.

For a manual install pinned to Git, use the new release's full SHA.

```bash
hermes plugins install ragnarok22/hermes-unifi --force --ref RELEASE_SHA
```

For unpinned, tracked Git installs, Hermes supports the [stable update feed](https://github.com/ragnarok22/hermes-unifi/releases/latest/download/latest.yml).

```bash
hermes plugins check-updates
hermes plugins update hermes-unifi
```

An unpinned initial install uses the default branch, not necessarily a stable release. Review any new or changed feed URL before approving it with `hermes plugins trust-update-url hermes-unifi`. Pinned installations require an explicit new SHA to update.

## Tested configurations

Tested on UniFi Express 7 (UX7), UniFi Network 10.6.109 and Hermes Agent 0.23.6, including Telegram and remote Hermes Desktop cloud reads.

| Mode | Live validation |
| --- | --- |
| Cloud (v0.2.0) | All 12 tools passed with verified TLS, automatic console discovery and client pagination (13 successful calls). |
| Local (v0.1.0) | All 10 tools passed using a temporary TLS exception. Trusted local TLS was not validated. |
| Auto (v0.2.0) | Automated tests passed. Live fallback acceptance is pending. |

The cloud acceptance run on December 8, 2026 approved the tested read-only path. No keys were found in the 13 tool results and 60 session log lines reviewed. This is not an independent security audit.

The maintainer also confirmed the v0.4.0 Webapp with a remote profile on December 9, 2026. See the [changelog](CHANGELOG.md) for version-specific results and [development guide](CONTRIBUTING.md) for the automated checks.

[Releases](https://github.com/ragnarok22/hermes-unifi/releases) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [MIT License](LICENSE)

[UniFi API guide](https://help.ui.com/hc/en-us/articles/30076656117655-Getting-Started-with-the-Official-UniFi-API) · [Network API](https://developer.ui.com/network/v10.6.106) · [Cloud Connector](https://developer.ui.com/network/v10.6.106/connectorget) · [Site Manager](https://developer.ui.com/site-manager/v1.0.0/gettingstarted)
