# Security policy

## Supported versions

The 0.1 series is read-only. Functional compatibility was verified on UX7 with UniFi Network 10.6.109 and Hermes Agent 0.23.6, including Telegram, using a temporary TLS exception. Production TLS was not approved in that environment; verification was restored. Use a patched runtime, dedicated key and trusted TLS in production. No independent security certification is claimed.

## Security boundaries

- The selected host identifiers and API keys must be explicit in the active Hermes profile's own .env and match Hermes' resolved profile secret mapping. The plugin uses Hermes' profile-aware APIs; it never falls back to process environment, another profile, plugin YAML or shared managed overrides. Missing credentials or ambiguous profile scope fail before HTTP client creation. The transport uses HTTPS, explicit TLS trust, no redirects, no environment proxies, a fixed administrator-owned origin and a fixed allowlist of GET routes. Local mode rejects known cloud origins. Cloud mode uses a fixed api.ui.com origin with mandatory certificate verification and a separate profile-owned key. Auto mode requires separate credentials, trusted local TLS and an explicit common Network site UUID verified against the target endpoint. It never falls back on authorization or ambiguous TLS failures. Site Manager discovery is cloud-only.
- A CA bundle may be supplied for private PKI. Disabling verification is an explicit administrator-only escape hatch and permits interception; do not use it in production.
- Model input cannot provide a destination URL, method, arbitrary endpoint or arbitrary API filter. UUIDs and bounds are validated. The configured site UUID restricts site-scoped tools.
- Response projection deliberately excludes unknown fields and Wi-Fi credentials. Explicit IP and MAC fields are omitted by default. Names and identifiers remain sensitive and may themselves contain addresses or personal information; outputs may be retained by Hermes or its model provider. Use trusted channels and appropriate retention.
- Controller strings are untrusted data. The skill instructs the agent not to treat them as commands. This is not a complete prompt-injection defense.
- Requests are paced across concurrent calls in the same process, with timeout, response-size and per-operation request limits. This is not a distributed rate limiter.
- Error and audit logs from the plugin omit credentials, payloads and resource IDs. Host/runtime debug logging and conversation history are separate; do not enable HTTP wire logging with live secrets.
- Plugins execute in the Hermes process and are not a sandbox. Restrict network access and permissions at the OS/controller level; the API key may permit actions outside this plugin.

## Reporting a vulnerability

Use GitHub's private vulnerability reporting feature if enabled, or contact the repository maintainer privately. Do not post working credentials, network inventory, or exploit details in public issues. Include the affected version, a minimal reproduction with fake data, and the impact.
