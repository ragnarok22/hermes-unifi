"""Shared fixtures for native plugin and official API contract tests."""

import importlib.util
import sys
from pathlib import Path

import pytest

from unifi import client

ROOT = Path(__file__).resolve().parents[1]
MODULE_NAME = "hermes_unifi_test_plugin"


@pytest.fixture(autouse=True)
def no_pacing(monkeypatch):
    # Rate pacing is tested independently; do not sleep in HTTP contract tests.
    monkeypatch.setattr(client, "_pace", lambda _: None)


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
