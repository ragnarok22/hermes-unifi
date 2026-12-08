# Changelog

## [0.2.0] — Unreleased

- Automatically discover a single accessible cloud console when no host ID is configured; keep explicit host selection for multiple consoles and offline fallback.

- Add Cloud Connector transport for the existing ten Network tools and Site Manager host/site discovery.
- Add local, cloud and auto modes with distinct profile-owned credentials, mandatory cloud TLS and restricted local fallback.
- Keep existing local variable names and default behavior. Cloud and auto live-console validation remains pending.

## [0.1.1] — Unreleased

- Add a Hermes-native stable update feed via GitHub Release assets.
- Generate exact-commit installation and upgrade commands in release notes.
- Publish verified releases with the feed already attached; preserve existing releases.
- Document pinned and tracked installation behavior. No network tool or credential changes.

## [0.1.0] — 2026-12-08

- Native Hermes toolset with ten read-only UniFi Network tools.
- Official local Integration API client, pagination, safe error mapping and bounded requests.
- HTTPS verification, optional CA bundle, site restriction and projected response fields.
- Deterministic device diagnostics and a bundled troubleshooting skill.
- Profile-owned host and API key resolution with no ambient fallback; missing credentials fail before HTTP client creation.
- uv-managed development dependencies, Ruff linting and formatting, ty type checking, mocked tests, CI and documentation.

- Functional acceptance: all ten tools passed against UX7 / UniFi Network 10.6.109 with Hermes Agent 0.23.6, including Telegram. The test used a temporary TLS verification exception; production TLS was not approved and verification was restored.
- Automated locked dependency audit and tag-driven GitHub Release publication.

Known limitation: self-signed or hostname-mismatched certificates fail with default TLS verification. Configure trusted TLS before production use.
