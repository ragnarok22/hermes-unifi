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
    from .schemas import TOOLS, schema
    from .tools import make_handler

    for name in TOOLS:
        ctx.register_tool(
            name=name,
            toolset="unifi",
            schema=schema(name),
            handler=make_handler(name, ctx.get_config),
        )
    ctx.register_skill(
        "network-troubleshooting",
        Path(__file__).parent.parent / "skills" / "network-troubleshooting" / "SKILL.md",
    )
