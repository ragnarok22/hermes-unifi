"""Release assets, documentation and advertised tools must describe the same revision."""

import json
from pathlib import Path
import runpy
import sys
import tomllib

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[1]
GENERATOR = ROOT / ".github" / "scripts" / "release_metadata.py"


def test_catalog_entry_pins_code_and_gallery(tmp_path, monkeypatch):
    version = tomllib.loads((ROOT / "pyproject.toml").read_text())["project"]["version"]
    manifest = yaml.safe_load((ROOT / "plugin.yaml").read_text())
    assert json.loads((ROOT / "desktop/package.json").read_text())["version"] == version
    sha = "abc12345" * 5
    monkeypatch.setattr(
        sys,
        "argv",
        [str(GENERATOR), "--tag", f"v{version}", "--sha", sha, "--output", str(tmp_path)],
    )
    runpy.run_path(str(GENERATOR), run_name="__main__")
    entry = yaml.safe_load((tmp_path / "hermes-unifi.yaml").read_text())
    assert entry["sha"] == sha
    assert entry["version"] == version
    assert entry["name"] == manifest["name"]
    assert entry["title"] == manifest["label"]
    assert entry["requires_hermes"] == manifest["requires_hermes"]
    assert entry["tier"] == "community"
    assert entry["category"] == "tools"
    assert f"{len(manifest['provides_tools'])} read-only tools" in entry["description"]
    for surface in ("CLI", "chat", "Desktop", "Webapp"):
        assert surface in entry["description"]
    assert entry["repo"] == manifest["homepage"]
    assert entry["docs_url"] == f"{entry['repo']}/blob/{sha}/README.md#setup"
    assert entry["capabilities"]["provides_tools"] == manifest["provides_tools"]
    assert entry["capabilities"]["requires_env"] == []
    assert len(entry["screenshots"]) == len(set(entry["screenshots"])) == 6
    assert entry["screenshots"][0].endswith("/troubleshooting.webp")
    readme = (ROOT / "README.md").read_text()
    prefix = f"https://raw.githubusercontent.com/ragnarok22/hermes-unifi/{sha}/"
    for url in [entry["image"], *entry["screenshots"]]:
        assert url.startswith(prefix)
        path = url.removeprefix(prefix)
        assert (ROOT / path).is_file()
        assert f"]({path})" in readme


def test_missing_cover_prevents_generation(tmp_path):
    manifest = yaml.safe_load((ROOT / "plugin.yaml").read_text())
    generate = runpy.run_path(str(GENERATOR))["catalog_entry"]
    with pytest.raises(SystemExit, match="Missing marketplace image"):
        generate(tmp_path, manifest, "ragnarok22/hermes-unifi", "a" * 40)
