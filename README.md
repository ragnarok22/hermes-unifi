# Hermes UniFi

Read-only [UniFi Network](https://ui.com/) integration for [Hermes Agent](https://github.com/NousResearch/hermes-agent). Monitor your network using the official local Network API, Cloud Connector and Site Manager, without an extra server, MCP service or database.

> **v0.1.0:** Local read-only monitoring. All ten tools were functionally verified on a UniFi Express 7 (UX7), UniFi Network 10.6.109 and Hermes Agent 0.23.6, including a Telegram session. The live test used a temporary TLS verification exception; it does not establish production TLS readiness.

## Features

- Monitor gateways, switches, access points and connected clients.
- Inspect networks, VLANs, Wi-Fi broadcasts and device statistics.
- Diagnose device health with a built-in troubleshooting skill.
- Keep credentials isolated per Hermes profile.

## Quick start

### 1. Get your UniFi credentials

**`UNIFI_HOST`** — The local HTTPS address of your UniFi console, reachable from Hermes (e.g. `https://unifi.example.com` or `https://192.168.1.1`). Do not include an API path.

**`UNIFI_API_KEY`** — Generate a key on your console:

1. Sign in to your local UniFi console and open **Network**.
2. Open **Integrations** (under **Settings** or **Control Plane**, depending on your version).
3. Select **Create API Key**, name it `hermes-unifi` and copy the key securely. It is shown only once.

For local mode use the Network Integration API key, not a Site Manager key. For cloud mode generate a separate key in [Site Manager → Settings → API Keys](https://unifi.ui.com/settings/api-keys), enable **Site Manager** and **UniFi Applications → Network**, and restrict sites when possible. Protect is not required. See the [official UniFi API guide](https://help.ui.com/hc/en-us/articles/30076656117655-Getting-Started-with-the-Official-UniFi-API).

### 2. Install and configure

Requires Hermes Agent 0.23.6 or later.

Open [the latest stable release](https://github.com/ragnarok22/hermes-unifi/releases/latest) and copy its pinned installation command. Replace `my-profile` with your Hermes profile name and `RELEASE_SHA` with the release's full commit SHA (for v0.1.0, `b83e9d567bcfc17169168819ed43e5279743caac`):

```sh
hermes -p my-profile plugins install ragnarok22/hermes-unifi --ref RELEASE_SHA
hermes -p my-profile plugins config hermes-unifi
hermes -p my-profile plugins enable hermes-unifi
```

Configure the active profile's .env as described below. Accept the dependency installation if you trust the plugin. Enable the `unifi` toolset on your intended platform and restart the Hermes gateway or session if needed.

For the default profile, omit `-p my-profile`.

### 3. Ask Hermes

- "Which devices are offline on my UniFi network?"
- "List my connected clients and VLANs."
- "Check my access points for health issues."

To follow the bundled troubleshooting workflow, ask Hermes to load `hermes-unifi:network-troubleshooting` with `skill_view`.

## Updates

**Pinned installations (recommended):** Hermes keeps a plugin installed with `--ref` on that exact commit. To upgrade or roll back, select a published release and reinstall with its full SHA:

```sh
hermes -p my-profile plugins install ragnarok22/hermes-unifi --force --ref RELEASE_SHA
```

**Tracked installations (opt-in):** Starting with plugin v0.1.1, Hermes 0.23.6 can use the HTTPS [stable update feed](https://github.com/ragnarok22/hermes-unifi/releases/latest/download/latest.yml). An unpinned Git install initially clones the default branch, which may contain unreleased code. Subsequent feed-based updates select the published commit; this does not guarantee a stable initial install.

```sh
hermes -p my-profile plugins check-updates
hermes -p my-profile plugins update hermes-unifi
```

If Hermes reports a new or changed feed URL, review it before running `hermes -p my-profile plugins trust-update-url hermes-unifi`. Pinned installations remain pinned and do not follow the feed. Restart the relevant session or gateway after updating.

## Configuration

Set the variables for your chosen mode as literal values in the active profile's own Hermes-managed `.env` (see [example](.env.example)):

```dotenv
UNIFI_CONNECTION_MODE=local
UNIFI_HOST=https://unifi.example.com
UNIFI_API_KEY=your-local-api-key

# Cloud mode (replace local with cloud):
# UNIFI_CLOUD_API_KEY=your-site-manager-api-key
# UNIFI_CLOUD_HOST_ID=your-console-host-id  # optional in cloud mode
```

| Variable | Default | Description |
| --- | --- | --- |
| `UNIFI_CONNECTION_MODE` | `local` | `local`, `cloud`, or `auto` |
| `UNIFI_CLOUD_API_KEY` | Cloud/auto | Site Manager key, separate from the local key |
| `UNIFI_CLOUD_HOST_ID` | Optional in cloud; required in auto | Console host ID from `unifi_list_cloud_hosts` (not a Network site UUID) |
| `UNIFI_HOST` | Local/auto | Local HTTPS origin |
| `UNIFI_API_KEY` | Local/auto | Local Network Integration API key |
| `UNIFI_SITE_ID` | Auto | Site UUID, discovered with `unifi_list_sites` |
| `UNIFI_API_MODE` | `console` | `console` or `standalone`, if supported by your Network installation |
| `UNIFI_VERIFY_SSL` | `true` | Verify TLS certificates |
| `UNIFI_CA_BUNDLE` | Default trust | Trusted PEM CA bundle for private PKI |
| `UNIFI_TIMEOUT` | `10` | HTTP timeout in seconds (1–20) |
| `UNIFI_INCLUDE_ADDRESSES` | `false` | Include explicit IP and MAC fields |

For optional settings, values in the active profile's `.env` take precedence over settings saved with `hermes plugins config hermes-unifi`.

Keep TLS verification enabled and use a hostname or IP matching the certificate. Configure credentials separately for each profile; shared overrides and process-environment fallbacks are not supported. Never commit credentials or share them in agent messages. The API key may have broader permissions than the plugin's read-only tools.

### Connection modes

- **local**: unchanged from v0.1.1; direct local Network API.
- **cloud**: set `UNIFI_CLOUD_API_KEY`. If exactly one unblocked console is returned by a complete Site Manager host listing, it is selected automatically for that call. Otherwise use `unifi_list_cloud_hosts` and explicitly set `UNIFI_CLOUD_HOST_ID`. An explicit ID always takes precedence. All ten Network tools use Cloud Connector; UniFi OS firmware 5.0.3+ and appropriate console access are required.
- **auto**: configure both separate keys, the matching local console and cloud host ID, and the same explicit Network site UUID in `UNIFI_SITE_ID`. Local TLS must be trusted. Cloud is tried first; only confirmed connectivity errors, cloud read timeout, or HTTP 502/503/504 permit fallback. Both endpoints are checked for the configured UUID; authentication, permissions, generic connection/TLS errors, and invalid data never trigger fallback. Site Manager discovery never falls back. Auto mode requires an explicit cloud host ID so fallback can work without Internet access.

Cloud TLS verification cannot be disabled. Never reuse the same key for local and cloud access; matching configured keys are rejected. The Site Manager and Network site identifiers are not interchangeable. Cloud discovery works before a host ID is configured; the cloud account must have appropriate access. Discovery is bounded to 200 records; incomplete results are marked.

### TLS and self-signed certificates

If the console uses a self-signed certificate, configure a trusted CA or independently verified certificate with `UNIFI_CA_BUNDLE`. The certificate must also match the hostname or IP in `UNIFI_HOST` (an IP requires an IP SAN). Trusting a certificate alone does not fix a name mismatch.

`UNIFI_VERIFY_SSL=false` disables server identity verification and can expose the API key to interception. Use only for explicitly authorized, temporary testing, never for production. Restore verification after testing.

## Available tools

| Tool | Description |
| --- | --- |
| `unifi_list_cloud_hosts` | Site Manager consoles and host IDs |
| `unifi_list_cloud_sites` | Site Manager sites and host IDs |
| `unifi_status` | Network overview |
| `unifi_list_sites` | Sites and UUIDs |
| `unifi_list_devices` | Adopted devices |
| `unifi_get_device` | Device details |
| `unifi_device_stats` | Latest device statistics |
| `unifi_list_clients` | Connected clients |
| `unifi_get_client` | Client details |
| `unifi_list_networks` | Networks and VLANs |
| `unifi_list_wifi` | Wi-Fi broadcasts (no passwords) |
| `unifi_diagnose` | Bounded device health checks |

List tools support pagination; detail tools use API UUIDs, not MAC addresses. Diagnostics use snapshot-based heuristics, not active probes or historical monitoring. If multiple sites are available, select a site UUID or configure `UNIFI_SITE_ID`.

## Development

Requires Python 3.11+ and [uv](https://docs.astral.sh/uv/).

```sh
uv sync --locked
uv run ruff check .
uv run ruff format --check .
uv run ty check
uv run pytest --cov --cov-fail-under=90
hermes plugins doctor . --ci
hermes plugins validate . --install-deps
```

CI runs unit tests on Python 3.11 and 3.14, the Hermes profile contract, plugin validation and a locked dependency vulnerability audit. Version tags trigger verification before GitHub Release publication. Each new stable release includes exact-SHA installation commands and a `latest.yml` asset, uploaded before publication.

Before production use, verify the tools against your own console with a dedicated key and trusted TLS certificate. The installed Network API specification is authoritative; other versions and standalone deployments have not been live-tested.

## Roadmap

- Expand Site Manager telemetry and multi-console monitoring.
- Optional Hermes Desktop integration.
- Explicitly authorized administrative actions with audit controls.
- Configuration previews, rollback and verified compatibility.

## Resources

- [UniFi Network API](https://developer.ui.com/network/v10.6.106) · [Cloud Connector](https://developer.ui.com/network/v10.6.106/connectorget) · [Site Manager](https://developer.ui.com/site-manager/v1.0.0/gettingstarted)
- [Hermes plugin developer guide](https://hermesagent.com/docs/developer-guide/plugins#step-2-write-the-manifest)
- [Security policy](SECURITY.md) · [Changelog](CHANGELOG.md) · [MIT License](LICENSE)

Cloud and auto modes are new in v0.2.0 and require live-console acceptance before production use.
