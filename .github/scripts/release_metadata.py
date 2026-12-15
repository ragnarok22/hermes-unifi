"""Generate the release feed, notes and Hermes catalog entry for one Git revision."""

import argparse
from datetime import datetime, timezone
from pathlib import Path
import re
import tomllib

import yaml


def catalog_entry(root: Path, manifest: dict, repo: str, sha: str) -> str:
    """Pin the card, README and ordered gallery to the same revision as the code."""

    def asset(path: str) -> str:
        if not (root / path).is_file():
            raise SystemExit(f"Missing marketplace image: {path}")
        return f"https://raw.githubusercontent.com/{repo}/{sha}/{path}"

    gallery = (
        "overview",
        "troubleshooting",
        "clients",
        "devices",
        "device-statistics",
        "diagnostics",
    )
    disclosure = (
        f"Use {len(manifest['provides_tools'])} tools locally or through UniFi Site Manager. "
        "The local key goes only to the configured console and the cloud key to api.ui.com. "
        "Device names, client names and identifiers can reach the model. "
        "IP and MAC fields are off by default. No telemetry or background polling."
    )
    entry = {
        "name": manifest["name"],
        "title": manifest["label"],
        "repo": f"https://github.com/{repo}",
        "maintainer": repo.split("/")[0],
        "tier": "community",
        "category": "desktop",
        "requires_hermes": manifest["requires_hermes"],
        "description": f"{manifest['description']} {disclosure}",
        "docs_url": f"https://github.com/{repo}/blob/{sha}/README.md#setup",
        "image": asset("assets/marketplace-cover.webp"),
        "screenshots": [asset(f"assets/screenshots/{name}.webp") for name in gallery],
        "readme": True,
        "capabilities": {
            key: manifest.get(key, [])
            for key in ("provides_tools", "provides_hooks", "provides_middleware", "requires_env")
        },
    }
    pin = f'sha: "{sha}"\nversion: "{manifest["version"]}"\n'
    return pin + yaml.safe_dump(entry, sort_keys=False, width=1000)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--tag", required=True)
    parser.add_argument("--sha", required=True)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()

    root = Path(__file__).resolve().parents[2]
    project = tomllib.loads((root / "pyproject.toml").read_text())["project"]
    manifest = yaml.safe_load((root / "plugin.yaml").read_text())
    version = project["version"]
    repo = "ragnarok22/hermes-unifi"
    release_url = f"https://github.com/{repo}/releases/tag/{args.tag}"
    expected_feed = f"https://github.com/{repo}/releases/latest/download/latest.yml"
    stable_version = r"[0-9]+\.[0-9]+\.[0-9]+"
    if not re.fullmatch(stable_version, version):
        raise SystemExit("Only stable semantic versions are supported.")
    if args.tag != f"v{version}" or manifest["version"] != version:
        raise SystemExit("Tag, project and manifest versions must match.")
    hermes_floor = re.fullmatch(rf">=({stable_version})", str(manifest.get("requires_hermes", "")))
    if not hermes_floor:
        raise SystemExit("Expected plugin.yaml requires_hermes to be a minimum stable version.")
    if manifest.get("update_url") != expected_feed:
        raise SystemExit("Unexpected stable update feed URL.")
    if not re.fullmatch(r"[0-9a-f]{40}", args.sha):
        raise SystemExit("Expected a full lowercase Git commit SHA.")

    args.output.mkdir(parents=True, exist_ok=True)
    (args.output / "hermes-unifi.yaml").write_text(
        catalog_entry(root, manifest, repo, args.sha), encoding="utf-8"
    )
    feed = {
        "version": version,
        "released": datetime.now(timezone.utc).isoformat(),
        "min_hermes": hermes_floor[1],
        "artifacts": {"git": args.sha},
        "notes_url": release_url,
    }
    (args.output / "latest.yml").write_text(yaml.safe_dump(feed, sort_keys=False), encoding="utf-8")
    notes = f"""## Installation

```sh
hermes plugins install {repo} --ref {args.sha}
```

For a named profile, add `-p my-profile` after `hermes`.

## Upgrade or rollback to this release

```sh
hermes plugins install {repo} --force --ref {args.sha}
```

Pinned installs remain pinned. Tracked Git installs with a trusted update feed
can check for updates and update using Hermes. Keep TLS verification enabled;
see the README for configuration and limitations.

[Changelog](https://github.com/{repo}/blob/{args.sha}/CHANGELOG.md)
"""
    (args.output / "release-notes.md").write_text(notes, encoding="utf-8")


if __name__ == "__main__":
    main()
