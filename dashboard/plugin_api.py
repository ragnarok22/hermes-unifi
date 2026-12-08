"""Hermes-authenticated, profile-aware read-only Desktop API."""

import importlib.util
import sys
from hashlib import sha256
from importlib import import_module
from pathlib import Path

# Hermes loads dashboard APIs independently from the agent plugin package.
# Use an installation-specific namespace rather than a global 'unifi' import.
root = Path(__file__).resolve().parents[1]
package = "_hermes_unifi_desktop_" + sha256(str(root).encode()).hexdigest()[:24]
if package not in sys.modules:
    spec = importlib.util.spec_from_file_location(
        package, root / "__init__.py", submodule_search_locations=[str(root)]
    )
    if spec is None or spec.loader is None:
        raise ImportError("Unable to load Hermes UniFi")
    module = importlib.util.module_from_spec(spec)
    sys.modules[package] = module
    try:
        spec.loader.exec_module(module)
    except Exception:
        sys.modules.pop(package, None)
        raise

read_view = import_module(f"{package}.unifi.desktop").read_view
# FastAPI is provided by the optional Hermes dashboard runtime, not headless tools.
router = import_module("fastapi").APIRouter()
JSONResponse = import_module("fastapi.responses").JSONResponse


@router.get("/view/{view}")
def view(
    view: str,
    profile: str,
    site_id: str | None = None,
    offset: int = 0,
    identifier: str | None = None,
):
    # A synchronous FastAPI handler runs off the gateway event loop.
    result = read_view(view, profile, site_id, offset, identifier)
    return JSONResponse(result, headers={"Cache-Control": "no-store"})
