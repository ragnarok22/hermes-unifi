"""Cloud and auto contracts at the registered-tool boundary (no live traffic)."""

import errno
import importlib
import json
import socket
import ssl

import httpx
import pytest
import respx

from test_tools import Context, DEVICE, SITE, envelope
from unifi.config import CloudSettings
from unifi.exceptions import UniFiError

CLOUD = "https://api.ui.com/v1/"
HOST_ID = "test-host:123"
CONNECTOR = CLOUD + f"connector/consoles/{HOST_ID}/proxy/network/integration/v1/"
LOCAL = "https://unifi.example.invalid/proxy/network/integration/v1/"
CLOUD_KEY = "fake-cloud-key"
LOCAL_KEY = "fake-local-key"
OTHER_SITE = "22222222-2222-4222-8222-222222222222"


@pytest.fixture
def cloud_runtime(plugin, profile_runtime, monkeypatch):
    env = {
        "UNIFI_CONNECTION_MODE": "cloud",
        "UNIFI_CLOUD_API_KEY": CLOUD_KEY,
        "UNIFI_CLOUD_HOST_ID": HOST_ID,
        "UNIFI_SITE_ID": SITE,
    }
    profile_runtime.profiles[profile_runtime.claudio] = env
    module = importlib.import_module(plugin.__name__ + ".unifi.client")
    monkeypatch.setattr(module, "_pace", lambda *args: None)
    ctx = Context()
    plugin.register(ctx)

    def invoke(name="unifi_list_sites", **args):
        return json.loads(ctx.tools[name]["handler"](args))

    return env, invoke, profile_runtime


def auto(env):
    env.update(
        UNIFI_CONNECTION_MODE="auto",
        UNIFI_HOST="https://unifi.example.invalid",
        UNIFI_API_KEY=LOCAL_KEY,
    )


def test_all_network_tools_via_cloud(cloud_runtime):
    env, invoke, _ = cloud_runtime
    env["UNIFI_VERIFY_SSL"] = "false"
    routes = {
        "sites": envelope([{"id": SITE, "name": "Test"}]),
        "info": {"applicationVersion": "10.6.109"},
        f"sites/{SITE}/devices": envelope([{"id": DEVICE, "state": "ONLINE"}]),
        f"sites/{SITE}/devices/{DEVICE}": {"id": DEVICE, "name": CLOUD_KEY},
        f"sites/{SITE}/devices/{DEVICE}/statistics/latest": {"uptimeSec": 123},
        f"sites/{SITE}/clients": envelope([{"id": DEVICE}]),
        f"sites/{SITE}/clients/{DEVICE}": {"id": DEVICE},
        f"sites/{SITE}/networks": envelope([{"id": DEVICE}]),
        f"sites/{SITE}/wifi/broadcasts": envelope([{"id": DEVICE}]),
    }
    tools = [
        "unifi_list_sites",
        "unifi_status",
        "unifi_list_devices",
        "unifi_get_device",
        "unifi_device_stats",
        "unifi_list_clients",
        "unifi_get_client",
        "unifi_list_networks",
        "unifi_list_wifi",
        "unifi_diagnose",
    ]
    with respx.mock(assert_all_called=True) as router:
        for route, response in routes.items():
            router.get(CONNECTOR + route).mock(return_value=httpx.Response(200, json=response))
        for tool in tools:
            args = {}
            if tool in ("unifi_get_device", "unifi_device_stats"):
                args = {"device_id": DEVICE}
            elif tool == "unifi_get_client":
                args = {"client_id": DEVICE}
            result = invoke(tool, **args)
            assert result["success"], result
            assert result["data"]["connection"] == "cloud"
            assert CLOUD_KEY not in json.dumps(result)
        assert all(call.request.method == "GET" for call in router.calls)
        assert all(call.request.headers["X-API-Key"] == CLOUD_KEY for call in router.calls)
    assert CloudSettings.load_cloud({}, env).ssl_context().check_hostname


def test_site_manager_discovery_and_projection(cloud_runtime):
    env, invoke, _ = cloud_runtime
    env.pop("UNIFI_CLOUD_HOST_ID")
    with respx.mock(assert_all_called=True) as router:
        route = router.get(CLOUD + "hosts").mock(
            side_effect=[
                httpx.Response(
                    200,
                    json={
                        "data": [
                            None,
                            {"id": HOST_ID, "reportedState": {"name": "UX7", "secret": CLOUD_KEY}},
                        ],
                        "nextToken": "next-page",
                    },
                ),
                httpx.Response(200, json={"data": [{"id": "other-host"}]}),
            ]
        )
        router.get(CLOUD + "sites").mock(
            return_value=httpx.Response(
                200, json={"data": [{"siteId": "manager-id", "hostId": HOST_ID}]}
            )
        )
        hosts = invoke("unifi_list_cloud_hosts")["data"]
        sites = invoke("unifi_list_cloud_sites")["data"]
        assert hosts["complete"] and hosts["count"] == 2
        assert hosts["data"][0]["id"] == HOST_ID
        assert "secret" not in hosts["data"][0]["reportedState"]
        assert sites["data"][0]["siteId"] == "manager-id"
        assert route.calls[1].request.url.params["nextToken"] == "next-page"
        assert all(call.request.headers["X-API-Key"] == CLOUD_KEY for call in router.calls)


@pytest.mark.parametrize("status", [502, 503, 504])
def test_auto_fallback_checks_site_and_uses_local_key(cloud_runtime, status):
    env, invoke, _ = cloud_runtime
    auto(env)
    with respx.mock(assert_all_called=True) as router:
        cloud = router.get(CONNECTOR + "sites").mock(return_value=httpx.Response(status))
        local = router.get(LOCAL + "sites").mock(
            return_value=httpx.Response(
                200, json=envelope([{"id": SITE, "name": LOCAL_KEY + CLOUD_KEY}])
            )
        )
        result = invoke()
        assert result["success"], result
        data = result["data"]
        assert data["connection"] == "local"
        assert data["fallback_reason"] == "cloud_unavailable"
        assert data["data"][0]["id"] == SITE
        assert LOCAL_KEY not in json.dumps(result) and CLOUD_KEY not in json.dumps(result)
        assert cloud.calls[0].request.headers["X-API-Key"] == CLOUD_KEY
        assert local.calls[0].request.headers["X-API-Key"] == LOCAL_KEY


def test_auto_prefers_cloud_and_never_lists_other_sites(cloud_runtime):
    env, invoke, _ = cloud_runtime
    auto(env)
    with respx.mock(assert_all_called=True) as router:
        router.get(CONNECTOR + "sites").mock(
            return_value=httpx.Response(200, json=envelope([{"id": SITE}, {"id": OTHER_SITE}]))
        )
        result = invoke()
        assert result["data"]["connection"] == "cloud"
        assert result["data"]["data"] == [{"id": SITE}]
        assert invoke(offset=1)["data"]["count"] == 0
        assert invoke("unifi_status", site_id=OTHER_SITE)["error"]["code"] == "site_scope"


@pytest.mark.parametrize("status", [401, 403, 404, 429, 301, 500])
def test_no_fallback_for_http_errors(cloud_runtime, status):
    env, invoke, _ = cloud_runtime
    auto(env)
    with respx.mock(assert_all_called=True) as router:
        router.get(CONNECTOR + "sites").mock(return_value=httpx.Response(status))
        assert not invoke()["success"]
        assert len(router.calls) == 1


@pytest.mark.parametrize(
    "cause, fallback",
    [
        (socket.gaierror(-2, "DNS"), True),
        (OSError(errno.ENETUNREACH, "network"), True),
        (ssl.SSLCertVerificationError("certificate"), False),
        (RuntimeError("unknown"), False),
    ],
)
def test_network_vs_tls_failure(cloud_runtime, cause, fallback, plugin, monkeypatch):
    env, invoke, _ = cloud_runtime
    auto(env)
    tools = importlib.import_module(plugin.__name__ + ".unifi.tools")
    client_type = tools.Client
    requests = []

    def respond(request):
        requests.append(request)
        if request.url.host == "api.ui.com":
            raise httpx.ConnectError("connect", request=request) from cause
        return httpx.Response(200, json=envelope([{"id": SITE}]))

    def make_client(settings):
        return client_type(settings, httpx.MockTransport(respond))

    monkeypatch.setattr(tools, "Client", make_client)
    result = invoke()
    assert result["success"] == fallback, result
    assert len(requests) == (2 if fallback else 1)


def test_auto_rejects_wrong_local_site(cloud_runtime):
    env, invoke, _ = cloud_runtime
    auto(env)
    with respx.mock(assert_all_called=True) as router:
        router.get(CONNECTOR + "sites").mock(side_effect=httpx.ReadTimeout("offline"))
        router.get(LOCAL + "sites").mock(
            return_value=httpx.Response(200, json=envelope([{"id": OTHER_SITE}]))
        )
        assert invoke()["error"]["code"] == "site_scope"


@pytest.mark.parametrize(
    "change",
    [
        {"UNIFI_CONNECTION_MODE": "invalid"},
        {"UNIFI_CLOUD_HOST_ID": "../hosts"},
        {"UNIFI_CLOUD_API_KEY": ""},
        {"UNIFI_SITE_ID": ""},
        {"UNIFI_VERIFY_SSL": "false"},
        {"UNIFI_API_KEY": CLOUD_KEY},
    ],
)
def test_auto_invalid_config_no_requests(cloud_runtime, change):
    env, invoke, _ = cloud_runtime
    auto(env)
    env.update(change)
    with respx.mock(assert_all_called=False) as router:
        assert invoke()["error"]["code"] == "configuration"
        assert not router.calls


def test_cloud_profile_missing_and_managed_key_fail_closed(cloud_runtime, monkeypatch):
    env, invoke, runtime = cloud_runtime
    monkeypatch.setenv("UNIFI_CLOUD_API_KEY", CLOUD_KEY)
    runtime.active.set(runtime.hephaestus)
    runtime.profiles[runtime.hephaestus] = {
        "UNIFI_CONNECTION_MODE": "cloud",
        "UNIFI_CLOUD_HOST_ID": HOST_ID,
    }
    with respx.mock(assert_all_called=False) as router:
        assert invoke()["error"]["code"] == "configuration"
        runtime.managed["UNIFI_CLOUD_API_KEY"] = CLOUD_KEY
        assert invoke()["error"]["code"] == "configuration"
        assert not router.calls
    runtime.active.set(runtime.claudio)
    runtime.managed.clear()
    env["UNIFI_CLOUD_API_KEY"] = "${UNIFI_API_KEY}"
    assert invoke()["error"]["code"] == "configuration"


def test_manager_does_not_fallback_and_local_discovery_refused(cloud_runtime):
    env, invoke, _ = cloud_runtime
    auto(env)
    with respx.mock(assert_all_called=True) as router:
        router.get(CLOUD + "hosts").mock(return_value=httpx.Response(503))
        assert invoke("unifi_list_cloud_hosts")["error"]["code"] == "cloud_unavailable"
        env["UNIFI_CONNECTION_MODE"] = "local"
        assert invoke("unifi_list_cloud_hosts")["error"]["code"] == "configuration"
        assert len(router.calls) == 1


@pytest.mark.parametrize("data", [{"data": {}}, {"data": [], "nextToken": 42}])
def test_bad_manager_page(cloud_runtime, data):
    _, invoke, _ = cloud_runtime
    with respx.mock as router:
        router.get(CLOUD + "hosts").mock(return_value=httpx.Response(200, json=data))
        assert invoke("unifi_list_cloud_hosts")["error"]["code"] == "invalid_response"


def test_cloud_origin_and_route_restrictions():
    from unifi.client import Client

    with pytest.raises(ValueError):
        CloudSettings(host="https://other.invalid", api_key=CLOUD_KEY)
    settings = CloudSettings.load_cloud({}, {"UNIFI_CLOUD_API_KEY": CLOUD_KEY})
    with Client(settings, httpx.MockTransport(lambda _: pytest.fail("Unexpected network"))) as api:
        with pytest.raises(UniFiError, match="Cloud host"):
            api.get("info")
        with pytest.raises(UniFiError, match="read-only"):
            api.get("https://other.invalid")


@pytest.mark.parametrize("mode", ["local", "cloud", "auto"])
def test_same_key_cannot_cross_transport(cloud_runtime, mode):
    env, invoke, _ = cloud_runtime
    auto(env)
    env["UNIFI_CONNECTION_MODE"] = mode
    env["UNIFI_API_KEY"] = CLOUD_KEY
    with respx.mock(assert_all_called=False) as router:
        assert invoke()["error"]["code"] == "configuration"
        assert not router.calls


def test_discover_single_cloud_console(cloud_runtime):
    env, invoke, _ = cloud_runtime
    env.pop("UNIFI_CLOUD_HOST_ID")
    env.pop("UNIFI_SITE_ID")
    with respx.mock(assert_all_called=True) as router:
        router.get(CLOUD + "hosts").mock(
            side_effect=[
                httpx.Response(
                    200,
                    json={
                        "data": [
                            {"id": "blocked", "type": "console", "isBlocked": True},
                            {"id": "other", "type": "network", "isBlocked": False},
                        ],
                        "nextToken": "page-two",
                    },
                ),
                httpx.Response(
                    200,
                    json={"data": [{"id": HOST_ID, "type": "console", "isBlocked": False}]},
                ),
            ]
        )
        router.get(CONNECTOR + "sites").mock(
            return_value=httpx.Response(200, json=envelope([{"id": SITE}]))
        )
        result = invoke()
        assert result["success"], result
        assert result["data"]["connection"] == "cloud"
        assert len(router.calls) == 3
        assert all(call.request.headers["X-API-Key"] == CLOUD_KEY for call in router.calls)
    assert "UNIFI_CLOUD_HOST_ID" not in env


@pytest.mark.parametrize(
    "rows, code",
    [
        ([], "configuration"),
        ([{"id": HOST_ID, "type": "console", "isBlocked": True}], "configuration"),
        (
            [
                {"id": HOST_ID, "type": "console", "isBlocked": False},
                {"id": "second", "type": "console", "isBlocked": False},
            ],
            "configuration",
        ),
        ([None], "invalid_response"),
        ([{"id": "../hosts", "type": "console", "isBlocked": False}], "invalid_response"),
        ([{"type": "console", "isBlocked": False}], "invalid_response"),
        ([{"id": HOST_ID, "isBlocked": False}], "invalid_response"),
        ([{"id": HOST_ID, "type": "console", "isBlocked": "false"}], "invalid_response"),
    ],
)
def test_discovery_refuses_ambiguous_or_invalid_hosts(cloud_runtime, rows, code):
    env, invoke, _ = cloud_runtime
    env["UNIFI_CLOUD_HOST_ID"] = ""
    with respx.mock(assert_all_called=True) as router:
        router.get(CLOUD + "hosts").mock(return_value=httpx.Response(200, json={"data": rows}))
        assert invoke()["error"]["code"] == code
        assert len(router.calls) == 1


def test_discovery_refuses_incomplete_inventory(cloud_runtime):
    env, invoke, _ = cloud_runtime
    env.pop("UNIFI_CLOUD_HOST_ID")
    pages = [
        httpx.Response(
            200,
            json={
                "data": [{"id": HOST_ID, "type": "console", "isBlocked": False}],
                "nextToken": str(i),
            },
        )
        for i in range(8)
    ]
    with respx.mock(assert_all_called=True) as router:
        router.get(CLOUD + "hosts").mock(side_effect=pages)
        assert invoke()["error"]["code"] == "configuration"
        assert len(router.calls) == 8


def test_discovery_failure_does_not_send_local_credentials(cloud_runtime):
    env, invoke, _ = cloud_runtime
    auto(env)
    env["UNIFI_CONNECTION_MODE"] = "cloud"
    env.pop("UNIFI_CLOUD_HOST_ID")
    with respx.mock(assert_all_called=True) as router:
        router.get(CLOUD + "hosts").mock(return_value=httpx.Response(503))
        assert invoke()["error"]["code"] == "cloud_unavailable"
        assert len(router.calls) == 1
        assert router.calls[0].request.headers["X-API-Key"] == CLOUD_KEY


def test_auto_mode_requires_explicit_host_for_offline_fallback(cloud_runtime):
    env, invoke, _ = cloud_runtime
    auto(env)
    env.pop("UNIFI_CLOUD_HOST_ID")
    with respx.mock(assert_all_called=False) as router:
        assert invoke()["error"]["code"] == "configuration"
        assert not router.calls
