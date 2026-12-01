"""Risk_Memory: per-session in-memory store written by Flow B (HARD) and read by Flow A."""

from __future__ import annotations

import threading
from dataclasses import dataclass
from datetime import datetime, timedelta

from guardian.providers.clock import Clock, SystemClock
from guardian.reason_codes import REGISTRY
from guardian.stores.sqlite_db import StoreDB


@dataclass(frozen=True)
class RiskMemoryEntry:
    key: str
    reason_code: str
    created_at: datetime
    expires_at: datetime


def account_key(bin_code: str | None, digits: str) -> str:
    """Key for an account; ``acct:*:{digits}`` when the BIN is unknown."""
    return f"acct:{bin_code or '*'}:{digits}"


def domain_key(domain: str) -> str:
    return f"dom:{domain}"


def _priority(code: str) -> int:
    spec = REGISTRY.get(code)
    return spec.priority if spec is not None else 10**6


class RiskMemory:
    """Keyed by (session_id, key). Expired entries are ignored on read and purged lazily."""

    def __init__(self, ttl_hours: float = 24, clock: Clock | None = None, db: StoreDB | None = None) -> None:
        self._ttl = timedelta(hours=ttl_hours)
        self._clock: Clock = clock or SystemClock()
        self._lock = threading.Lock()
        self._db = db
        self._data: dict[tuple[str, str], RiskMemoryEntry] = {}
        if db is not None:
            # With a database, keys are HMACs in memory too, so reloaded entries match lookups.
            db.execute("DELETE FROM risk_memory WHERE expires_at <= ?", (self._clock.now().isoformat(),))
            for sid, key_hmac, code, created, expires in db.query(
                "SELECT session_id, key_hmac, reason_code, created_at, expires_at FROM risk_memory"
            ):
                self._data[(sid, key_hmac)] = RiskMemoryEntry(
                    key_hmac, code, datetime.fromisoformat(created), datetime.fromisoformat(expires)
                )

    def _k(self, key: str) -> str:
        return self._db.hmac_key(key) if self._db is not None else key

    def write(self, session_id: str, key: str, reason_code: str) -> RiskMemoryEntry:
        """Write an entry. A repeated write keeps the higher-priority code (lower number)
        and the later expiry."""
        now = self._clock.now()
        with self._lock:
            self._purge(now)
            new = RiskMemoryEntry(key, reason_code, now, now + self._ttl)
            hk = self._k(key)
            old = self._data.get((session_id, hk))
            if old is not None:
                code = reason_code if _priority(reason_code) < _priority(old.reason_code) else old.reason_code
                new = RiskMemoryEntry(
                    key,
                    code,
                    old.created_at,
                    max(old.expires_at, new.expires_at),
                )
            self._data[(session_id, hk)] = new
        if self._db is not None:
            self._db.execute(
                "INSERT INTO risk_memory (session_id, key_hmac, reason_code, created_at, expires_at) "
                "VALUES (?, ?, ?, ?, ?) ON CONFLICT(session_id, key_hmac) DO UPDATE SET "
                "reason_code=excluded.reason_code, expires_at=excluded.expires_at",
                (session_id, hk, new.reason_code, new.created_at.isoformat(), new.expires_at.isoformat()),
            )
        return new

    def lookup(self, session_id: str, key: str) -> RiskMemoryEntry | None:
        now = self._clock.now()
        with self._lock:
            self._purge(now)
            return self._data.get((session_id, self._k(key)))

    def lookup_account(
        self, session_id: str, bin_code: str | None, digits: str
    ) -> RiskMemoryEntry | None:
        """Match ``acct:{bin}:{digits}`` or ``acct:*:{digits}``; the higher-priority hit wins."""
        now = self._clock.now()
        with self._lock:
            self._purge(now)
            hits = [
                e
                for k in (account_key(bin_code, digits), account_key(None, digits))
                if (e := self._data.get((session_id, self._k(k)))) is not None
            ]
        if not hits:
            return None
        return min(hits, key=lambda e: (_priority(e.reason_code), -e.expires_at.timestamp()))

    def lookup_domain(self, session_id: str, domain: str) -> RiskMemoryEntry | None:
        return self.lookup(session_id, domain_key(domain))

    def _purge(self, now: datetime) -> None:
        expired = [k for k, e in self._data.items() if e.expires_at <= now]
        for k in expired:
            del self._data[k]
