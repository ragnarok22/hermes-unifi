# Hermes UniFi

Native, read-only UniFi Network tools for [Hermes Agent](https://github.com/NousResearch/hermes-agent). Inspect devices, clients, VLANs, Wi-Fi broadcasts and available telemetry without deploying a separate server, MCP service or database.

**Status:** v0.1.0 development preview. The official Integration API is used; no legacy endpoints, cloud access or write operations. Real-console compatibility must be verified before production use.

## Installation

1. In your UniFi Network application, open **Settings → Integrations**, consult the documentation for the installed version, and generate an API key. Use a dedicated least-privileged key where the controller supports that scope.
2. Install the native plugin using a recent Hermes release:

```sh
hermes plugins install https://github.com/ragnarok22/hermes-unifi
hermes plugins list
hermes plugins config hermes-unifi
hermes plugins enable hermes-unifi
```

Provide the HTTPS origin (for example, `https://unifi.example.invalid`) and key during installation/configuration. Accept the Python dependency prompt if you trust the plugin. Restart the active Hermes gateway/session if required and enable the `unifi` toolset on trusted platforms only. Before the first release is merged, install the reviewed feature branch locally by following Hermes' directory-plugin documentation rather than installing the default branch.

The plugin is opt-in. Enable only in the profiles that need network access; confirm platform toolset settings before enabling on group or public channels. A key may have broader privileges than this plugin's GET-only transport.

## Configuration

Store credentials in the active Hermes profile's protected environment file; never commit real credentials or paste them into agent messages. Environment values override non-secret plugin settings.

| Environment variable | Default | Purpose |
| --- | --- | --- |
| UNIFI_HOST | required | Administrator-configured HTTPS origin, without path, query or credentials |
| UNIFI_API_KEY | required | API key; environment only |
| UNIFI_SITE_ID | auto | Optional site UUID restricting site-scoped operations |
| UNIFI_API_MODE | console | console: /proxy/network/integration/v1; standalone: /integration/v1 |
| UNIFI_VERIFY_SSL | true | Verify TLS; disabling explicitly is unsafe and not recommended |
| UNIFI_CA_BUNDLE | system/default trust | Optional trusted PEM CA bundle path |
| UNIFI_TIMEOUT | 10 | Per HTTP timeout in seconds, 1–20 |
| UNIFI_INCLUDE_ADDRESSES | false | Include explicit client/device IP and MAC fields |

Use a certificate whose subject matches the configured hostname and a trusted CA. For private PKI, supply a trusted CA bundle, not an arbitrary downloaded certificate. If more than one site exists and no site is configured, the agent must select a UUID returned by the site list. Site discovery lists the sites visible to the API key; the configured UUID restricts site-scoped calls, not key permissions.

## Tools

| Tool | Description |
| --- | --- |
| unifi_status | Application version, inventory counts, sampled device states and firmware |
| unifi_list_sites | Discover local sites and UUIDs |
| unifi_list_devices | Adopted device inventory |
| unifi_get_device | Device details, uplink, ports and radios |
| unifi_device_stats | Latest device statistics |
| unifi_list_clients | Currently connected clients |
| unifi_get_client | Connected client details |
| unifi_list_networks | Network and VLAN inventory |
| unifi_list_wifi | Wi-Fi broadcasts and security type, never passwords |
| unifi_diagnose | Evidence-based bounded device inspection |

List tools accept offset and limit (1–100, default 25). If more data is available, continue from next_offset. Device and client detail tools require their API UUIDs, not MAC addresses or display names. Diagnostics examine at most ten devices per invocation and include coverage, errors and next_offset. Snapshot counts can change between pages.

### Diagnostics

Rules flag non-online device state, firmware availability, CPU ≥85%, memory ≥90%, uptime under one hour, radio TX retries ≥30%, and an active link below the port's advertised maximum. Thresholds are heuristics, not vendor health guarantees. A slower link may be expected for its peer. Missing metrics, errors and sampling are explicitly reported. Signal strength, actual RF interference, Internet reachability, historical health and active probes are outside the current API-based scope.

The bundled `hermes-unifi:network-troubleshooting` skill guides the agent through safe diagnosis.

## Development

Python 3.11+ and [uv](https://docs.astral.sh/uv/) are required. Development uses Ruff for linting and formatting and [ty](https://docs.astral.sh/ty/) for type checking. All development tools are installed by uv from the lockfile.

```sh
uv sync --locked
uv run ruff check .
uv run ruff format --check .
uv run ty check
uv run pytest --cov
hermes plugins doctor . --ci
hermes plugins validate . --install-deps
```

Run the Hermes checks in a trusted development environment with a recent Hermes installation; registration should never contact the network. Unit tests use mocked HTTP responses and fake credentials. The first verified CI run passed 62 tests with 92% branch-aware coverage on Python 3.11 and 3.14. The checked-in uv.lock was resolved by uv in CI. To refresh it, run `uv lock` and review the changes.

### Live smoke test (manual)

With a dedicated key and trusted CA, install in a non-production profile and call list sites, status, devices, one device's details and stats, clients, networks, Wi-Fi and diagnostics. Compare counts and a sample of values with the Network UI; verify unsupported endpoints and address filtering. Confirm no write requests and no credentials in logs or tool outputs. Revoke the test key afterward. This must be done on each supported Network version; UX7 compatibility has not yet been established.

## API compatibility and references

- [Official UniFi API overview](https://help.ui.com/hc/en-us/articles/30076656117655-Getting-Started-with-the-Official-UniFi-API)
- [UniFi Network API v10.0.162](https://developer.ui.com/network/v10.0.162)
- [Network API v10.3.58 OpenAPI rendering](https://altered-tech.github.io/unifi-openapi-specs/network/v10.3.58/openapi.html)
- [Hermes native plugin developer guide](https://github.com/NousResearch/hermes-agent/blob/main/website/docs/developer-guide/plugins/index.md)

The controller's locally published integration specification is authoritative. Older versions may not have Network or WiFi Broadcast endpoints. Unsupported or missing resources return safe errors instead of silently falling back to undocumented APIs.

## Roadmap

- v0.1 — local read-only monitoring, inventory and deterministic diagnostics.
- v0.2 — Site Manager API, multiple controllers, available WAN metrics and change reporting.
- v0.3 — explicitly authorized administrative actions, audit and safety controls.
- v0.4 — configuration diff, preview, rollback where supported, and guarded writes.
- v1.0 — verified compatibility matrix, release process and Hermes catalog submission.

UniFi Protect and Access may become separate modules later.

See [SECURITY.md](SECURITY.md) for security boundaries and [CHANGELOG.md](CHANGELOG.md) for changes. Licensed under MIT.
