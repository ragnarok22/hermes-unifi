# Hermes UniFi

Read-only [UniFi Network](https://ui.com/) integration for [Hermes Agent](https://github.com/NousResearch/hermes-agent). Monitor your local network using the official Integration API, without an extra server, MCP service or database.

> **Development preview (v0.1.0):** Runtime contract tested against Hermes v0.23.6. Live-console compatibility is not yet verified.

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

Use the local Network Integration API, not the cloud Site Manager API at `api.ui.com`. See the [official UniFi API guide](https://help.ui.com/hc/en-us/articles/30076656117655-Getting-Started-with-the-Official-UniFi-API).

### 2. Install and configure

Replace `my-profile` with your Hermes profile name:

```sh
hermes -p my-profile plugins install https://github.com/ragnarok22/hermes-unifi
hermes -p my-profile plugins config hermes-unifi
hermes -p my-profile plugins enable hermes-unifi
```

Enter your host and API key when prompted. Accept the dependency installation if you trust the plugin. Enable the `unifi` toolset on your intended platform and restart the Hermes gateway or session if needed.

For the default profile, omit `-p my-profile`.

### 3. Ask Hermes

- "Which devices are offline on my UniFi network?"
- "List my connected clients and VLANs."
- "Check my access points for health issues."

## Configuration

Set the two required variables as literal values in the active profile's own Hermes-managed `.env` (see [example](.env.example)):

```dotenv
UNIFI_HOST=https://unifi.example.com
UNIFI_API_KEY=your-local-api-key
```

| Variable | Default | Description |
| --- | --- | --- |
| `UNIFI_HOST` | Required | Local HTTPS origin |
| `UNIFI_API_KEY` | Required | Local Network Integration API key |
| `UNIFI_SITE_ID` | Auto | Site UUID, discovered with `unifi_list_sites` |
| `UNIFI_API_MODE` | `console` | `console` or `standalone`, if supported by your Network installation |
| `UNIFI_VERIFY_SSL` | `true` | Verify TLS certificates |
| `UNIFI_CA_BUNDLE` | Default trust | Trusted PEM CA bundle for private PKI |
| `UNIFI_TIMEOUT` | `10` | HTTP timeout in seconds (1–20) |
| `UNIFI_INCLUDE_ADDRESSES` | `false` | Include explicit IP and MAC fields |

Keep TLS verification enabled and use a hostname or IP matching the certificate. Configure credentials separately for each profile; shared overrides and process-environment fallbacks are not supported. Never commit credentials or share them in agent messages. The API key may have broader permissions than the plugin's read-only tools.

## Available tools

| Tool | Description |
| --- | --- |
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
uv run pytest --cov
hermes plugins doctor . --ci
hermes plugins validate . --install-deps
```

Tests use mocked HTTP responses. Before production use, verify the tools against your local console with a dedicated test key and trusted TLS certificate. The locally published API specification is authoritative; older Network versions may lack some endpoints.

## Roadmap

- Multi-console monitoring, Site Manager API and WAN metrics.
- Explicitly authorized administrative actions with audit controls.
- Configuration previews, rollback and verified compatibility.

## Resources

- [UniFi Network API](https://developer.ui.com/network/v10.0.162)
- [Hermes plugin developer guide](https://github.com/NousResearch/hermes-agent/blob/main/website/docs/developer-guide/plugins/index.md)
- [Security policy](SECURITY.md) · [Changelog](CHANGELOG.md) · [MIT License](LICENSE)
