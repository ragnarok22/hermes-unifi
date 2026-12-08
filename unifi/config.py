"""Administrator-owned configuration. No tool arguments can change it."""

import re
import ssl
from collections.abc import Mapping
from typing import Any, Literal
from urllib.parse import urlsplit
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, SecretStr, ValidationError, field_validator

from .exceptions import UniFiError


def canonical_uuid(value: str) -> str:
    try:
        if len(value) != 36:
            raise ValueError
        return str(UUID(value))
    except (ValueError, AttributeError, TypeError):
        raise UniFiError("invalid_id", "Use a UUID returned by a UniFi list tool.") from None


class Settings(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True, hide_input_in_errors=True)

    host: str
    api_key: SecretStr
    site_id: str | None = None
    api_mode: Literal["console", "standalone"] = "console"
    verify_ssl: bool = True
    ca_bundle: str | None = None
    timeout: float = Field(default=10, ge=1, le=20)
    include_addresses: bool = False

    @field_validator("host")
    @classmethod
    def validate_host(cls, value: str) -> str:
        if len(value) > 512 or re.search(r"[\s\\%?#]", value):
            raise ValueError("Expected an HTTPS origin")
        parts = urlsplit(value)
        if (
            parts.scheme != "https"
            or not parts.hostname
            or parts.username is not None
            or parts.password is not None
            or parts.path not in ("", "/")
            or parts.query
            or parts.fragment
        ):
            raise ValueError("Expected an HTTPS origin without a path or credentials")
        _ = parts.port
        if parts.hostname.lower().rstrip(".") in {"api.ui.com", "unifi.ui.com"}:
            raise ValueError("Use a local Network integration origin, not Site Manager")
        if not re.fullmatch(r"[A-Za-z0-9.:-]+", parts.hostname):
            raise ValueError("Invalid hostname")
        return f"https://{parts.netloc}"

    @field_validator("api_key")
    @classmethod
    def validate_key(cls, value: SecretStr) -> SecretStr:
        key = value.get_secret_value()
        if not key or len(key) > 4096 or any(not 33 <= ord(c) <= 126 for c in key):
            raise ValueError("Expected a non-empty API key without whitespace")
        return value

    @field_validator("site_id", mode="before")
    @classmethod
    def validate_site(cls, value: Any) -> str | None:
        if value in (None, ""):
            return None
        if not isinstance(value, str):
            raise ValueError("Expected a site UUID")
        try:
            return canonical_uuid(value)
        except UniFiError:
            raise ValueError("Expected a site UUID") from None

    @field_validator("ca_bundle", mode="before")
    @classmethod
    def empty_ca(cls, value: Any) -> Any:
        return None if value == "" else value

    @property
    def prefix(self) -> str:
        if self.api_mode == "console":
            return "/proxy/network/integration/v1/"
        return "/integration/v1/"

    def ssl_context(self) -> ssl.SSLContext | bool:
        if not self.verify_ssl:
            if self.ca_bundle:
                raise UniFiError("configuration", "Do not combine a CA bundle with disabled TLS.")
            return False
        try:
            return ssl.create_default_context(cafile=self.ca_bundle)
        except (OSError, ValueError):
            raise UniFiError(
                "configuration", "Unable to load the configured TLS CA bundle."
            ) from None

    @classmethod
    def load(
        cls,
        config: Mapping[str, Any] | None = None,
        environ: Mapping[str, str] | None = None,
    ) -> "Settings":
        env = {} if environ is None else environ
        values = dict(config or {})
        # Require both values from the active profile's secret mapping.
        values.pop("api_key", None)
        values.pop("host", None)
        values["api_key"] = env.get("UNIFI_API_KEY", "")
        for field in (
            "host",
            "site_id",
            "api_mode",
            "verify_ssl",
            "ca_bundle",
            "timeout",
            "include_addresses",
        ):
            name = f"UNIFI_{field.upper()}"
            if name in env:
                values[field] = env[name]
        try:
            return cls.model_validate(values)
        except (ValidationError, ValueError):
            raise UniFiError(
                "configuration",
                "Invalid or missing UniFi configuration in the active profile. Check UNIFI_HOST, UNIFI_API_KEY, site UUID and TLS settings.",
            ) from None


class CloudSettings(Settings):
    """Fixed Ubiquiti cloud origin; never accepts local TLS overrides."""

    cloud_host_id: str | None = None
    host: str = "https://api.ui.com"

    @field_validator("host")
    @classmethod
    def validate_host(cls, value: str) -> str:
        if value != "https://api.ui.com":
            raise ValueError("Cloud origin is fixed")
        return value

    @field_validator("cloud_host_id", mode="before")
    @classmethod
    def validate_cloud_id(cls, value: Any) -> str | None:
        if value in (None, ""):
            return None
        if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9_:-]{1,200}", value):
            raise ValueError("Invalid cloud host ID")
        return value

    @property
    def prefix(self) -> str:
        return "/v1/"

    def ssl_context(self) -> ssl.SSLContext:
        return ssl.create_default_context()

    @classmethod
    def load_cloud(
        cls, config: Mapping[str, Any], env: Mapping[str, str]
    ) -> "CloudSettings":
        values = {
            "api_key": env.get("UNIFI_CLOUD_API_KEY", ""),
            "cloud_host_id": env.get("UNIFI_CLOUD_HOST_ID"),
            **{k: v for k, v in config.items() if k in ("site_id", "timeout", "include_addresses")},
        }
        for field in ("site_id", "timeout", "include_addresses"):
            name = f"UNIFI_{field.upper()}"
            if name in env:
                values[field] = env[name]
        try:
            return cls.model_validate(values)
        except (ValidationError, ValueError):
            raise UniFiError(
                "configuration", "Invalid or missing cloud credentials or configuration."
            ) from None
