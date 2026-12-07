"""Native directory-plugin adapter for Hermes' dynamic module namespace."""

from __future__ import annotations

from importlib import import_module
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from unifi.registration import PluginContext


def register(ctx: PluginContext) -> None:
    # Hermes assigns a runtime package name to directory plugins. Resolve our
    # typed implementation inside that namespace, not a global unifi package.
    registration = import_module(".unifi.registration", package=__package__)
    registration.register(ctx)
