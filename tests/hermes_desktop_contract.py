"""Load the actual FastAPI router using the pinned Hermes runtime (no live UniFi)."""

import importlib.util
from importlib import import_module
import sys
from pathlib import Path
from unittest.mock import patch

FastAPI = import_module("fastapi").FastAPI
TestClient = import_module("fastapi.testclient").TestClient

ROOT = Path(__file__).resolve().parents[1]


def main():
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


if __name__ == "__main__":
    main()
