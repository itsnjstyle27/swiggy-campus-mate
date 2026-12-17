"""Runtime settings, read once from the environment (or backend/.env)."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BACKEND_DIR / "data"


def _load_dotenv() -> None:
    env = BACKEND_DIR / ".env"
    if not env.exists():
        return
    for line in env.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


_load_dotenv()


@dataclass(frozen=True)
class Settings:
    db_path: Path = Path(os.getenv("APP_DB_PATH", str(DATA_DIR / "league.db")))
    model_dir: Path = Path(os.getenv("APP_MODEL_DIR", str(DATA_DIR / "models")))
    # "simulated": our local server that mirrors Swiggy's MCP tool schemas.
    # "live": https://mcp.swiggy.com (needs a Builders Club sign-in via /api/mcp/oauth/start).
    mcp_mode: str = os.getenv("SWIGGY_MCP_MODE", "simulated")
    # Paid Backlog placements (Swiggy ad contracts; not exposed by the MCP). Comma-separated restaurant ids, live mode only.
    sponsored_ids: tuple[str, ...] = tuple(x.strip() for x in os.getenv("SWIGGY_SPONSORED_IDS", "").split(",") if x.strip())
    mcp_food_url: str = os.getenv("SWIGGY_MCP_FOOD_URL", "https://mcp.swiggy.com/food")
    mcp_dineout_url: str = os.getenv("SWIGGY_MCP_DINEOUT_URL", "https://mcp.swiggy.com/dineout")
    mcp_instamart_url: str = os.getenv("SWIGGY_MCP_INSTAMART_URL", "https://mcp.swiggy.com/im")
    mcp_auth_base: str = os.getenv("SWIGGY_MCP_AUTH_BASE", "https://mcp.swiggy.com")
    public_backend_url: str = os.getenv("PUBLIC_BACKEND_URL", "http://localhost:8000")
    # the simulator is called over loopback; 127.0.0.1 avoids slow IPv6 "localhost" lookups on Windows
    internal_backend_url: str = os.getenv("INTERNAL_BACKEND_URL", "http://127.0.0.1:8000")
    public_web_url: str = os.getenv("PUBLIC_WEB_URL", "http://localhost:3000")
    campus_name: str = os.getenv("CAMPUS_NAME", "Pilot Campus")
    campus_lat: float = float(os.getenv("CAMPUS_LAT", "12.9716"))
    campus_lng: float = float(os.getenv("CAMPUS_LNG", "77.5946"))
    claude_model: str = os.getenv("CLAUDE_MODEL", "claude-opus-5-5")
    seed: int = int(os.getenv("APP_SEED", "42"))


settings = Settings()
settings.db_path.parent.mkdir(parents=True, exist_ok=True)
settings.model_dir.mkdir(parents=True, exist_ok=True)
