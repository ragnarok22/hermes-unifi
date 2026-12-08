"""Typed Hermes tool registration. Registration performs no network requests."""

from collections.abc import Callable
from pathlib import Path
from typing import Any, Protocol


class PluginContext(Protocol):
    def get_config(self, key: str, default: Any = None) -> Any: ...

    def register_tool(
        self, *, name: str, toolset: str, schema: dict[str, Any], handler: Callable[..., str]
    ) -> Any: ...

    def register_skill(self, name: str, path: Path) -> Any: ...


def register(ctx: PluginContext) -> None:
    from .desktop import read_view_rpc
    from .schemas import TOOLS, schema
    from .tools import make_handler

    for name in TOOLS:
        ctx.register_tool(
            name=name,
            toolset="unifi",
            schema=schema(name),
            handler=make_handler(name, ctx.get_config),
        )
    # Desktop uses the native profile-routed RPC; old/test contexts remain headless.
    register_rpc = getattr(ctx, "register_rpc", None)
    if callable(register_rpc):
        register_rpc("desktop.view", read_view_rpc)
    ctx.register_skill(
        "network-troubleshooting",
        Path(__file__).parent.parent / "skills" / "network-troubleshooting" / "SKILL.md",
    )
