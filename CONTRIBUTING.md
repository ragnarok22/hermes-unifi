# Developing UniFi Network Insights

Requires Python 3.11+ and [uv](https://docs.astral.sh/uv/).

```bash
uv sync --locked
uv run ruff check .
uv run ruff format --check .
uv run ty check
uv run pytest --cov --cov-fail-under=90
```

The shared Desktop and Webapp UI requires Node.js 22.12+.

```bash
cd desktop
npm ci
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
cd ..
```

Edit the TypeScript/TSX files in `desktop/src/` (kebab-case filenames). Use Hermes' native UI kit and host-provided Tailwind utilities from the [plugin SDK](https://hermesagent.com/docs/developer-guide/desktop-plugin-sdk). Commit the generated `desktop/plugin.js`. Hermes loads only that ESM file and needs no Node.js dependencies at install time. CI verifies the bundle is reproducible and that the pinned Hermes Webapp gateway serves it intact from a named-profile installation. Keep development-only `node_modules` out of installed plugin folders. Hermes publishes the `desktop/` half as a bounded, symlink-free tree.

CI checks Python 3.11 and 3.14, dependency vulnerabilities and the Hermes profile contract. Stable version tags trigger release verification and publication.

## Check a Marketplace submission

Run from the root of a clean checkout at the public commit you intend to submit. The release metadata generator uses the version in the working tree. Run it again after merging or rebasing, since the pin changes.

```bash
out=$(mktemp -d)
sha=$(git rev-parse HEAD)
version=$(uv run --locked python -c 'import tomllib; print(tomllib.load(open("pyproject.toml", "rb"))["project"]["version"])')
uv run --locked python .github/scripts/release_metadata.py --tag "v$version" --sha "$sha" --output "$out"
mkdir "$out/hermes-unifi"
git archive "$sha" | tar -x -C "$out/hermes-unifi"
hermes plugins doctor "$out/hermes-unifi" --ci
hermes plugins validate "$out/hermes-unifi" --install-deps
cat "$out/hermes-unifi.yaml"
```

Review the generated title, description, capabilities and image URLs. Open each image and check it for personal data. Keep the cover at 2:1 and the gallery at six images or fewer. Use synthetic data or redact sensitive details before committing screenshots.

For the [Hermes catalog PR](https://github.com/NousResearch/hermes-agent/blob/main/plugin-catalog/README.md), copy only the generated `hermes-unifi.yaml` into `plugin-catalog/` in the Hermes fork. Include the README's data access disclosure, the gallery, and the exact validation results in the PR body. Every pin update needs a new review. Generating metadata does not publish a release or a catalog entry.
