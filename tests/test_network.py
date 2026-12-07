import httpx
import pytest

from unifi.client import Client
from unifi.config import Settings
from unifi.diagnostics import assess, diagnose
from unifi.exceptions import UniFiError
from unifi.models import project, sanitize
from unifi.network import Network

SITE = "11111111-1111-4111-8111-111111111111"
OTHER = "22222222-2222-4222-8222-222222222222"
DEVICE = "33333333-3333-4333-8333-333333333333"
CLIENT = "44444444-4444-4444-8444-444444444444"
KEY = "fake-test-key"
DEVICE_DATA = {
    "id": DEVICE,
    "name": "AP",
    "state": "ONLINE",
    "firmwareUpdatable": True,
    "ipAddress": "192.0.2.10",
    "macAddress": "00:11:22:33:44:55",
}
STATS = {
    "cpuUtilizationPct": 90,
    "memoryUtilizationPct": 95,
    "uptimeSec": 300,
    "interfaces": {"radios": [{"frequencyGHz": 5, "txRetriesPct": 35}]},
}
DETAIL = {
    **DEVICE_DATA,
    "interfaces": {"ports": [{"idx": 1, "state": "UP", "speedMbps": 100, "maxSpeedMbps": 1000}]},
}


def envelope(items):
    return {"offset": 0, "limit": 25, "count": len(items), "totalCount": len(items), "data": items}


def response(request):
    route = request.url.path.split("/integration/v1/")[1]
    values = {
        "sites": envelope([{"id": SITE, "name": "Lab"}]),
        "info": {"applicationVersion": "10.3.58"},
        f"sites/{SITE}/devices": envelope([DEVICE_DATA]),
        f"sites/{SITE}/devices/{DEVICE}": DETAIL,
        f"sites/{SITE}/devices/{DEVICE}/statistics/latest": STATS,
        f"sites/{SITE}/clients": envelope([{"id": CLIENT, "name": "Client"}]),
        f"sites/{SITE}/clients/{CLIENT}": {"id": CLIENT, "name": "Client"},
        f"sites/{SITE}/networks": envelope([{"id": OTHER, "vlanId": 10, "enabled": True}]),
        f"sites/{SITE}/wifi/broadcasts": envelope(
            [
                {
                    "id": OTHER,
                    "name": "Lab",
                    "securityConfiguration": {"type": "WPA3", "passphrase": KEY},
                }
            ]
        ),
    }
    return httpx.Response(200, json=values[route])


@pytest.fixture
def network():
    settings = Settings.load(
        environ={"UNIFI_HOST": "https://unifi.example.invalid", "UNIFI_API_KEY": KEY}
    )
    with Client(settings, httpx.MockTransport(response)) as api:
        yield Network(api)


def test_network_operations(network):
    assert network.resolve_site(None) == SITE
    assert network.sites()["count"] == 1
    assert network.status(SITE)["connected_client_count"] == 1
    devices = network.listing(SITE, "devices", 0, 25)["data"]
    assert devices[0]["id"] == DEVICE
    assert "ipAddress" not in devices[0]
    assert "macAddress" not in devices[0]
    assert network.detail(SITE, "devices", DEVICE)["ports"][0]["speedMbps"] == 100
    assert network.detail(SITE, "stats", DEVICE)["cpuUtilizationPct"] == 90
    assert network.listing(SITE, "clients", 0, 25)["data"][0]["id"] == CLIENT
    assert network.detail(SITE, "clients", CLIENT)["name"] == "Client"
    assert network.listing(SITE, "networks", 0, 25)["data"][0]["vlanId"] == 10
    wifi = network.listing(SITE, "wifi", 0, 25)["data"][0]
    assert wifi["security"] == {"type": "WPA3"}
    assert KEY not in str(wifi)


def test_site_scope_and_multiple_sites():
    env = {"UNIFI_HOST": "https://unifi.example.invalid", "UNIFI_API_KEY": KEY}
    with Client(
        Settings.load(environ={**env, "UNIFI_SITE_ID": SITE}),
        httpx.MockTransport(lambda _: pytest.fail("unexpected request")),
    ) as api:
        net = Network(api)
        assert net.resolve_site(None) == SITE
        assert net.resolve_site(SITE) == SITE
        with pytest.raises(UniFiError, match="restricted"):
            net.resolve_site(OTHER)
    with Client(
        Settings.load(environ=env),
        httpx.MockTransport(
            lambda _: httpx.Response(200, json=envelope([{"id": SITE}, {"id": OTHER}]))
        ),
    ) as api:
        with pytest.raises(UniFiError) as exc:
            Network(api).resolve_site(None)
        assert exc.value.code == "site_required"


def test_diagnostics(network):
    result = diagnose(network, SITE, 0, 5)
    assert result["devices_examined"] == 1
    assert result["coverage"][0]["unavailable_checks"] == []
    assert {item["code"] for item in result["findings"]} == {
        "firmware_available",
        "high_cpu",
        "high_memory",
        "recent_start",
        "high_wifi_retries",
        "link_below_port_capability",
    }


def test_offline_and_missing_metrics():
    findings, missing = assess({"state": "OFFLINE"}, {}, {})
    assert findings[0]["code"] == "device_not_online"
    assert "cpuUtilizationPct" in missing
    assert "firmware_update_status" in missing
    assert "radio_retry_metrics" in missing


def test_normal_metrics_and_invalid_values():
    findings, missing = assess(
        {"state": "ONLINE", "firmwareUpdatable": False},
        {"ports": [{"state": "UP", "speedMbps": 1000, "maxSpeedMbps": 1000}]},
        {
            "uptimeSec": 7200,
            "cpuUtilizationPct": True,
            "memoryUtilizationPct": 20,
            "radios": [{"txRetriesPct": 1}],
        },
    )
    assert findings == []
    assert missing == ["cpuUtilizationPct"]


def test_privacy_projection():
    assert project("devices", DEVICE_DATA, True)["ipAddress"] == "192.0.2.10"
    assert sanitize({"name": "line\n" + KEY, "secret": [KEY]}, KEY) == {
        "name": "line[redacted]",
        "secret": ["[redacted]"],
    }
