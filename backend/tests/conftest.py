"""Point the app at a throwaway database before any app module is imported, and force the simulated Swiggy MCP."""
import os
import tempfile

_tmp = tempfile.mkdtemp(prefix="campus-league-tests-")
os.environ["APP_DB_PATH"] = os.path.join(_tmp, "app.db")
os.environ["SWIGGY_MCP_MODE"] = "simulated"

import pytest  # noqa: E402
from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402


class Spy:
    """Wraps the Food MCP client and records each tool call."""

    def __init__(self, inner):
        self.inner, self.calls = inner, []

    def __getattr__(self, name):
        return getattr(self.inner, name)

    def call(self, tool: str, args: dict) -> dict:
        self.calls.append((tool, args))
        return self.inner.call(tool, args)

    def tools(self) -> list[str]:
        return [t for t, _ in self.calls]


@pytest.fixture()
def food():
    """A fresh demo campus (Tuesday 6 pm) with the Food MCP simulator in process. Yields the call recorder."""
    from app import db, seed
    from app.mcp import client as mcp
    from app.mcp.simulator import router
    from app.services import swiggy, tiffin

    db.connect()
    seed.seed(force=True)
    sim = FastAPI()
    sim.include_router(router)
    spy = Spy(mcp.McpClient("food", "http://testserver/mcp-sim/food", mode="simulated", http=TestClient(sim)))
    mcp._clients["simulated:food"] = spy
    swiggy.clear_cache()
    tiffin._offered.clear()
    yield spy
    mcp._clients.pop("simulated:food", None)
