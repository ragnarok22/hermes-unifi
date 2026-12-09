# Hermes UniFi

![Hermes Agent + UniFi](assets/hermes-unifi-banner.svg)

Monitor and troubleshoot your UniFi network with [Hermes Agent](https://github.com/NousResearch/hermes-agent), locally or through the cloud. No extra server or MCP service required.

- Check devices, connected clients, Wi-Fi, VLANs and network health.
- Diagnose issues with the built-in troubleshooting skill.
- Monitor your network directly in [Hermes Desktop and Webapp](#hermes-desktop-and-webapp-v030), or ask your agent in Telegram, TUI and other channels.
- Read-only: the plugin does not change your network.

**Requires Hermes Agent 0.23.6+.** Cloud access is available from v0.2.0 and has passed live testing. Automatic local fallback is covered by automated tests but has not been validated on live infrastructure. Install from the [latest stable release](https://github.com/ragnarok22/hermes-unifi/releases/latest).

![Hermes UniFi v0.3.0 overview in Hermes Desktop](assets/screenshots/overview.webp)

## Install

### Ask your agent

Copy and paste this into Hermes:

```text
Install the latest stable release of https://github.com/ragnarok22/hermes-unifi and guide me through setup. Never ask for API keys in chat.
```

### Or install manually

Copy the install command from the [latest release](https://github.com/ragnarok22/hermes-unifi/releases/latest). Replace `RELEASE_SHA` with its full commit SHA:

```bash
hermes plugins install ragnarok22/hermes-unifi --ref RELEASE_SHA
hermes plugins enable hermes-unifi
```

For a named profile, add `-p my-profile` after `hermes`. Accept dependency preparation through Hermes PM if you trust the plugin. Enable the `unifi` toolset for your chosen channel, then start a new session or restart the gateway if needed.

## Setup

Put the following variables in your Hermes profile's own `.env`:

- Default profile: `~/.hermes/.env`
- Named profile: `~/.hermes/profiles/my-profile/.env`

Use your actual Hermes home if it differs. Keep this file private (permissions `0600`). Never paste keys into chat or commit them to Git.

### Cloud (v0.2.0+)

1. Open [UniFi Site Manager → Settings → API Keys](https://unifi.ui.com/settings/api-keys).
2. Create a key with **Site Manager** and **UniFi Applications → Network** enabled. Remove Protect and limit access to your intended sites where possible.
3. Add the key to your profile:

```dotenv
UNIFI_CONNECTION_MODE=cloud
UNIFI_CLOUD_API_KEY=your-cloud-key
```

If there is exactly one eligible, unblocked console in the complete host listing, Hermes selects it automatically. For multiple consoles, ask Hermes to run `unifi_list_cloud_hosts` and set `UNIFI_CLOUD_HOST_ID` to the desired console's ID.

Requires Cloud Connector support (UniFi OS console firmware 5.0.3+), Internet access and the appropriate API permissions. Cloud TLS verification is always enabled.

### Local (all versions)

1. Open your local UniFi console and enter **Network → Integrations**.
2. Create a local Network API key.
3. Configure the HTTPS address and key:

```dotenv
UNIFI_HOST=https://192.168.1.1
UNIFI_API_KEY=your-local-key
```

Local is the default mode. In v0.2.0+, set `UNIFI_CONNECTION_MODE=local` explicitly if switching from cloud.

For self-signed certificates, use a verified certificate or trusted CA with `UNIFI_CA_BUNDLE`. The certificate must match the hostname or IP. Never disable TLS verification in production.

### Automatic fallback (v0.2.0+)

Use cloud first and local access for supported cloud connectivity failures. This mode has automated test coverage but has not yet passed live acceptance:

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
| `UNIFI_SITE_ID` | Automatic | Network site UUID; required in auto mode |
| `UNIFI_API_MODE` | `console` | Local API type: `console` or `standalone` |
| `UNIFI_VERIFY_SSL` | `true` | Local TLS verification |
| `UNIFI_CA_BUNDLE` | System trust | Trusted PEM CA bundle |
| `UNIFI_TIMEOUT` | `10` | HTTP timeout in seconds (1–20) |
| `UNIFI_INCLUDE_ADDRESSES` | `false` | Include device/client IP and MAC fields |

Profile `.env` settings take precedence over optional plugin settings. See [all environment variables](.env.example).

<a id="hermes-desktop-v030"></a>

## Hermes Desktop and Webapp (v0.3.0+)

**Introduced in [v0.3.0](https://github.com/ragnarok22/hermes-unifi/releases/tag/v0.3.0), with Webapp compatibility verified in v0.4.0:** a native, read-only UniFi page using the shared Hermes Desktop SDK, with:

- Network overview, device status and firmware update indicators.
- Searchable device and client inventories, VLANs and Wi-Fi networks.
- Device statistics, port details and on-demand diagnostics.
- Site Manager consoles and cloud sites.
- Agent selection grouped by machine, including remote Hermes backends.
- Automatic loading on navigation, with manual refresh when needed.

The same `desktop/plugin.js` bundle is used by native Desktop and the official browser workspace (`hermes webapp`). Both use the existing read-only tools and profile configuration as Telegram and CLI. No separate frontend, web server or legacy `hermes dashboard` page is needed. See [Hermes Desktop & Webapp](https://hermesagent.com/docs/user-guide/desktop) and the [plugin SDK](https://hermesagent.com/docs/developer-guide/desktop-plugin-sdk).

### Install and enable the page

1. Install and enable the agent plugin on the intended backend/profile using a reviewed release commit, as described above.
2. **Native Desktop:** open **Hermes Market → Install from Git** (or **Capabilities → Plugins → Install**, depending on the shell), enter `ragnarok22/hermes-unifi`, and choose **Desktop**. For a remote backend, the UI bundle must also be installed on the machine running native Desktop. The remote backend cannot copy it onto that machine.
3. **Webapp:** open the official Webapp served by the Hermes gateway. Install the unified agent package on the machine serving the Webapp, in the intended profile, if it is not already installed there. The host automatically publishes its `desktop/plugin.js` into the app-level desktop plugins folder. Rescan or run **Reload desktop plugins** from the command palette after an update. The UI is not copied from your Mac to a remote Webapp.
4. Enable the UniFi UI in the client's plugin settings if it is not enabled yet. The agent plugin and the UI have separate enable switches. This plugin is not the catalog entry named `unifi`, which belongs to a different repository. Use the same reviewed release on the client and backend.
5. Open **UniFi** from the sidebar. Choose the agent where UniFi is configured from the **Agent** menu, and the Overview loads automatically. Sidebar navigation, site selection, details and pagination load automatically; use **Refresh** for a new snapshot. The page remembers only your explicitly selected agent route and revalidates it when reopening. Opening a chat is not enough to select an agent for the panel.
   The Webapp can only offer routes exposed by its host SDK; an installed agent that is not reachable through those routes cannot be selected. If a route or RPC is unavailable, verify the gateway version and profile, enable the agent plugin on that backend, and restart its gateway when needed. Do not substitute a different profile or send credentials to the browser.
   Select a Network site from the Network sites view if your profile has several.

The page loads on opening and navigation (no background UniFi polling), never sends keys to the frontend,
and discards results when the selected agent or gateway changes. Requests use Hermes' registry-routed native plugin RPC, not the active gateway's REST scope. No network settings can be
edited from this page. The maintainer confirmed live remote-cloud reads and visually accepted the final Desktop layout on December 8, 2026. Automated tests cover profile isolation, and CI includes a Webapp gateway contract that checks discovery and delivery of the same committed bundle. On December 9, 2026, the maintainer confirmed the v0.4.0 Webapp works with the Hephaestus profile after a pinned upgrade. All 140 Python tests passed, all 12 tools registered, and the existing environment configuration was preserved. Complete live cross-profile and clean-install acceptance remain undocumented.

### Desktop screenshots

**Device inventory** — search and filter adopted devices.

![UniFi device inventory with IP and MAC addresses redacted](assets/screenshots/devices.webp)

**Device statistics** — CPU, memory, uptime, uplink traffic and radio metrics.

![UniFi device statistics with IP and MAC addresses redacted](assets/screenshots/device-statistics.webp)

**Diagnostics** — findings and missing checks from a controller snapshot.

![UniFi diagnostics with device IDs redacted](assets/screenshots/diagnostics.webp)

## Try it

Ask Hermes:

- Which devices are offline?
- Who is connected to my network?
- Show my Wi-Fi networks and VLANs.
- Diagnose my access points.

For guided diagnosis, ask Hermes to load the `hermes-unifi:network-troubleshooting` skill.

<details>
<summary>Available tools</summary>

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
| `unifi_list_cloud_hosts` | Cloud console IDs (v0.2.0+) |
| `unifi_list_cloud_sites` | Site Manager sites (v0.2.0+) |

Diagnostics use available snapshots, not active probes or historical monitoring. Network and Site Manager site IDs are different.

</details>

## Updates

For pinned installations, copy the desired release's full SHA:

```bash
hermes plugins install ragnarok22/hermes-unifi --force --ref RELEASE_SHA
```

For unpinned, tracked Git installs, Hermes supports the [stable update feed](https://github.com/ragnarok22/hermes-unifi/releases/latest/download/latest.yml) starting with v0.1.1:

```bash
hermes plugins check-updates
hermes plugins update hermes-unifi
```

An unpinned initial install uses the default branch, not necessarily a stable release. Review any new or changed feed URL before approving it with `hermes plugins trust-update-url hermes-unifi`. Pinned installations require an explicit new SHA to update.

## Compatibility and security

Tested on UniFi Express 7 (UX7), UniFi Network 10.6.109 and Hermes Agent 0.23.6, including Telegram and remote Hermes Desktop cloud reads.

| Mode | Live validation |
| --- | --- |
| Cloud (v0.2.0) | All 12 tools passed with verified TLS, automatic console discovery and client pagination (13 successful calls). |
| Local (v0.1.0) | All 10 tools passed using a temporary TLS exception; trusted local TLS was not validated. |
| Auto (v0.2.0) | Automated tests passed; live fallback acceptance is pending. |

The cloud acceptance run on December 8, 2026 approved the tested read-only path. No keys were found in the 13 tool results and 60 session log lines reviewed. This is not an independent security audit.

Credentials are resolved per profile. Use separate local and cloud keys; API keys may grant more permissions than the read-only plugin uses. See [SECURITY.md](SECURITY.md) for details.

<details>
<summary>Development</summary>

Requires Python 3.11+ and [uv](https://docs.astral.sh/uv/).

```bash
uv sync --locked
uv run ruff check .
uv run ruff format --check .
uv run ty check
uv run pytest --cov --cov-fail-under=90
hermes plugins doctor . --ci
hermes plugins validate . --install-deps
```

Shared Desktop/Webapp UI development (Node.js 22.12+):

```bash
cd desktop
npm ci
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
```

Edit the TypeScript/TSX files in `desktop/src/` (kebab-case filenames). Use Hermes' native UI kit and host-provided Tailwind utilities; do not install a second shadcn or Tailwind runtime. Commit the generated `desktop/plugin.js`; Hermes loads only that ESM file and needs no Node.js dependencies at install time. CI verifies the bundle is reproducible and that the pinned Hermes Webapp gateway serves it intact from a named-profile installation. Keep development-only `node_modules` out of installed plugin folders: Hermes publishes the `desktop/` half as a bounded, symlink-free tree.

CI checks Python 3.11 and 3.14, dependency vulnerabilities and the Hermes profile contract. Stable version tags trigger release verification and publication.

Next: expanded Site Manager metrics and explicitly authorized administrative actions.

</details>

[Releases](https://github.com/ragnarok22/hermes-unifi/releases) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [MIT License](LICENSE)

[UniFi API guide](https://help.ui.com/hc/en-us/articles/30076656117655-Getting-Started-with-the-Official-UniFi-API) · [Network API](https://developer.ui.com/network/v10.6.106) · [Cloud Connector](https://developer.ui.com/network/v10.6.106/connectorget) · [Site Manager](https://developer.ui.com/site-manager/v1.0.0/gettingstarted)
