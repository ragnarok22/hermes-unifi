"""Resolve UniFi settings from Hermes' active profile without ambient fallback."""

from collections.abc import Callable, Mapping
from importlib import import_module
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from .config import CloudSettings, Settings
from .exceptions import UniFiError

ConfigReader = Callable[[str, Any], Any]
OPTION_KEYS = ("site_id", "api_mode", "verify_ssl", "ca_bundle", "timeout", "include_addresses")
IDENTITY_KEYS = (
    "UNIFI_HOST",
    "UNIFI_API_KEY",
    "UNIFI_CLOUD_API_KEY",
    "UNIFI_CLOUD_HOST_ID",
    "UNIFI_CONNECTION_MODE",
)
PROFILE_ENV_KEYS = (*IDENTITY_KEYS, *(f"UNIFI_{key.upper()}" for key in OPTION_KEYS))


def profile_environment() -> Mapping[str, str]:
    """Use Hermes' profile-aware secret API, without launch-environment fallback.

    get_secret() permits process environment fallback in single-profile mode.
    Rebuild the profile-owned mapping with non-process-home template semantics
    even for the launch profile. Never read dotenv files ourselves or cache keys.
    """
    try:
        constants = import_module("hermes_constants")
        secrets = import_module("agent.secret_scope")
        override = constants.get_hermes_home_override()
        if secrets.serves_routed_profile() and not override:
            raise UniFiError(
                "profile_scope", "No active Hermes profile scope; UniFi request refused."
            )
        home = Path(constants.get_hermes_home()).resolve(strict=True)
        stamped = secrets.current_secret_scope_home()
        if stamped and Path(stamped).resolve(strict=True) != home:
            raise UniFiError(
                "profile_scope", "Hermes profile identity mismatch; UniFi request refused."
            )
        # Require an explicit pair in this profile's own dotenv, using Hermes'
        # parser. Reject shared managed overlays and indirect credential aliases.
        env_path = home / ".env"
        if env_path.resolve().parent != home:
            raise UniFiError("profile_scope", "Shared profile credentials are not supported.")
        owned = secrets.load_env_file(env_path)
        scoped = secrets.build_profile_secret_scope(home, process_home=False)
        for name in PROFILE_ENV_KEYS:
            value = owned.get(name)
            if (value is not None and "${" in value) or scoped.get(name) != value:
                raise UniFiError(
                    "configuration", "Shared or overridden UniFi profile settings refused."
                )
        return {name: owned[name] for name in PROFILE_ENV_KEYS if name in owned}
    except UniFiError:
        raise
    except Exception:
        raise UniFiError(
            "profile_scope", "Cannot resolve the active Hermes profile; UniFi request refused."
        ) from None


@dataclass(frozen=True)
class Connection:
    primary: Settings
    fallback: Settings | None = None
    redactions: tuple[str, ...] = field(default=(), repr=False)


def profile_settings(get_config: ConfigReader, *, manager: bool = False) -> Connection:
    environ = profile_environment()
    config = {}
    for key in OPTION_KEYS:
        value = get_config(key, None)
        if value is not None:
            config[key] = value
    mode = environ.get("UNIFI_CONNECTION_MODE", "local")
    if mode not in ("local", "cloud", "auto"):
        raise UniFiError("configuration", "UNIFI_CONNECTION_MODE must be local, cloud or auto.")
    if environ.get("UNIFI_API_KEY") and environ.get("UNIFI_API_KEY") == environ.get(
        "UNIFI_CLOUD_API_KEY"
    ):
        raise UniFiError("configuration", "Local and cloud API keys must be different.")
    redactions = tuple(
        environ[name] for name in ("UNIFI_API_KEY", "UNIFI_CLOUD_API_KEY") if environ.get(name)
    )
    if mode == "local":
        if manager:
            raise UniFiError("configuration", "Site Manager tools require cloud or auto mode.")
        return Connection(Settings.load(config, environ=environ), redactions=redactions)

    cloud = CloudSettings.load_cloud(config, environ)
    if manager:
        return Connection(cloud, redactions=redactions)
    if not cloud.cloud_host_id:
        raise UniFiError("configuration", "Set UNIFI_CLOUD_HOST_ID from unifi_list_cloud_hosts.")
    if mode == "cloud":
        return Connection(cloud, redactions=redactions)

    local = Settings.load(config, environ=environ)
    if (
        not cloud.site_id
        or local.site_id != cloud.site_id
        or not local.verify_ssl
    ):
        raise UniFiError(
            "configuration",
            "Auto mode requires an explicit common site UUID and verified local TLS.",
        )
    return Connection(cloud, local, redactions)
