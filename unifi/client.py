"""Bounded GET-only transport for an administrator-configured HTTPS origin."""

import json
import logging
import re
import threading
import time
from typing import Self

import httpx
from pydantic import ValidationError

from .config import Settings
from .exceptions import UniFiError
from .models import Page, Record

_LOG = logging.getLogger(__name__)
_RATE_LOCK = threading.Lock()
_NEXT_REQUEST = 0.0
_MAX_RESPONSE = 2 * 1024 * 1024
_MAX_CALLS = 48
_PAGE_SIZE = 25
_UUID = r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
_ROUTES = re.compile(
    rf"(?:info|sites|sites/{_UUID}/(?:devices(?:/{_UUID}(?:/statistics/latest)?)?"
    rf"|clients(?:/{_UUID})?|networks|wifi/broadcasts))"
)


def _pace(deadline: float) -> None:
    """Process-wide pacing, including concurrent agent calls."""
    global _NEXT_REQUEST
    with _RATE_LOCK:
        now = time.monotonic()
        delay = max(0.0, _NEXT_REQUEST - now)
        if now + delay >= deadline:
            raise UniFiError("deadline", "UniFi operation reached its time budget.")
        if delay:
            time.sleep(delay)
        _NEXT_REQUEST = time.monotonic() + 0.2


class Client:
    def __init__(self, settings: Settings, transport: httpx.BaseTransport | None = None) -> None:
        self.settings = settings
        self.deadline = time.monotonic() + 45
        self.calls = 0
        self.http = httpx.Client(
            base_url=settings.host + settings.prefix,
            headers={
                "X-API-Key": settings.api_key.get_secret_value(),
                "Accept": "application/json",
                "Accept-Encoding": "identity",
            },
            verify=settings.ssl_context(),
            timeout=settings.timeout,
            follow_redirects=False,
            trust_env=False,
            transport=transport,
        )
        if not settings.verify_ssl:
            _LOG.warning("UniFi TLS certificate verification is disabled by the administrator")

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *_: object) -> None:
        self.http.close()

    def get(self, route: str, params: dict[str, int] | None = None) -> Record:
        if not _ROUTES.fullmatch(route):
            raise UniFiError("invalid_route", "Only documented read-only UniFi routes are allowed.")
        if self.calls >= _MAX_CALLS or time.monotonic() >= self.deadline:
            raise UniFiError("deadline", "UniFi operation reached its request or time budget.")
        _pace(self.deadline)
        self.calls += 1
        timeout = min(self.settings.timeout, self.deadline - time.monotonic())
        if timeout <= 0:
            raise UniFiError("deadline", "UniFi operation reached its time budget.")
        _LOG.info("UniFi read request")  # No host, identifiers, headers or body.
        try:
            with self.http.stream("GET", route, params=params, timeout=timeout) as response:
                status = response.status_code
                if status != 200:
                    code, message = {
                        401: ("unauthorized", "UniFi rejected the API key."),
                        403: ("forbidden", "UniFi denied access to this resource."),
                        404: ("not_found", "Resource or API endpoint is unavailable."),
                        405: ("unsupported", "This endpoint is unsupported by the controller."),
                        429: ("rate_limited", "UniFi rate limit reached; retry later."),
                        501: ("unsupported", "This endpoint is unsupported by the controller."),
                    }.get(status, ("http_error", "UniFi returned an unexpected HTTP status."))
                    if 300 <= status < 400:
                        code, message = (
                            "redirect",
                            "UniFi redirect refused; verify the configured origin.",
                        )
                    raise UniFiError(code, message)
                body = bytearray()
                for chunk in response.iter_bytes():
                    if time.monotonic() >= self.deadline:
                        raise UniFiError("deadline", "UniFi operation reached its time budget.")
                    if len(body) + len(chunk) > _MAX_RESPONSE:
                        raise UniFiError(
                            "response_too_large", "UniFi response exceeded the size limit."
                        )
                    body.extend(chunk)
            payload = json.loads(body)
        except httpx.TimeoutException:
            raise UniFiError("timeout", "UniFi did not respond before the timeout.") from None
        except httpx.HTTPError:
            raise UniFiError("connection", "UniFi connection or TLS validation failed.") from None
        except (ValueError, UnicodeError):
            raise UniFiError("invalid_response", "UniFi did not return valid JSON.") from None
        if not isinstance(payload, dict):
            raise UniFiError("invalid_response", "Expected a JSON object from UniFi.")
        return payload

    def collect(self, route: str, offset: int, limit: int) -> Record:
        if not 0 <= offset <= 2_147_483_647 or not 1 <= limit <= 100:
            raise UniFiError("invalid_arguments", "Invalid offset or limit (1–100).")
        items: list[Record] = []
        total = 0
        cursor = offset
        # Bound calls even if an older controller returns fewer records per page.
        for _ in range(8):
            requested = min(_PAGE_SIZE, limit - len(items))
            if requested <= 0:
                break
            try:
                page = Page.model_validate(self.get(route, {"offset": cursor, "limit": requested}))
            except ValidationError:
                raise UniFiError("invalid_response", "Invalid UniFi pagination envelope.") from None
            page.verify(cursor, requested)
            total = page.totalCount
            items.extend(page.data)
            cursor += page.count
            if cursor >= total or not page.count:
                break
        return {
            "data": items,
            "offset": offset,
            "count": len(items),
            "total_count": total,
            "next_offset": cursor if cursor < total else None,
        }
