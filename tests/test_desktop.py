"""Desktop uses the existing tools and the active profile; no network in tests."""

import sys
from types import SimpleNamespace
from unittest.mock import patch

import httpx
import pytest
import respx

from test_tools import DEVICE, SITE, envelope
from unifi.desktop import VIEWS, read_view, read_view_rpc

BASE = "https://unifi.example.invalid/proxy/network/integration/v1/"
KEY = "fake-desktop-key"


@pytest.fixture
def runtime(profile_runtime, monkeypatch):
    p = profile_runtime
    p.profiles[p.claudio] = {"UNIFI_HOST": "https://unifi.example.invalid", "UNIFI_API_KEY": KEY}
    constants = sys.modules["hermes_constants"]
    monkeypatch.setattr(constants, "profile_name_for_home", lambda home: home.name, raising=False)
    conf = {"plugins": {"entries": {"hermes-unifi": {"settings": {"site_id": SITE}}}}}
    monkeypatch.setitem(
        sys.modules, "hermes_cli.config", SimpleNamespace(load_config_readonly=lambda: conf)
    )
    return p


def test_unknown_view_and_wrong_profile_never_call_tools(runtime):
    with patch("unifi.desktop.make_handler") as handler:
        assert read_view("write", "claudio")["error"]["code"] == "invalid_arguments"
        assert read_view("overview", "hephaestus")["error"]["code"] == "profile_scope"
        handler.assert_not_called()


def test_profile_scope_and_credentials_are_preserved(runtime):
    with respx.mock(assert_all_called=True) as router:
        route = router.get(BASE + "sites").mock(
            return_value=httpx.Response(200, json=envelope([{"id": SITE, "name": KEY}]))
        )
        data = read_view("sites", "claudio")
        assert data["success"]
        assert KEY not in str(data)
        assert route.calls[0].request.headers["X-API-Key"] == KEY
        assert route.calls[0].request.method == "GET"
        runtime.active.set(runtime.hephaestus)
        assert read_view("sites", "hephaestus")["error"]["code"] == "configuration"
        assert len(route.calls) == 1


@pytest.mark.parametrize("view", sorted(VIEWS))
def test_fixed_views_delegate_to_existing_tools(runtime, view):
    with patch("unifi.desktop.make_handler") as make:
        make.return_value.return_value = '{"success":true,"data":{}}'
        assert read_view(view, "claudio", SITE, 2, DEVICE)["success"]
        name, config = make.call_args.args
        assert name == VIEWS[view]
        assert config("site_id") == SITE
        assert config("api_key") is None
        args = make.return_value.call_args.args[0]
        if view in ("device", "device-stats"):
            assert args["device_id"] == DEVICE
        if view == "client":
            assert args["client_id"] == DEVICE
        if view in ("sites", "devices", "clients", "networks", "wifi"):
            assert args["offset"] == 2 and args["limit"] == 25
        if view == "diagnostics":
            assert args["offset"] == 2 and args["max_devices"] == 5


def test_desktop_errors_do_not_echo_exceptions(runtime):
    with patch("unifi.desktop.make_handler", side_effect=RuntimeError(KEY)):
        result = read_view("overview", "claudio")
        assert result["error"]["code"] == "internal_error"
        assert KEY not in str(result)


@pytest.mark.parametrize(
    "params",
    [
        {},
        {"view": "sites", "profile": "claudio", "offset": True},
        {"view": "sites", "profile": "claudio", "offset": -1},
        {"view": "sites", "profile": "../hephaestus"},
        {"view": "sites", "profile": "claudio", "host": "https://example.invalid"},
        {"view": "sites", "profile": "claudio", "api_key": KEY},
    ],
)
def test_rpc_refuses_invalid_arguments_without_calling_tools(runtime, params):
    with patch("unifi.desktop.make_handler") as handler:
        assert read_view_rpc(params)["error"]["code"] == "invalid_arguments"
        handler.assert_not_called()


def test_rpc_never_selects_credentials_from_requested_profile(runtime):
    with respx.mock(assert_all_called=True) as router:
        route = router.get(BASE + "sites").mock(
            return_value=httpx.Response(200, json=envelope([{"id": SITE, "name": KEY}]))
        )
        assert read_view_rpc({"view": "sites", "profile": "hephaestus"})["error"]["code"] == (
            "profile_scope"
        )
        assert not route.called
        result = read_view_rpc({"view": "sites", "profile": "claudio"})
        assert result["success"]
        assert KEY not in str(result)
        assert route.calls[0].request.headers["X-API-Key"] == KEY
        runtime.active.set(runtime.hephaestus)
        assert read_view_rpc({"view": "sites", "profile": "claudio"})["error"]["code"] == (
            "profile_scope"
        )
        assert read_view_rpc({"view": "sites", "profile": "hephaestus"})["error"]["code"] == (
            "configuration"
        )
        assert len(route.calls) == 1
