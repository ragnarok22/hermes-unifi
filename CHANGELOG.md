# Changelog

## [0.5.0] — 2026-12-15

- Present **UniFi Network Insights** with a 2:1 cover, six gallery images and example questions. The package ID, toolset and all 12 tool names stay the same.
- Generate the community catalog entry alongside release metadata, pinning documentation and images to the same commit as the code.
- Resolve UniFi credentials through Hermes’ scoped secret API and reject missing or inconsistent bindings before contacting a controller.
- Document data access and the tool name conflict with the separate `unifi` plugin.

## [0.4.0] — 2026-12-09

- Document support for the official Hermes Webapp using the same native UniFi page and committed ESM bundle as Desktop; no second frontend or backend.
- Verify discovery, complete bundle delivery and removal through the real pinned Hermes Webapp gateway, including named-profile installations.
- Exercise shared SDK page and sidebar registration in React tests and ensure saved Desktop routes cannot silently select a different Webapp agent.
- Preserve read-only RPC, profile isolation, existing tool names and connection modes.
- Post-release validation (December 9, 2026): the maintainer confirmed the official Webapp works with the Hephaestus profile after upgrading to v0.4.0. All 140 Python tests passed and all 12 tools registered; existing environment configuration was preserved.

## [0.3.0] — 2026-12-08

- Add an opt-in native Hermes Desktop page for network inventory, device/client details, Site Manager and diagnostics.
- Reuse the existing read-only tool handlers through profile-aware, namespace-scoped plugin RPC (with the original read-only REST route retained); keep all credentials on the backend.
- Add an explicit agent selector grouped by machine using Hermes registry-routed RPC, with profile assertions and actionable configuration, permission and connection errors.
- Automatically load views on panel open, agent/site selection, navigation and pagination, remembering only the chosen agent route. Retain manual refresh and reject stale responses after agent/gateway switches.
- Present readable overview metrics, device and client details, radio statistics, inventory and diagnostics; keep raw JSON in optional technical details.
- Refactor Desktop into typed React views, reusable components, hooks and a scoped RPC client.
- Add a responsive grouped navigation sidebar, compact header and overview shortcuts for sampled device issues.
- Simplify the Desktop layout with compact controls, grouped metrics, sampled device status, page-local inventory search, responsive detail panels and concise diagnostic findings.
- Adopt Hermes' native UI kit for buttons, badges, agent selection, navigation, scrolling, loading, empty and error states; use host theme utilities without a separate CSS runtime. Ship a reproducible single-file ESM bundle, with TypeScript, Biome and React component tests in CI.
- Add Desktop contract and React integration checks. The maintainer confirmed live remote-cloud reads and accepted the final Desktop layout. Full live cross-profile and clean-install acceptance are not documented.
- No changes to the existing agent tool names or connection modes.

## [0.2.0] — 2026-12-08

- Automatically discover a single accessible cloud console when no host ID is configured; keep explicit host selection for multiple consoles and offline fallback.
- Add Cloud Connector transport for the existing ten Network tools and Site Manager host/site discovery.
- Add local, cloud and auto modes with distinct profile-owned credentials, mandatory cloud TLS and restricted local fallback.
- Keep existing local variable names and default behavior.
- Live cloud acceptance passed on UX7 / UniFi Network 10.6.109 / Hermes Agent 0.23.6: all 12 tools worked in Telegram (13 successful calls, including client pagination), with automatic host discovery and verified TLS.
- Auto mode passed automated tests; live fallback and trusted local TLS acceptance remain pending.

## [0.1.1] — 2026-12-08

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
