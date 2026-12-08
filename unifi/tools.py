"""Hermes handlers: validate arguments and always return safe JSON."""

import json
import logging
from collections.abc import Callable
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
from .client import Client
from .config import CloudSettings, canonical_uuid
from .diagnostics import diagnose
from .exceptions import UniFiError
from .models import Record, sanitize, select
from .network import Network
from .profile import ConfigReader, Connection, profile_settings

_LOG = logging.getLogger(__name__)
LIST_KINDS = {
    "unifi_list_devices": "devices",
    "unifi_list_clients": "clients",
    "unifi_list_networks": "networks",
    "unifi_list_wifi": "wifi",
}


MANAGER_TOOLS = {
    "unifi_list_cloud_hosts": "hosts",
    "unifi_list_cloud_sites": "manager-sites",
}


def manager_list(client: Client, route: str, *, strict: bool = False) -> Record:
    """Bounded Site Manager token pagination; never return raw host payloads."""
    rows: list[Record] = []
    cursor = None
    for _ in range(8):
        params: dict[str, int | str] = {"pageSize": 25}
        if cursor:
            params["nextToken"] = cursor
        page = client.get(route, params)
        data = page.get("data")
        if not isinstance(data, list) or len(data) > 25:
            raise UniFiError("invalid_response", "Invalid Site Manager page.")
        for item in data:
            if not isinstance(item, dict):
                if strict:
                    raise UniFiError("invalid_response", "Invalid Site Manager host record.")
                continue
            if route == "hosts":
                row = select(item, "id type isBlocked lastConnectionStateChange")
                row["reportedState"] = select(item.get("reportedState"), "name hostname")
            else:
                row = select(item, "siteId hostId permission isOwner")
                row["meta"] = select(item.get("meta"), "name desc timezone")
            rows.append(row)
        next_token = page.get("nextToken")
        if next_token is None or next_token == "":
            return {"data": rows, "count": len(rows), "complete": True}
        if not isinstance(next_token, str) or len(next_token) > 4096 or next_token == cursor:
            raise UniFiError("invalid_response", "Invalid Site Manager pagination token.")
        cursor = next_token
    return {"data": rows, "count": len(rows), "complete": False}


def discover_cloud_host(client: Client, settings: CloudSettings) -> CloudSettings:
    """Resolve only an unambiguous, eligible console within this tool call."""
    inventory = manager_list(client, "hosts", strict=True)
    if not inventory["complete"]:
        raise UniFiError("configuration", "Host discovery incomplete; set UNIFI_CLOUD_HOST_ID.")
    candidates: set[str] = set()
    for row in inventory["data"]:
        try:
            host_id = CloudSettings.validate_cloud_id(row.get("id"))
        except ValueError:
            raise UniFiError("invalid_response", "Invalid Site Manager host ID.") from None
        if not host_id or not isinstance(row.get("type"), str):
            raise UniFiError("invalid_response", "Invalid Site Manager host record.")
        if type(row.get("isBlocked")) is not bool:
            raise UniFiError("invalid_response", "Missing or invalid Site Manager blocked state.")
        if row["type"] == "console" and not row["isBlocked"]:
            candidates.add(host_id)
    if len(candidates) != 1:
        raise UniFiError(
            "configuration",
            "No unique accessible console; use unifi_list_cloud_hosts and set UNIFI_CLOUD_HOST_ID.",
        )
    return settings.model_copy(update={"cloud_host_id": candidates.pop()})


def _run_network(name: str, args: Arguments, client: Client, *, restrict_site: bool) -> Record:
    network = Network(client)
    if restrict_site:
        site = client.settings.site_id
        if isinstance(args, SiteArguments) and args.site_id:
            if canonical_uuid(args.site_id) != site:
                raise UniFiError("site_scope", "Auto mode is restricted to its configured site.")
        inventory = network.sites(limit=100)
        matches = [row for row in inventory["data"] if row.get("id") == site]
        if len(matches) != 1:
            raise UniFiError(
                "site_scope", "Configured site could not be verified on this endpoint."
            )
        if name == "unifi_list_sites" and isinstance(args, PageArguments):
            data = matches if args.offset == 0 else []
            return {
                "data": data,
                "count": len(data),
                "total_count": 1,
                "offset": args.offset,
                "next_offset": None,
            }
    return execute(name, args, network)


def run_connection(name: str, args: Arguments, connection: Connection) -> Record:
    with Client(connection.primary) as client:
        if name in MANAGER_TOOLS:
            return manager_list(client, MANAGER_TOOLS[name])
        if isinstance(client.settings, CloudSettings) and not client.settings.cloud_host_id:
            client.settings = discover_cloud_host(client, client.settings)
        try:
            result = _run_network(name, args, client, restrict_site=connection.fallback is not None)
            if isinstance(connection.primary, CloudSettings):
                result["connection"] = "cloud"
            return result
        except UniFiError as exc:
            if connection.fallback is None or exc.code != "cloud_unavailable":
                raise
            deadline, calls = client.deadline, client.calls
    with Client(connection.fallback) as local:
        local.deadline, local.calls = deadline, calls
        result = _run_network(name, args, local, restrict_site=True)
        result["connection"] = "local"
        result["fallback_reason"] = "cloud_unavailable"
        return result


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


def make_handler(name: str, get_config: ConfigReader) -> Callable[..., str]:
    def handler(args: dict[str, Any], **kwargs: Any) -> str:
        try:
            parsed = TOOLS[name][1].model_validate(args)
            connection = profile_settings(get_config, manager=name in MANAGER_TOOLS)
            result = run_connection(name, parsed, connection)
            result = sanitize(result, connection.redactions)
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
