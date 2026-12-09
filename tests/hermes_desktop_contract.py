"""Check shared Desktop/Webapp delivery and API contracts in the pinned Hermes runtime."""

import importlib.util
import json
import os
import shutil
import sys
from importlib import import_module
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

FastAPI = import_module("fastapi").FastAPI
TestClient = import_module("fastapi.testclient").TestClient

ROOT = Path(__file__).resolve().parents[1]


def verify_desktop_api():
    spec = importlib.util.spec_from_file_location(
        "unifi_desktop_contract_api", ROOT / "dashboard" / "plugin_api.py"
    )
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    app = FastAPI()
    app.include_router(module.router, prefix="/api/plugins/hermes-unifi")
    with (
        TestClient(app) as client,
        patch.object(module, "read_view", return_value={"success": True, "data": {}}) as read,
    ):
        url = "/api/plugins/hermes-unifi/view/devices"
        result = client.get(url, params={"profile": "hephaestus", "offset": 25})
        assert result.status_code == 200
        assert result.headers["cache-control"] == "no-store"
        assert result.json()["success"]
        read.assert_called_once_with("devices", "hephaestus", None, 25, None)
        assert client.post(url).status_code == 405
        assert client.get(url).status_code == 422
    print("PASS: actual Hermes FastAPI environment, GET-only route, profile assertion forwarded.")


def verify_webapp_delivery():
    # The official Webapp materializes unified packages on a headless host.
    # Exercise its real gateway endpoints, not a replacement plugin loader.
    with TemporaryDirectory() as temp:
        root = Path(temp).resolve() / "hermes"
        profile = root / "profiles" / "work"
        package = profile / "plugins" / "hermes-unifi"
        package.mkdir(parents=True)
        for name in ("plugin.yaml", "__init__.py"):
            shutil.copy2(ROOT / name, package / name)
        shutil.copytree(
            ROOT / "desktop",
            package / "desktop",
            symlinks=True,
            ignore=shutil.ignore_patterns("node_modules", ".cache", "coverage"),
        )
        bundle = (ROOT / "desktop" / "plugin.js").read_text(encoding="utf-8")
        with patch.dict(os.environ, {"HERMES_HOME": str(profile)}):
            web_server = import_module("hermes_cli.web_server")
            web_server.app.state.auth_required = False
            web_server.app.state.bound_host = None
            web_server.app.state.ui_surface = "webapp"
            # As in Hermes' own Webapp plugin tests, skip unrelated app startup.
            client = TestClient(web_server.app)
            client.headers[web_server._SESSION_HEADER_NAME] = web_server._SESSION_TOKEN

            def get_json(route, **params):
                response = client.get(route, params=params)
                assert response.status_code == 200, response.text
                return response.json()

            try:
                app_root = get_json("/api/desktop-plugins/root")["root"]
                assert Path(app_root) == root / "desktop-plugins"
                folders = get_json("/api/desktop-plugins/list", path=app_root)["entries"]
                assert [entry["name"] for entry in folders] == ["hermes-unifi"]
                files = {
                    entry["name"]: entry["path"]
                    for entry in get_json("/api/desktop-plugins/list", path=folders[0]["path"])[
                        "entries"
                    ]
                }
                served = get_json("/api/desktop-plugins/read", path=files["plugin.js"])
                assert served["text"] == bundle
                assert served["truncated"] is False
                marker = json.loads(
                    get_json("/api/desktop-plugins/read", path=files[".hermes-package.json"])[
                        "text"
                    ]
                )
                assert marker["package"] == "hermes-unifi"
                assert Path(marker["source"]) == package / "desktop"
                # The same app-level bundle disappears after the source is removed.
                shutil.rmtree(package)
                get_json("/api/desktop-plugins/root")
                assert get_json("/api/desktop-plugins/list", path=app_root)["entries"] == []
            finally:
                client.close()
    print("PASS: actual Hermes Webapp gateway discovers and serves the shared ESM bundle.")


def main():
    verify_desktop_api()
    verify_webapp_delivery()


if __name__ == "__main__":
    main()
