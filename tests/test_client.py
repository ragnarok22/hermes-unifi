import httpx
import pytest
import respx

from unifi import client as transport
from unifi.client import Client
from unifi.config import Settings
from unifi.exceptions import UniFiError

BASE = "https://unifi.example.invalid/proxy/network/integration/v1/"
KEY = "fake-test-key"


@pytest.fixture
def settings():
    return Settings.load(
        environ={"UNIFI_HOST": "https://unifi.example.invalid", "UNIFI_API_KEY": KEY}
    )


def page(offset, items, total, limit=25):
    return {
        "offset": offset,
        "limit": limit,
        "count": len(items),
        "totalCount": total,
        "data": items,
    }


def test_get_only_and_pagination(settings):
    with respx.mock(assert_all_called=True) as router:
        route = router.get(BASE + "sites").mock(
            side_effect=[
                httpx.Response(200, json=page(0, [{"id": str(i)} for i in range(25)], 30)),
                httpx.Response(200, json=page(25, [{"id": str(i)} for i in range(25, 30)], 30, 5)),
            ]
        )
        with Client(settings) as api:
            result = api.collect("sites", 0, 30)
        assert result["count"] == 30
        assert result["next_offset"] is None
        assert [request.request.url.params["offset"] for request in route.calls] == ["0", "25"]
        assert all(call.request.method == "GET" for call in route.calls)
        assert all(call.request.headers["X-API-Key"] == KEY for call in route.calls)


def test_next_offset(settings):
    with Client(
        settings,
        httpx.MockTransport(lambda _: httpx.Response(200, json=page(10, [{"id": "one"}], 20, 1))),
    ) as api:
        result = api.collect("sites", 10, 1)
    assert result["next_offset"] == 11


@pytest.mark.parametrize(
    "route", ["../admin", "/sites", "https://evil.invalid", "sites?x=1", "sites/default/devices"]
)
def test_route_rejected_without_network(settings, route):
    with Client(settings, httpx.MockTransport(lambda _: pytest.fail("unexpected request"))) as api:
        with pytest.raises(UniFiError) as exc:
            api.get(route)
        assert exc.value.code == "invalid_route"


@pytest.mark.parametrize(
    ("status", "code"),
    [
        (301, "redirect"),
        (401, "unauthorized"),
        (403, "forbidden"),
        (404, "not_found"),
        (405, "unsupported"),
        (429, "rate_limited"),
        (500, "http_error"),
        (501, "unsupported"),
    ],
)
def test_errors_and_no_redirect(settings, status, code):
    requests = []

    def respond(request):
        requests.append(request)
        return httpx.Response(status, text=KEY, headers={"Location": "https://evil.invalid"})

    with Client(settings, httpx.MockTransport(respond)) as api:
        with pytest.raises(UniFiError) as exc:
            api.get("info")
    assert exc.value.code == code
    assert KEY not in str(exc.value)
    assert len(requests) == 1
    assert requests[0].url.host == "unifi.example.invalid"


@pytest.mark.parametrize(
    "payload",
    [
        [],
        {"data": []},
        page(1, [], 0),
        page(0, [], 4),
        page(0, [{"id": "x"}], 0),
    ],
)
def test_bad_page(settings, payload):
    with Client(settings, httpx.MockTransport(lambda _: httpx.Response(200, json=payload))) as api:
        with pytest.raises(UniFiError) as exc:
            api.collect("sites", 0, 25)
    assert exc.value.code == "invalid_response"


@pytest.mark.parametrize(
    ("exception", "code"),
    [
        (httpx.ReadTimeout("secret"), "timeout"),
        (httpx.ConnectError("secret"), "connection"),
    ],
)
def test_connection_errors(settings, exception, code):
    def fail(_):
        raise exception

    with Client(settings, httpx.MockTransport(fail)) as api:
        with pytest.raises(UniFiError) as exc:
            api.get("info")
    assert exc.value.code == code
    assert "secret" not in str(exc.value)


def test_bad_json_and_response_budget(settings, monkeypatch):
    with Client(
        settings, httpx.MockTransport(lambda _: httpx.Response(200, content=b"not json"))
    ) as api:
        with pytest.raises(UniFiError, match="valid JSON"):
            api.get("info")
    monkeypatch.setattr(transport, "_MAX_RESPONSE", 4)
    with Client(
        settings, httpx.MockTransport(lambda _: httpx.Response(200, content=b"12345"))
    ) as api:
        with pytest.raises(UniFiError, match="size limit"):
            api.get("info")


def test_request_budget(settings, monkeypatch):
    monkeypatch.setattr(transport, "_MAX_CALLS", 1)
    with Client(settings, httpx.MockTransport(lambda _: httpx.Response(200, json={}))) as api:
        api.get("info")
        with pytest.raises(UniFiError, match="budget"):
            api.get("info")
