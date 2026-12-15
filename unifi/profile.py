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
    """Read only UniFi names owned by the current Hermes profile."""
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
        if constants.get_env_path().resolve().parent != home:
            raise UniFiError("profile_scope", "Shared profile credentials are not supported.")

        # Hermes can fall back to the process environment for a missing name.
        # Only ask for names present in this home's scope, never a managed override.
        config = import_module("hermes_cli.config")
        scoped = secrets.build_profile_secret_scope(home, process_home=False)
        expected = {name: scoped[name] for name in PROFILE_ENV_KEYS if name in scoped}
        if any(config.managed_scope.is_env_managed(name) for name in expected):
            raise UniFiError("configuration", "Shared UniFi profile settings refused.")

        # Desktop RPC can supply just the active home. Bind that home's scope
        # for this synchronous read only. Never replace an existing binding.
        bound = secrets.current_secret_scope()
        if bound is not None:
            if not expected.keys() <= bound.keys():
                raise UniFiError("profile_scope", "Incomplete UniFi profile scope.")
            return _read_settings(secrets.get_secret, config.get_env_value_prefer_dotenv, expected)

        token = secrets.set_secret_scope(expected, profile_home=str(home))
        try:
            return _read_settings(secrets.get_secret, config.get_env_value_prefer_dotenv, expected)
        finally:
            secrets.reset_secret_scope(token)
    except UniFiError:
        raise
    except Exception:
        raise UniFiError(
            "profile_scope", "Cannot resolve the active Hermes profile; UniFi request refused."
        ) from None


def _read_settings(
    get_secret: Callable[[str], str | None],
    get_setting: Callable[[str], str | None],
    expected: Mapping[str, str],
) -> dict[str, str]:
    result = {}
    for name, scoped in expected.items():
        value = get_secret(name)
        # Hermes can expand aliases before get_secret sees them. Compare each
        # resolved value with its literal setting through the Hermes config API.
        if value is None or "${" in value or value != scoped or get_setting(name) != value:
            raise UniFiError("configuration", "Invalid or stale UniFi profile settings.")
        result[name] = value
    return result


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
    if mode == "cloud":
        return Connection(cloud, redactions=redactions)
    if not cloud.cloud_host_id:
        raise UniFiError("configuration", "Auto mode requires an explicit UNIFI_CLOUD_HOST_ID.")

    local = Settings.load(config, environ=environ)
    if not cloud.site_id or local.site_id != cloud.site_id or not local.verify_ssl:
        raise UniFiError(
            "configuration",
            "Auto mode requires an explicit common site UUID and verified local TLS.",
        )
    return Connection(cloud, local, redactions)
