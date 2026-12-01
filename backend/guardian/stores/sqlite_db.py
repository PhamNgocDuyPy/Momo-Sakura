"""Optional SQLite persistence for the per-session stores (shield stats, risk memory, ledger).

Enabled by ``STORE_DB_PATH``. The stores keep their in-memory dicts as the read path and write
through to SQLite, so a backend restart keeps the Shield_Card counters, the 24 h Risk_Memory that
links Flow B to Flow A, and the 24 h ledger used for structuring (R5).

Privacy: Risk_Memory keys contain account numbers and domains. They are written as an HMAC
(``key_hmac``) so the database never holds an account number in clear; lookups hash the same way.
A write failure is logged and never breaks a check (the in-memory value still applies).
"""
from __future__ import annotations

import hashlib
import hmac
import sqlite3
import sys
import threading
from pathlib import Path
from typing import Any, Iterable

_SCHEMA = """
CREATE TABLE IF NOT EXISTS shield_stats (
  session_id TEXT PRIMARY KEY,
  checks INTEGER NOT NULL,
  allow INTEGER NOT NULL,
  soft INTEGER NOT NULL,
  hard INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS risk_memory (
  session_id TEXT NOT NULL,
  key_hmac TEXT NOT NULL,
  reason_code TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  PRIMARY KEY (session_id, key_hmac)
);
CREATE TABLE IF NOT EXISTS ledger (
  session_id TEXT NOT NULL,
  at TEXT NOT NULL,
  bin TEXT NOT NULL,
  account_hmac TEXT NOT NULL,
  amount INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ledger_session ON ledger (session_id, at);
"""


class StoreDB:
    def __init__(self, path: str | Path, secret: str) -> None:
        self._path = Path(path)
        self._path.parent.mkdir(parents=True, exist_ok=True)
        self._secret = secret.encode("utf-8")
        self._lock = threading.Lock()
        self._conn = sqlite3.connect(str(self._path), check_same_thread=False, isolation_level=None)
        self._conn.execute("PRAGMA journal_mode=WAL")
        self._conn.execute("PRAGMA synchronous=NORMAL")
        self._conn.executescript(_SCHEMA)
        self._degraded = False

    @property
    def health(self) -> str:
        return "degraded" if self._degraded else "ok"

    def hmac_key(self, value: str) -> str:
        return hmac.new(self._secret, value.encode("utf-8"), hashlib.sha256).hexdigest()

    def execute(self, sql: str, params: Iterable[Any] = ()) -> None:
        try:
            with self._lock:
                self._conn.execute(sql, tuple(params))
            self._degraded = False
        except sqlite3.Error as exc:
            self._degraded = True
            print(f"store write failed: {exc}", file=sys.stderr)

    def query(self, sql: str, params: Iterable[Any] = ()) -> list[tuple[Any, ...]]:
        try:
            with self._lock:
                return list(self._conn.execute(sql, tuple(params)).fetchall())
        except sqlite3.Error as exc:
            self._degraded = True
            print(f"store read failed: {exc}", file=sys.stderr)
            return []

    def close(self) -> None:
        with self._lock:
            self._conn.close()
