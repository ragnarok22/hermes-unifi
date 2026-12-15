"""Regression tests for profile isolation at the registered-tool boundary."""

import importlib
import json
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch

import httpx
import pytest
import respx

from test_tools import Context, SITE, envelope

CLAUDIO_HOST = "https://claudio.example.invalid"
HEPHAESTUS_HOST = "https://hephaestus.example.invalid"
CLAUDIO_KEY = "fake-claudio-key"
HEPHAESTUS_KEY = "fake-hephaestus-key"
PATH = "/proxy/network/integration/v1/sites"


@pytest.fixture
def isolated(plugin, monkeypatch, profile_runtime):
    runtime = profile_runtime
    runtime.profiles[runtime.claudio] = {
        "UNIFI_HOST": CLAUDIO_HOST,
        "UNIFI_API_KEY": CLAUDIO_KEY,
    }
    runtime.profiles[runtime.hephaestus] = {
        "UNIFI_HOST": HEPHAESTUS_HOST,
        "UNIFI_API_KEY": HEPHAESTUS_KEY,
    }
    monkeypatch.setenv("UNIFI_HOST", CLAUDIO_HOST)
    monkeypatch.setenv("UNIFI_API_KEY", CLAUDIO_KEY)
    client = importlib.import_module(plugin.__name__ + ".unifi.client")
    monkeypatch.setattr(client, "_pace", lambda _: None)
    ctx = Context()
    plugin.register(ctx)
    handler = ctx.tools["unifi_list_sites"]["handler"]
    tool_module = importlib.import_module(plugin.__name__ + ".unifi.tools")
    return runtime, handler, tool_module


def test_two_profiles_use_their_own_host_and_key(isolated):
    runtime, handler, _ = isolated

    def run(profile):
        token = runtime.active.set(profile)
        try:
            result = handler({})
            assert json.loads(result)["success"]
            assert CLAUDIO_KEY not in result
            assert HEPHAESTUS_KEY not in result
        finally:
            runtime.active.reset(token)

    with respx.mock(assert_all_called=True) as router:
        claudio = router.get(CLAUDIO_HOST + PATH).mock(
            return_value=httpx.Response(200, json=envelope([{"id": SITE, "name": "Claudio"}]))
        )
        hephaestus = router.get(HEPHAESTUS_HOST + PATH).mock(
            return_value=httpx.Response(200, json=envelope([{"id": SITE, "name": "Hephaestus"}]))
        )
        with ThreadPoolExecutor(max_workers=2) as pool:
            list(pool.map(run, [runtime.claudio, runtime.hephaestus]))
        assert len(claudio.calls) == 1
        assert len(hephaestus.calls) == 1
        assert claudio.calls[0].request.headers["X-API-Key"] == CLAUDIO_KEY
        assert hephaestus.calls[0].request.headers["X-API-Key"] == HEPHAESTUS_KEY
        assert all(call.request.method == "GET" for call in router.calls)


@pytest.mark.parametrize("missing", ["UNIFI_API_KEY", "UNIFI_HOST"])
@pytest.mark.parametrize("routed", [True, False])
def test_missing_profile_value_never_constructs_client(isolated, missing, routed):
    runtime, handler, tool_module = isolated
    runtime.active.set(runtime.hephaestus)
    runtime.routed.set(routed)
    runtime.profiles[runtime.hephaestus].pop(missing)
    with (
        respx.mock(assert_all_called=False) as router,
        patch.object(tool_module, "Client") as client,
    ):
        output = handler({})
        assert json.loads(output)["error"]["code"] == "configuration"
        client.assert_not_called()
        assert not router.calls
        assert CLAUDIO_KEY not in output
        assert HEPHAESTUS_KEY not in output


@pytest.mark.parametrize("mismatch", [True, False])
def test_invalid_scope_fails_without_http(isolated, mismatch):
    runtime, handler, tool_module = isolated
    runtime.active.set(runtime.hephaestus)
    if mismatch:
        runtime.stamp.set(str(runtime.claudio))
    else:
        runtime.override.set(False)
    with patch.object(tool_module, "Client") as client:
        assert json.loads(handler({}))["error"]["code"] == "profile_scope"
        client.assert_not_called()


def test_missing_hermes_runtime_fails_closed(plugin, monkeypatch):
    import sys

    monkeypatch.setitem(sys.modules, "hermes_constants", None)
    ctx = Context()
    plugin.register(ctx)
    with respx.mock(assert_all_called=False) as router:
        result = json.loads(ctx.tools["unifi_list_sites"]["handler"]({}))
        assert result["error"]["code"] == "profile_scope"
        assert not router.calls


@pytest.mark.parametrize("missing", [True, False])
def test_managed_overlay_cannot_supply_or_replace_profile_key(isolated, missing):
    runtime, handler, tool_module = isolated
    runtime.active.set(runtime.hephaestus)
    runtime.managed["UNIFI_API_KEY"] = CLAUDIO_KEY
    if missing:
        runtime.profiles[runtime.hephaestus].pop("UNIFI_API_KEY")
    with patch.object(tool_module, "Client") as client:
        assert json.loads(handler({}))["error"]["code"] == "configuration"
        client.assert_not_called()


@pytest.mark.parametrize("missing", [True, False])
def test_incomplete_or_stale_binding_cannot_borrow_a_key(isolated, missing):
    runtime, handler, tool_module = isolated
    runtime.active.set(runtime.hephaestus)
    scope = {"UNIFI_HOST": HEPHAESTUS_HOST}
    if not missing:
        scope["UNIFI_API_KEY"] = CLAUDIO_KEY
    secrets = importlib.import_module("agent.secret_scope")
    with (
        patch.object(secrets, "current_secret_scope", return_value=scope),
        patch.object(secrets, "get_secret", side_effect=scope.get) as read,
        patch.object(tool_module, "Client") as client,
    ):
        result = handler({})
        assert json.loads(result)["error"]["code"] == (
            "profile_scope" if missing else "configuration"
        )
        assert CLAUDIO_KEY not in result
        assert HEPHAESTUS_KEY not in result
        if missing:
            read.assert_not_called()
        else:
            read.assert_any_call("UNIFI_API_KEY")
        client.assert_not_called()


def test_profile_symlink_outside_home_is_rejected(isolated):
    runtime, handler, tool_module = isolated
    (runtime.claudio / ".env").symlink_to(runtime.hephaestus / ".env")
    with patch.object(tool_module, "Client") as client:
        assert json.loads(handler({}))["error"]["code"] == "profile_scope"
        client.assert_not_called()
