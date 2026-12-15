"""Shared fixtures for native plugin and official API contract tests."""

import importlib.util
import sys
from contextvars import ContextVar
from pathlib import Path
from types import ModuleType, SimpleNamespace

import pytest

from unifi import client

ROOT = Path(__file__).resolve().parents[1]
MODULE_NAME = "hermes_unifi_test_plugin"


@pytest.fixture(autouse=True)
def no_pacing(monkeypatch):
    # Rate pacing is tested independently; do not sleep in HTTP contract tests.
    monkeypatch.setattr(client, "_pace", lambda *args: None)


@pytest.fixture
def plugin(monkeypatch):
    spec = importlib.util.spec_from_file_location(
        MODULE_NAME, ROOT / "__init__.py", submodule_search_locations=[str(ROOT)]
    )
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    monkeypatch.setitem(sys.modules, MODULE_NAME, module)
    spec.loader.exec_module(module)
    return module


@pytest.fixture
def profile_runtime(monkeypatch, tmp_path):
    """A context-local mock of the public Hermes runtime contract."""
    claudio = tmp_path / "claudio"
    hephaestus = tmp_path / "hephaestus"
    claudio.mkdir()
    hephaestus.mkdir()
    active = ContextVar("active_profile", default=claudio)
    override = ContextVar("profile_override_present", default=True)
    stamp = ContextVar("secret_scope_home", default=None)
    routed = ContextVar("routed_profile", default=True)
    profiles = {claudio: {}, hephaestus: {}}
    managed = {}
    constants = ModuleType("hermes_constants")
    setattr(constants, "get_hermes_home", active.get)
    setattr(constants, "get_env_path", lambda: active.get() / ".env")
    setattr(
        constants, "get_hermes_home_override", lambda: str(active.get()) if override.get() else None
    )
    secrets = ModuleType("agent.secret_scope")
    setattr(secrets, "serves_routed_profile", routed.get)
    setattr(secrets, "current_secret_scope_home", stamp.get)

    def build_profile_secret_scope(home, *, process_home=None):
        assert process_home is False
        return {**profiles[home], **managed}

    setattr(secrets, "build_profile_secret_scope", build_profile_secret_scope)
    setattr(secrets, "current_secret_scope", lambda: profiles[active.get()])
    setattr(secrets, "get_secret", lambda name: profiles[active.get()].get(name))
    config = SimpleNamespace(
        managed_scope=SimpleNamespace(is_env_managed=managed.__contains__),
        get_env_value_prefer_dotenv=lambda name: profiles[active.get()].get(name),
    )
    monkeypatch.setitem(sys.modules, "hermes_cli.config", config)
    monkeypatch.setitem(sys.modules, "hermes_constants", constants)
    monkeypatch.setitem(sys.modules, "agent.secret_scope", secrets)
    return SimpleNamespace(
        active=active,
        override=override,
        stamp=stamp,
        routed=routed,
        profiles=profiles,
        managed=managed,
        claudio=claudio,
        hephaestus=hephaestus,
    )
