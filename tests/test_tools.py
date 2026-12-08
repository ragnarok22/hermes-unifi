import importlib
import json
from pathlib import Path

import httpx
import pytest
import respx
import yaml

SITE = "11111111-1111-4111-8111-111111111111"
DEVICE = "33333333-3333-4333-8333-333333333333"
BASE = "https://unifi.example.invalid/proxy/network/integration/v1/"
KEY = "fake-test-key"


class Context:
    def __init__(self):
        self.tools = {}
        self.skills = {}

    def get_config(self, key, default=None):
        return default

    def register_tool(self, **kwargs):
        self.tools[kwargs["name"]] = kwargs

    def register_skill(self, name, path):
        self.skills[name] = path


@pytest.fixture
def registered(plugin, monkeypatch, profile_runtime):
    profile_runtime.profiles[profile_runtime.active.get()] = {
        "UNIFI_HOST": "https://unifi.example.invalid",
        "UNIFI_API_KEY": KEY,
        "UNIFI_SITE_ID": SITE,
    }
    mod = importlib.import_module(plugin.__name__ + ".unifi.client")
    monkeypatch.setattr(mod, "_pace", lambda _: None)
    ctx = Context()
    plugin.register(ctx)
    return ctx


def test_registration_manifest_and_no_network(plugin):
    with respx.mock(assert_all_called=False):
        ctx = Context()
        plugin.register(ctx)
    manifest = yaml.safe_load((Path(__file__).resolve().parents[1] / "plugin.yaml").read_text())
    assert set(ctx.tools) == set(manifest["provides_tools"])
    assert len(ctx.tools) == 12
    assert ctx.skills["network-troubleshooting"].is_file()
    for name, registered in ctx.tools.items():
        assert registered["schema"]["name"] == name
        assert registered["schema"]["parameters"]["additionalProperties"] is False
        assert registered["toolset"] == "unifi"


def envelope(items):
    return {"offset": 0, "limit": 25, "count": len(items), "totalCount": len(items), "data": items}


def test_every_handler(registered):
    with respx.mock(assert_all_called=False) as router:
        routes = {
            "sites": envelope([{"id": SITE, "name": "Test"}]),
            "info": {"applicationVersion": "10.3.58"},
            f"sites/{SITE}/devices": envelope([{"id": DEVICE, "state": "ONLINE"}]),
            f"sites/{SITE}/devices/{DEVICE}": {"id": DEVICE, "name": KEY},
            f"sites/{SITE}/devices/{DEVICE}/statistics/latest": {"uptimeSec": 123},
            f"sites/{SITE}/clients": envelope([{"id": DEVICE, "name": "client"}]),
            f"sites/{SITE}/clients/{DEVICE}": {"id": DEVICE},
            f"sites/{SITE}/networks": envelope([{"id": DEVICE}]),
            f"sites/{SITE}/wifi/broadcasts": envelope([{"id": DEVICE}]),
        }
        for route, value in routes.items():
            router.get(BASE + route).mock(return_value=httpx.Response(200, json=value))
        for name, tool in registered.tools.items():
            if name in ("unifi_list_cloud_hosts", "unifi_list_cloud_sites"):
                continue
            args = {}
            if name in ("unifi_get_device", "unifi_device_stats"):
                args = {"device_id": DEVICE}
            elif name == "unifi_get_client":
                args = {"client_id": DEVICE}
            result = tool["handler"](args, task_id="test")
            assert json.loads(result)["success"], (name, result)
            assert KEY not in result
        assert all(call.request.method == "GET" for call in router.calls)


@pytest.mark.parametrize(
    ("name", "args"),
    [
        ("unifi_list_sites", {"url": "https://evil.invalid"}),
        ("unifi_list_devices", {"limit": 1000}),
        ("unifi_list_devices", {"offset": -1}),
        ("unifi_list_devices", {"limit": "25"}),
        ("unifi_get_device", {"device_id": "../../admin"}),
        ("unifi_get_device", {}),
        ("unifi_diagnose", {"max_devices": 99}),
    ],
)
def test_invalid_arguments(registered, name, args):
    with respx.mock(assert_all_called=False) as router:
        output = json.loads(registered.tools[name]["handler"](args))
        assert output["error"]["code"] == "invalid_arguments"
        assert not router.calls


def test_key_error_is_redacted(registered):
    with respx.mock as router:
        router.get(BASE + "sites").mock(return_value=httpx.Response(401, text=KEY))
        output = registered.tools["unifi_list_sites"]["handler"]({})
    assert json.loads(output)["error"]["code"] == "unauthorized"
    assert KEY not in output


def test_missing_configuration(registered, profile_runtime):
    profile_runtime.profiles[profile_runtime.active.get()].pop("UNIFI_API_KEY")
    with respx.mock(assert_all_called=False) as router:
        result = json.loads(registered.tools["unifi_list_sites"]["handler"]({}))
        assert result["error"]["code"] == "configuration"
        assert not router.calls
