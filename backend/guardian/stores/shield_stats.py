"""Per-session counters of Flow A verdicts, shown on the dashboard Shield_Card."""
from __future__ import annotations

import threading

from guardian.schemas.enums import DecisionTier
from guardian.stores.sqlite_db import StoreDB

_KEYS = ("ALLOW", "SOFT_FRICTION", "HARD_HOLD")


class ShieldStats:
    def __init__(self, db: StoreDB | None = None) -> None:
        self._lock = threading.Lock()
        self._db = db
        self._counts: dict[str, dict[str, int]] = {}
        if db is not None:
            for sid, checks, allow, soft, hard in db.query(
                "SELECT session_id, checks, allow, soft, hard FROM shield_stats"
            ):
                self._counts[sid] = {
                    "checks": checks,
                    "ALLOW": allow,
                    "SOFT_FRICTION": soft,
                    "HARD_HOLD": hard,
                }

    def record(self, session_id: str, tier: DecisionTier) -> None:
        with self._lock:
            bucket = self._counts.setdefault(session_id, dict.fromkeys(("checks", *_KEYS), 0))
            bucket["checks"] += 1
            if tier.name in _KEYS:
                bucket[tier.name] += 1
            snapshot = dict(bucket)
        if self._db is not None:
            self._db.execute(
                "INSERT INTO shield_stats (session_id, checks, allow, soft, hard) VALUES (?, ?, ?, ?, ?) "
                "ON CONFLICT(session_id) DO UPDATE SET checks=excluded.checks, allow=excluded.allow, "
                "soft=excluded.soft, hard=excluded.hard",
                (
                    session_id,
                    snapshot["checks"],
                    snapshot["ALLOW"],
                    snapshot["SOFT_FRICTION"],
                    snapshot["HARD_HOLD"],
                ),
            )

    def get(self, session_id: str) -> dict[str, int]:
        with self._lock:
            return dict(self._counts.get(session_id) or dict.fromkeys(("checks", *_KEYS), 0))
