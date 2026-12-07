"""Typed operations over fixed official Network API routes."""

from collections import Counter

from .client import Client
from .config import canonical_uuid
from .exceptions import UniFiError
from .models import Record, project


class Network:
    def __init__(self, client: Client) -> None:
        self.client = client

    def _project(self, kind: str, record: Record) -> Record:
        return project(kind, record, self.client.settings.include_addresses)

    def _list(self, route: str, kind: str, offset: int, limit: int) -> Record:
        page = self.client.collect(route, offset, limit)
        page["data"] = [self._project(kind, item) for item in page["data"]]
        return page

    def sites(self, offset: int = 0, limit: int = 25) -> Record:
        return self._list("sites", "sites", offset, limit)

    def resolve_site(self, requested: str | None) -> str:
        configured = self.client.settings.site_id
        if requested:
            requested = canonical_uuid(requested)
            if configured and configured != requested:
                raise UniFiError("site_scope", "This plugin is restricted to its configured site.")
            return requested
        if configured:
            return configured
        sites = self.sites(limit=2)
        if sites["total_count"] == 1 and len(sites["data"]) == 1:
            site_id = sites["data"][0].get("id")
            if isinstance(site_id, str):
                return canonical_uuid(site_id)
        raise UniFiError(
            "site_required", "Set a site UUID or choose one returned by unifi_list_sites."
        )

    def listing(self, site: str, kind: str, offset: int, limit: int) -> Record:
        route = {
            "devices": "devices",
            "clients": "clients",
            "networks": "networks",
            "wifi": "wifi/broadcasts",
        }[kind]
        return self._list(f"sites/{canonical_uuid(site)}/{route}", kind, offset, limit)

    def detail(self, site: str, kind: str, identifier: str) -> Record:
        site = canonical_uuid(site)
        identifier = canonical_uuid(identifier)
        routes = {
            "devices": f"sites/{site}/devices/{identifier}",
            "clients": f"sites/{site}/clients/{identifier}",
            "stats": f"sites/{site}/devices/{identifier}/statistics/latest",
        }
        return self._project(kind, self.client.get(routes[kind]))

    def status(self, site: str) -> Record:
        info = self._project("info", self.client.get("info"))
        devices = self.listing(site, "devices", 0, 100)
        clients = self.listing(site, "clients", 0, 1)
        states = Counter(str(item.get("state", "UNKNOWN")) for item in devices["data"])
        return {
            "site_id": site,
            "application": info,
            "device_count": devices["total_count"],
            "devices_sampled": devices["count"],
            "device_states_in_sample": dict(states),
            "device_states_complete": devices["next_offset"] is None,
            "connected_client_count": clients["total_count"],
            "firmware_updates_in_sample": sum(
                item.get("firmwareUpdatable") is True for item in devices["data"]
            ),
            "note": "Controller inventory snapshot; does not verify Internet connectivity.",
        }
