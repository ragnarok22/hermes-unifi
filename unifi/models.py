"""Validate pagination and project only documented, non-secret fields."""

import math
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from .exceptions import UniFiError

Record = dict[str, Any]


class Page(BaseModel):
    model_config = ConfigDict(strict=True, extra="ignore", hide_input_in_errors=True)

    offset: int = Field(ge=0)
    limit: int = Field(ge=0)
    count: int = Field(ge=0)
    totalCount: int = Field(ge=0)  # noqa: N815
    data: list[Record]

    def verify(self, offset: int, limit: int) -> None:
        if (
            self.offset != offset
            or self.count != len(self.data)
            or self.count > limit
            or (self.count > 0 and offset + self.count > self.totalCount)
            or (self.count == 0 and offset < self.totalCount)
        ):
            raise UniFiError("invalid_response", "Controller returned inconsistent pagination.")


def scalar(value: Any) -> bool:
    return (
        value is None
        or isinstance(value, (str, bool, int))
        or (isinstance(value, float) and math.isfinite(value))
    )


def select(record: Any, fields: str) -> Record:
    if not isinstance(record, dict):
        return {}
    return {key: record[key] for key in fields.split() if key in record and scalar(record[key])}


def children(record: Any, key: str, fields: str) -> list[Record]:
    if not isinstance(record, dict) or not isinstance(record.get(key), list):
        return []
    return [select(item, fields) for item in record[key][:128] if isinstance(item, dict)]


def project(kind: str, record: Record, include_addresses: bool = False) -> Record:
    fields = {
        "info": "applicationVersion",
        "sites": "id name internalReference",
        "devices": "id name model state supported firmwareVersion firmwareUpdatable adoptedAt provisionedAt",
        "clients": "id name type connectedAt",
        "networks": "id name enabled default vlanId management",
        "wifi": "id name enabled type hideName",
        "stats": (
            "uptimeSec cpuUtilizationPct memoryUtilizationPct loadAverage1Min "
            "loadAverage5Min loadAverage15Min lastHeartbeatAt nextHeartbeatAt"
        ),
    }[kind]
    if include_addresses and kind in ("devices", "clients"):
        fields += " ipAddress macAddress"
    result = select(record, fields)
    if kind == "devices":
        result["uplink"] = select(record.get("uplink"), "deviceId")
        features = record.get("features")
        if isinstance(features, list):
            result["features"] = [x for x in features[:32] if isinstance(x, str)]
        interfaces = record.get("interfaces")
        if isinstance(interfaces, dict):
            result["ports"] = children(
                interfaces, "ports", "idx connector state speedMbps maxSpeedMbps"
            )
            result["radios"] = children(
                interfaces, "radios", "channel channelWidthMHz frequencyGHz wlanStandard"
            )
            result["interfaces_truncated"] = any(
                isinstance(interfaces.get(key), list) and len(interfaces[key]) > 128
                for key in ("ports", "radios")
            )
    elif kind == "clients":
        result["access"] = select(record.get("access"), "type authorized")
        result["uplink"] = select(record.get("uplink"), "deviceId")
    elif kind == "wifi":
        result["security"] = select(record.get("securityConfiguration"), "type")
        result["network"] = select(record.get("network"), "type networkId")
    elif kind == "stats":
        result["uplink"] = select(record.get("uplink"), "rxRateBps txRateBps")
        result["radios"] = children(record.get("interfaces"), "radios", "frequencyGHz txRetriesPct")
    return result


def sanitize(value: Any, secret: str | tuple[str, ...]) -> Any:
    """Never echo the credential; bound untrusted labels and discard controls."""
    if isinstance(value, str):
        safe = value
        secrets = (secret,) if isinstance(secret, str) else secret
        for key in sorted(secrets, key=len, reverse=True):
            if key:
                safe = safe.replace(key, "[redacted]")
        return "".join(c for c in safe if c.isprintable())[:256]
    if isinstance(value, dict):
        return {sanitize(k, secret): sanitize(v, secret) for k, v in value.items()}
    if isinstance(value, list):
        return [sanitize(v, secret) for v in value]
    return value
