# Security policy

## Supported versions

The 0.1 through 0.5 series are read-only. On December 8, 2026, v0.2.0 passed live cloud acceptance on UX7 with UniFi Network 10.6.109 and Hermes Agent 0.23.6: all 12 tools executed successfully in Telegram, including automatic console discovery and client pagination (13 successful calls). Authenticated cloud requests used certificate and hostname verification. No known UniFi API keys were found in the 13 tool results and 60 session log lines reviewed.

Acceptance applies only to the tested read-only cloud path. It is not a global credential audit or independent security certification. Effective write permissions were not tested; use the narrowest supported key. Local mode previously passed functional testing with a temporary TLS exception, not production TLS acceptance. Auto mode has automated coverage but has not passed live fallback acceptance. Use a patched runtime and trusted TLS in production.

## Security boundaries

- Configure literal host identifiers and keys in the active profile. The plugin uses Hermes’ `get_secret` for each UniFi setting, checks it against the current profile and rejects managed overrides, unresolved templates and mismatched bindings. For Desktop requests carrying only a profile home, it binds that home’s Hermes secret scope for the duration of the read and restores the previous context even on failure. In cloud mode, an omitted host ID is discovered only from a complete Site Manager host listing with exactly one eligible, unblocked console. Auto mode requires an explicit host ID. The plugin uses Hermes' profile-aware APIs; it never falls back to process environment, another profile, plugin YAML or shared managed overrides. Missing credentials or ambiguous profile scope fail before HTTP client creation. The transport uses HTTPS, explicit TLS trust, no redirects, no environment proxies, a fixed administrator-owned origin and a fixed allowlist of GET routes. Local mode rejects known cloud origins. Cloud mode uses a fixed api.ui.com origin with mandatory certificate verification and a separate profile-owned key. Auto mode requires separate credentials, trusted local TLS and an explicit common Network site UUID verified against the target endpoint. It never falls back on authorization or ambiguous TLS failures. Site Manager discovery is cloud-only.
- A CA bundle may be supplied for private PKI. Disabling verification is an explicit administrator-only escape hatch and permits interception; do not use it in production.
- Model input cannot provide a destination URL, method, arbitrary endpoint or arbitrary API filter. UUIDs and bounds are validated. The configured site UUID restricts site-scoped tools.
- Response projection deliberately excludes unknown fields and Wi-Fi credentials. Explicit IP and MAC fields are omitted by default. Names and identifiers remain sensitive and may themselves contain addresses or personal information; outputs may be retained by Hermes or its model provider. Use trusted channels and appropriate retention.
- Controller strings are untrusted data. The skill instructs the agent not to treat them as commands. This is not a complete prompt-injection defense.
- Requests are paced across concurrent calls in the same process, with timeout, response-size and per-operation request limits. This is not a distributed rate limiter.
- Error and audit logs from the plugin omit credentials, payloads and resource IDs. Host/runtime debug logging and conversation history are separate; do not enable HTTP wire logging with live secrets.
- Plugins execute in the Hermes process and are not a sandbox. Restrict network access and permissions at the OS/controller level; the API key may permit actions outside this plugin.

## Desktop and Webapp

The optional desktop half uses Hermes' authenticated, registry-routed plugin JSON-RPC namespace (`plugin.hermes-unifi.desktop.view`). The existing scoped REST route is retained for compatibility with development builds.
Only fixed, read-only views are exposed. The frontend selects an authorized route descriptor from Hermes' registry. The backend profile parameter is an identity assertion,
not a profile selector; the backend resolves settings using Hermes' active request scope
and existing profile checks. The frontend does not receive keys, make UniFi requests,
store snapshots persistently or submit agent prompts automatically. Reads are triggered by opening the panel with a previously chosen, revalidated route, selecting an agent, navigation or manual refresh. Only the explicitly chosen route identity is stored, never inventory or credentials. No background UniFi polling is performed. Remote cloud reads in Desktop and the final layout were accepted by the maintainer. Automated profile isolation checks remain in place; full live cross-profile isolation and clean-install acceptance have not been documented.

## Reporting a vulnerability

Use GitHub's private vulnerability reporting feature if enabled, or contact the repository maintainer privately. Do not post working credentials, network inventory, or exploit details in public issues. Include the affected version, a minimal reproduction with fake data, and the impact.
