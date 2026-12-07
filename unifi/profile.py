"""Resolve UniFi settings from Hermes' active profile without ambient fallback."""

from collections.abc import Callable, Mapping
from importlib import import_module
from pathlib import Path
from typing import Any

from .config import Settings
from .exceptions import UniFiError

ConfigReader = Callable[[str, Any], Any]
OPTION_KEYS = ("site_id", "api_mode", "verify_ssl", "ca_bundle", "timeout", "include_addresses")
PROFILE_ENV_KEYS = ("UNIFI_HOST", "UNIFI_API_KEY", *(f"UNIFI_{key.upper()}" for key in OPTION_KEYS))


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
            raise UniFiError("profile_scope", "No active Hermes profile scope; UniFi request refused.")
        home = Path(constants.get_hermes_home()).resolve(strict=True)
        stamped = secrets.current_secret_scope_home()
        if stamped and Path(stamped).resolve(strict=True) != home:
            raise UniFiError(
                "profile_scope", "Hermes profile identity mismatch; UniFi request refused."
            )
        scoped = secrets.build_profile_secret_scope(home, process_home=False)
        return {name: scoped[name] for name in PROFILE_ENV_KEYS if name in scoped}
    except UniFiError:
        raise
    except Exception:
        raise UniFiError(
            "profile_scope", "Cannot resolve the active Hermes profile; UniFi request refused."
        ) from None


def profile_settings(get_config: ConfigReader) -> Settings:
    environ = profile_environment()
    config = {}
    for key in OPTION_KEYS:
        value = get_config(key, None)
        if value is not None:
            config[key] = value
    return Settings.load(config, environ=environ)
