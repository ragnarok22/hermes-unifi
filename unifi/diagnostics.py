"""Deterministic findings from available controller observations, not active probes."""

import math
from typing import Any

from .exceptions import UniFiError
from .models import Record
from .network import Network


def number(value: Any) -> float | None:
    if isinstance(value, (float, int)) and not isinstance(value, bool) and math.isfinite(value):
        return float(value)
    return None


def assess(device: Record, detail: Record, stats: Record) -> tuple[list[Record], list[str]]:
    findings: list[Record] = []
    missing: list[str] = []

    def add(code: str, severity: str, evidence: Record, suggestion: str) -> None:
        findings.append(
            {
                "device_id": device.get("id"),
                "device_name": device.get("name"),
                "code": code,
                "severity": severity,
                "evidence": evidence,
                "suggestion": suggestion,
            }
        )

    state = device.get("state")
    if not isinstance(state, str):
        missing.append("device_state")
    elif state != "ONLINE":
        add(
            "device_not_online", "warning", {"state": state}, "Check power and uplink connectivity."
        )
    firmware = device.get("firmwareUpdatable")
    if firmware is True:
        add("firmware_available", "info", {}, "Review release notes before scheduling an update.")
    elif firmware is not False:
        missing.append("firmware_update_status")

    for metric, threshold, code, suggestion in (
        ("cpuUtilizationPct", 85, "high_cpu", "Check whether high CPU persists under normal load."),
        ("memoryUtilizationPct", 90, "high_memory", "Review trends and recent workload changes."),
    ):
        value = number(stats.get(metric))
        if value is None or not 0 <= value <= 100:
            missing.append(metric)
        elif value >= threshold:
            add(code, "warning", {metric: value, "threshold": threshold}, suggestion)

    uptime = number(stats.get("uptimeSec"))
    if uptime is None or uptime < 0:
        missing.append("uptimeSec")
    elif uptime < 3600:
        add(
            "recent_start",
            "info",
            {"uptimeSec": uptime},
            "Check whether the recent boot was expected.",
        )

    radios = stats.get("radios", [])
    valid_retries = False
    for radio in radios:
        retries = number(radio.get("txRetriesPct"))
        if retries is not None and 0 <= retries <= 100:
            valid_retries = True
            if retries >= 30:
                add(
                    "high_wifi_retries",
                    "warning",
                    {"txRetriesPct": retries, "frequencyGHz": radio.get("frequencyGHz")},
                    "Review RF conditions and client distribution; retries alone do not prove interference.",
                )
    if not valid_retries:
        missing.append("radio_retry_metrics")

    ports = detail.get("ports", [])
    valid_ports = False
    for port in ports:
        speed = number(port.get("speedMbps"))
        maximum = number(port.get("maxSpeedMbps"))
        if port.get("state") == "UP" and speed is not None and maximum is not None and speed > 0:
            valid_ports = True
            if speed < maximum:
                add(
                    "link_below_port_capability",
                    "info",
                    {"port": port.get("idx"), "speedMbps": speed, "maxSpeedMbps": maximum},
                    "Compare with the peer's supported speed and expected cable/link capacity.",
                )
    if not valid_ports:
        missing.append("active_port_speed_metrics")
    if detail.get("interfaces_truncated"):
        missing.append("additional_interfaces")
    return findings, missing


def diagnose(network: Network, site: str, offset: int, max_devices: int) -> Record:
    inventory = network.listing(site, "devices", offset, max_devices)
    findings: list[Record] = []
    coverage: list[Record] = []
    for device in inventory["data"]:
        identifier = device.get("id")
        detail: Record = {}
        stats: Record = {}
        errors: list[Record] = []
        if not isinstance(identifier, str):
            errors.append({"code": "invalid_response", "message": "Device UUID was missing."})
        elif device.get("state") == "ONLINE":
            for resource in ("devices", "stats"):
                try:
                    data = network.detail(site, resource, identifier)
                    if resource == "devices":
                        detail = data
                    else:
                        stats = data
                except UniFiError as exc:
                    # Authentication, rate-limit and deadline errors must stop the operation.
                    if exc.code in (
                        "unauthorized",
                        "forbidden",
                        "rate_limited",
                        "deadline",
                        "cloud_unavailable",
                    ):
                        raise
                    errors.append({"resource": resource, **exc.as_dict()})
        observations, missing = assess(device, detail, stats)
        findings.extend(observations)
        coverage.append({"device_id": identifier, "unavailable_checks": missing, "errors": errors})
    return {
        "site_id": site,
        "total_devices": inventory["total_count"],
        "devices_examined": inventory["count"],
        "next_offset": inventory["next_offset"],
        "findings": findings[:100],
        "findings_truncated": len(findings) > 100,
        "coverage": coverage,
        "limitations": [
            "Point-in-time heuristic observations, not a health guarantee.",
            "No Internet reachability, client RSSI, or active RF interference tests.",
            "Unavailable metrics are not treated as healthy.",
        ],
    }
