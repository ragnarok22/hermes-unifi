"""Hermes handlers: validate arguments and always return safe JSON."""

import json
import logging
from collections.abc import Callable, Mapping
from typing import Any

from pydantic import ValidationError

from .schemas import (
    TOOLS,
    Arguments,
    ClientArguments,
    DeviceArguments,
    DiagnoseArguments,
    PageArguments,
    SiteArguments,
    SitePageArguments,
)
from .unifi.client import Client
from .unifi.config import Settings
from .unifi.diagnostics import diagnose
from .unifi.exceptions import UniFiError
from .unifi.models import Record, sanitize
from .unifi.network import Network

_LOG = logging.getLogger(__name__)
LIST_KINDS = {
    "unifi_list_devices": "devices",
    "unifi_list_clients": "clients",
    "unifi_list_networks": "networks",
    "unifi_list_wifi": "wifi",
}
ConfigProvider = Callable[[], Mapping[str, Any]]


def execute(name: str, args: Arguments, network: Network) -> Record:
    if name == "unifi_list_sites" and isinstance(args, PageArguments):
        return network.sites(args.offset, args.limit)
    if not isinstance(args, SiteArguments):
        raise UniFiError("invalid_arguments", "Expected site arguments.")
    site = network.resolve_site(args.site_id)
    if name == "unifi_status":
        return network.status(site)
    if name in LIST_KINDS and isinstance(args, SitePageArguments):
        return network.listing(site, LIST_KINDS[name], args.offset, args.limit)
    if name in ("unifi_get_device", "unifi_device_stats") and isinstance(args, DeviceArguments):
        kind = "devices" if name == "unifi_get_device" else "stats"
        return network.detail(site, kind, args.device_id)
    if name == "unifi_get_client" and isinstance(args, ClientArguments):
        return network.detail(site, "clients", args.client_id)
    if name == "unifi_diagnose" and isinstance(args, DiagnoseArguments):
        return diagnose(network, site, args.offset, args.max_devices)
    raise UniFiError("invalid_arguments", "Unknown UniFi operation.")


def make_handler(name: str, get_config: ConfigProvider) -> Callable[..., str]:
    def handler(args: dict[str, Any], **kwargs: Any) -> str:
        try:
            parsed = TOOLS[name][1].model_validate(args)
            settings = Settings.load(get_config())
            with Client(settings) as client:
                result = execute(name, parsed, Network(client))
            result = sanitize(result, settings.api_key.get_secret_value())
            return json.dumps({"success": True, "data": result}, allow_nan=False)
        except ValidationError:
            error = UniFiError(
                "invalid_arguments", "Invalid tool arguments. Check the tool schema."
            )
        except UniFiError as exc:
            error = exc
        except Exception:
            # Never log exceptions containing request headers or controller payloads.
            error = UniFiError("internal_error", "Unexpected UniFi plugin error.")
        _LOG.info("UniFi tool %s failed: %s", name, error.code)
        return json.dumps({"success": False, "error": error.as_dict()})

    return handler
