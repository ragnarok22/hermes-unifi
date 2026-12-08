"""Read-only Desktop views over the same validated agent handlers."""

import json
from importlib import import_module
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from .models import Record
from .profile import OPTION_KEYS
from .tools import make_handler

VIEWS = {
    "overview": "unifi_status",
    "sites": "unifi_list_sites",
    "devices": "unifi_list_devices",
    "device": "unifi_get_device",
    "device-stats": "unifi_device_stats",
    "clients": "unifi_list_clients",
    "client": "unifi_get_client",
    "networks": "unifi_list_networks",
    "wifi": "unifi_list_wifi",
    "diagnostics": "unifi_diagnose",
    "cloud-hosts": "unifi_list_cloud_hosts",
    "cloud-sites": "unifi_list_cloud_sites",
}
PAGED = {"sites", "devices", "clients", "networks", "wifi"}


def failure(code: str, message: str) -> Record:
    return {"success": False, "error": {"code": code, "message": message}}


def read_view(
    view: str,
    profile: str,
    site_id: str | None = None,
    offset: int = 0,
    identifier: str | None = None,
) -> Record:
    """Profile is only an assertion; never route to a caller-selected home."""
    if view not in VIEWS:
        return failure("invalid_arguments", "Unknown UniFi view.")
    try:
        constants = import_module("hermes_constants")
        current = constants.profile_name_for_home(constants.get_hermes_home())
        if not current or profile != current:
            return failure("profile_scope", "Active Hermes profile does not match this request.")

        config = import_module("hermes_cli.config").load_config_readonly()
        entry = (config or {}).get("plugins", {}).get("entries", {}).get("hermes-unifi", {})
        settings = entry.get("settings") or {}
        legacy = entry.get("config") or {}

        def get_config(key: str, default: Any = None) -> Any:
            if key not in OPTION_KEYS:
                return default
            return settings.get(key, legacy.get(key, default))

        args: dict[str, Any] = {}
        if view not in ("sites", "cloud-hosts", "cloud-sites") and site_id:
            args["site_id"] = site_id
        if view in PAGED:
            args.update(offset=offset, limit=25)
        if view in ("device", "device-stats"):
            args["device_id"] = identifier
        if view == "client":
            args["client_id"] = identifier
        if view == "diagnostics":
            args.update(offset=offset, max_devices=5)
        # Same strict argument validation, profile isolation, TLS and redaction as agent tools.
        return json.loads(make_handler(VIEWS[view], get_config)(args))
    except Exception:
        return failure("internal_error", "Unable to load the UniFi view.")


class ViewRequest(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid", hide_input_in_errors=True)

    view: str = Field(max_length=32)
    profile: str = Field(pattern=r"^[a-z0-9][a-z0-9_-]{0,63}$")
    site_id: str | None = Field(default=None, min_length=36, max_length=36)
    offset: int = Field(default=0, ge=0, le=2_147_483_647)
    identifier: str | None = Field(default=None, min_length=36, max_length=36)


def read_view_rpc(
    params: dict[str, Any], *, session_id: str | None = None, **kwargs: Any
) -> Record:
    """Hermes routes the call; the requested profile only asserts its backend identity."""
    try:
        request = ViewRequest.model_validate(params)
    except ValidationError:
        return failure("invalid_arguments", "Invalid UniFi view request.")
    return read_view(
        request.view, request.profile, request.site_id, request.offset, request.identifier
    )
