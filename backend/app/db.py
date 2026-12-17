"""SQLite data store: students, League facts and rewards, mess menus, Tiffin plans, wallet, MCP log."""
from __future__ import annotations

import json
import sqlite3
import threading
from contextlib import contextmanager
from typing import Any, Iterator

from .config import settings

SCHEMA = """
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- Swiggy MCP results kept across restarts: served fresh within their TTL, and as a fallback when Swiggy is busy.
CREATE TABLE IF NOT EXISTS mcp_cache (key TEXT PRIMARY KEY, saved_at REAL NOT NULL, data TEXT NOT NULL);

-- Where students live and where the rider drops. Only kind = 'hostel' has a mess.
CREATE TABLE IF NOT EXISTS hostels (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, gate TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'hostel',   -- hostel | pg | day
  residents INTEGER NOT NULL, in_programme INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT,
  hostel_id TEXT NOT NULL REFERENCES hostels(id),
  verified INTEGER NOT NULL DEFAULT 0,
  is_demo INTEGER NOT NULL DEFAULT 0,
  veg INTEGER NOT NULL DEFAULT 0,
  budget_max INTEGER NOT NULL DEFAULT 149,
  dislikes TEXT NOT NULL DEFAULT '[]',
  cuisines TEXT NOT NULL DEFAULT '[]',
  skip_propensity REAL NOT NULL DEFAULT 0.15,
  partner_id TEXT,
  partner_since TEXT,
  enrolled_week TEXT,
  orders_last_month INTEGER NOT NULL DEFAULT 2,
  onboarded INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL REFERENCES students(id),
  placed_at TEXT NOT NULL,
  restaurant_id TEXT NOT NULL,
  restaurant_name TEXT NOT NULL,
  amount_rs REAL NOT NULL,
  items TEXT NOT NULL DEFAULT '[]',
  purpose TEXT NOT NULL DEFAULT 'regular',  -- regular | backlog
  coupon_rs REAL NOT NULL DEFAULT 0,        -- League coupon used on this order
  paid_rs REAL,                             -- the whole bill, after the coupon
  simulated INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS ix_orders_student ON orders(student_id, placed_at);

CREATE TABLE IF NOT EXISTS proxies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  week_start TEXT NOT NULL,
  borrower_id TEXT NOT NULL, lender_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(week_start, borrower_id)
);

CREATE TABLE IF NOT EXISTS backlogs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL,
  saves_week TEXT NOT NULL,
  method TEXT NOT NULL,          -- new_restaurant | referral
  ref TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(student_id, saves_week)
);

CREATE TABLE IF NOT EXISTS referrals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  referrer_id TEXT NOT NULL, friend_name TEXT NOT NULL, friend_email TEXT NOT NULL,
  friend_student_id TEXT, saves_week TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'invited',   -- invited | ordered
  created_at TEXT NOT NULL
);

-- Every League reward. `key` names the moment that earned it, so recomputing a streak never pays twice.
CREATE TABLE IF NOT EXISTS rewards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL,
  key TEXT NOT NULL,             -- streak:<week> | badge:<badge> | run:<start>:<days>
  kind TEXT NOT NULL,            -- streak | badge | run
  badge TEXT, title TEXT NOT NULL, label TEXT NOT NULL,
  value_rs INTEGER NOT NULL,
  channel TEXT NOT NULL,         -- food | food_free | instamart | dineout | gift
  code TEXT NOT NULL, granted_at TEXT NOT NULL, seen INTEGER NOT NULL DEFAULT 0,
  used_at TEXT, used_order_id INTEGER,
  UNIQUE(student_id, key)
);

CREATE TABLE IF NOT EXISTS mess_menus (
  hostel_id TEXT NOT NULL, week_start TEXT NOT NULL,
  day INTEGER NOT NULL, meal TEXT NOT NULL,
  dishes TEXT NOT NULL,
  updated_by TEXT, updated_at TEXT,
  PRIMARY KEY (hostel_id, week_start, day, meal)
);

CREATE TABLE IF NOT EXISTS menu_edits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hostel_id TEXT NOT NULL, week_start TEXT NOT NULL, day INTEGER NOT NULL, meal TEXT NOT NULL,
  before TEXT NOT NULL, after TEXT NOT NULL, edited_by TEXT NOT NULL, edited_at TEXT NOT NULL, source TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dish_ratings (
  hostel_id TEXT NOT NULL, dish TEXT NOT NULL,
  n INTEGER NOT NULL, mean REAL NOT NULL,
  PRIMARY KEY (hostel_id, dish)
);

-- One booking: a Full Tiffin plan, or a set of Meal Leave replacements booked together.
CREATE TABLE IF NOT EXISTS tiffin_plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL,
  mode TEXT NOT NULL,            -- full | leave
  period TEXT,                   -- week | month (full only)
  restaurant_id TEXT, restaurant_name TEXT,
  starts TEXT NOT NULL, ends TEXT NOT NULL,
  meals INTEGER NOT NULL, rate_rs REAL, total_rs REAL NOT NULL, badge_pct INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_tiffin_plans_student ON tiffin_plans(student_id, ends);

CREATE TABLE IF NOT EXISTS plan_meals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plan_id INTEGER NOT NULL REFERENCES tiffin_plans(id),
  student_id TEXT NOT NULL,
  mode TEXT NOT NULL,            -- full | leave
  instead_of TEXT NOT NULL DEFAULT '[]',  -- leave: the mess dishes this meal replaces
  meal_date TEXT NOT NULL, meal TEXT NOT NULL, slot TEXT NOT NULL,
  restaurant_id TEXT NOT NULL, restaurant_name TEXT NOT NULL,
  item_id TEXT NOT NULL, item_name TEXT NOT NULL, is_veg INTEGER NOT NULL,
  menu_price REAL NOT NULL, price_rs REAL NOT NULL, badge_pct INTEGER NOT NULL,
  skipped INTEGER NOT NULL DEFAULT 0,
  rating INTEGER,
  reasons TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  UNIQUE(student_id, meal_date, meal)
);
CREATE INDEX IF NOT EXISTS ix_plan_meals_date ON plan_meals(meal_date, slot);

CREATE TABLE IF NOT EXISTS wallet_topups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL, amount_rs REAL NOT NULL, created_at TEXT NOT NULL, note TEXT
);

CREATE TABLE IF NOT EXISTS mcp_calls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL, mode TEXT NOT NULL, server TEXT NOT NULL, tool TEXT NOT NULL,
  args TEXT NOT NULL, ok INTEGER NOT NULL, ms INTEGER NOT NULL, summary TEXT
);

CREATE TABLE IF NOT EXISTS oauth_tokens (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  access_token TEXT, refresh_token TEXT, expires_at TEXT, client_id TEXT
);
"""

_lock = threading.RLock()
_conn: sqlite3.Connection | None = None
_snapshot: sqlite3.Connection | None = None


def connect() -> sqlite3.Connection:
    global _conn
    with _lock:
        if _conn is None:
            _conn = sqlite3.connect(settings.db_path, check_same_thread=False, isolation_level=None)
            _conn.row_factory = sqlite3.Row
            _conn.executescript(SCHEMA)
            if "paid_rs" not in {r[1] for r in _conn.execute("PRAGMA table_info(orders)")}:
                _conn.execute("ALTER TABLE orders ADD COLUMN paid_rs REAL")   # databases made before this column
        return _conn


def reset_connection() -> None:
    global _conn
    with _lock:
        if _conn is not None:
            _conn.close()
        _conn = None


def take_snapshot() -> None:
    """Keep a copy of the fresh demo campus in memory, so a reset takes milliseconds instead of seconds."""
    global _snapshot
    with _lock:
        _snapshot = sqlite3.connect(":memory:", check_same_thread=False)
        connect().backup(_snapshot)


def restore_snapshot() -> bool:
    with _lock:
        if _snapshot is None:
            return False
        _snapshot.backup(connect())
        return True


@contextmanager
def tx() -> Iterator[sqlite3.Connection]:
    """One write transaction. SQLite + a process lock keeps writes serial."""
    conn = connect()
    with _lock:
        conn.execute("BEGIN IMMEDIATE")
        try:
            yield conn
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise


def q(sql: str, params: tuple | dict = ()) -> list[dict[str, Any]]:
    with _lock:
        return [dict(r) for r in connect().execute(sql, params).fetchall()]


def one(sql: str, params: tuple | dict = ()) -> dict[str, Any] | None:
    rows = q(sql, params)
    return rows[0] if rows else None


def kv_get(key: str, default: Any = None) -> Any:
    row = one("SELECT value FROM kv WHERE key = ?", (key,))
    return json.loads(row["value"]) if row else default


def kv_set(key: str, value: Any, conn: sqlite3.Connection | None = None) -> None:
    sql = "INSERT INTO kv(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    if conn is not None:
        conn.execute(sql, (key, json.dumps(value)))
    else:
        with _lock:
            connect().execute(sql, (key, json.dumps(value)))
