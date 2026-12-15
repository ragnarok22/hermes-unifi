"""Run the profile-isolation contract in the actual Hermes Python environment."""

import importlib
import importlib.util
import json
import os
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import httpx

ROOT = Path(__file__).resolve().parents[1]
CLAUDIO_KEY = "fake-claudio-network-key"
HEPHAESTUS_KEY = "fake-hephaestus-network-key"
CLAUDIO_HOST = "https://claudio.example.invalid"
HEPHAESTUS_HOST = "https://hephaestus.example.invalid"
PATH = "/proxy/network/integration/v1/sites"


class Context:
    def __init__(self):
        self.tools = {}
        self.rpc = {}

    def get_config(self, key, default=None):
        return default

    def register_tool(self, **kwargs):
        self.tools[kwargs["name"]] = kwargs["handler"]

    def register_rpc(self, name, handler):
        self.rpc[name] = handler

    def register_skill(self, name, path):
        assert path.is_file()


def main():
    constants = importlib.import_module("hermes_constants")
    secrets = importlib.import_module("agent.secret_scope")
    spec = importlib.util.spec_from_file_location(
        "unifi_contract_plugin", ROOT / "__init__.py", submodule_search_locations=[str(ROOT)]
    )
    assert spec is not None and spec.loader is not None
    plugin = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = plugin
    spec.loader.exec_module(plugin)
    ctx = Context()
    plugin.register(ctx)
    tool_module = importlib.import_module(spec.name + ".unifi.tools")
    client_module = importlib.import_module(spec.name + ".unifi.client")
    requests = []

    def respond(request):
        requests.append((str(request.url), request.headers["X-API-Key"], request.method))
        return httpx.Response(
            200, json={"offset": 0, "limit": 25, "count": 0, "totalCount": 0, "data": []}
        )

    with TemporaryDirectory() as temp:
        root = Path(temp) / ".hermes"
        claudio = root / "profiles" / "claudio"
        hephaestus = root / "profiles" / "hephaestus"
        for home, host, key in [
            (claudio, CLAUDIO_HOST, CLAUDIO_KEY),
            (hephaestus, HEPHAESTUS_HOST, HEPHAESTUS_KEY),
        ]:
            home.mkdir(parents=True)
            (home / ".env").write_text(f"UNIFI_HOST={host}\nUNIFI_API_KEY={key}\n")
        handler = ctx.tools["unifi_list_sites"]

        def make_client(settings):
            return client_module.Client(settings, transport=httpx.MockTransport(respond))

        with (
            patch.dict(
                os.environ,
                {
                    "HERMES_HOME": str(claudio),
                    "UNIFI_HOST": CLAUDIO_HOST,
                    "UNIFI_API_KEY": CLAUDIO_KEY,
                },
            ),
            patch.object(client_module, "_pace"),
            patch.object(tool_module, "Client", side_effect=make_client) as client,
        ):
            secrets.set_multiplex_active(True)
            try:
                for home in (claudio, hephaestus):
                    token = constants.set_hermes_home_override(str(home))
                    try:
                        result = json.loads(handler({}))
                        assert result["success"], result
                        assert secrets.current_secret_scope() is None
                    finally:
                        constants.reset_hermes_home_override(token)
                assert len(requests) == 2
                for call, host, key in zip(
                    requests, [CLAUDIO_HOST, HEPHAESTUS_HOST], [CLAUDIO_KEY, HEPHAESTUS_KEY]
                ):
                    assert call[0].split("?")[0] == host + PATH
                    assert call[1:] == (key, "GET")
                (hephaestus / ".env").write_text(f"UNIFI_HOST={HEPHAESTUS_HOST}\n")
                token = constants.set_hermes_home_override(str(hephaestus))
                try:
                    client.reset_mock()
                    result = json.loads(handler({}))
                    assert result["error"]["code"] == "configuration", result
                    client.assert_not_called()
                    assert len(requests) == 2
                    # A template resolved by Hermes must not redirect another secret to UniFi.
                    (hephaestus / ".env").write_text(
                        f"UNIFI_HOST={HEPHAESTUS_HOST}\nOTHER_KEY={CLAUDIO_KEY}\n"
                        "UNIFI_API_KEY=${OTHER_KEY}\n"
                    )
                    result = json.loads(handler({}))
                    assert result["error"]["code"] == "configuration", result
                    assert secrets.current_secret_scope() is None
                    client.assert_not_called()
                    # The cloud key must also belong to this profile, not the process.
                    (hephaestus / ".env").write_text(
                        "UNIFI_CONNECTION_MODE=cloud\nUNIFI_CLOUD_HOST_ID=example-host\n"
                    )
                    with patch.dict(os.environ, {"UNIFI_CLOUD_API_KEY": CLAUDIO_KEY}):
                        result = json.loads(handler({}))
                        assert result["error"]["code"] == "configuration", result
                        client.assert_not_called()
                    (hephaestus / ".env").write_text(
                        "UNIFI_CONNECTION_MODE=cloud\nUNIFI_CLOUD_HOST_ID=example-host\n"
                        f"UNIFI_CLOUD_API_KEY={HEPHAESTUS_KEY}\n"
                    )
                    result = json.loads(handler({}))
                    assert result["success"], result
                    assert requests[-1][0].split("?")[0] == (
                        "https://api.ui.com/v1/connector/consoles/example-host"
                        "/proxy/network/integration/v1/sites"
                    )
                    assert requests[-1][1:] == (HEPHAESTUS_KEY, "GET")
                    rpc = ctx.rpc["desktop.view"]
                    before = len(requests)
                    assert rpc({"view": "sites", "profile": "claudio"})["error"]["code"] == (
                        "profile_scope"
                    )
                    assert len(requests) == before
                    result = rpc({"view": "sites", "profile": "hephaestus"})
                    assert result["success"], result
                    assert requests[-1][1:] == (HEPHAESTUS_KEY, "GET")
                    assert len(requests) == before + 1
                finally:
                    constants.reset_hermes_home_override(token)
            finally:
                secrets.set_multiplex_active(False)
    print("PASS: real Hermes profile resolver; two hosts/keys; missing key makes zero HTTP calls.")


if __name__ == "__main__":
    main()
