"""STORE_DB_PATH: shield stats, Risk_Memory and ledger survive a restart (task 32.3)."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

from guardian.schemas.enums import DecisionTier
from guardian.stores.ledger import Ledger
from guardian.stores.risk_memory import RiskMemory, account_key
from guardian.stores.shield_stats import ShieldStats
from guardian.stores.sqlite_db import StoreDB
from tests.conftest import make_settings

SECRET = "test-secret"
ACCOUNT = "1903777888999"


class FakeClock:
    def __init__(self) -> None:
        self.t = datetime(2026, 11, 30, 20, 0, tzinfo=timezone(timedelta(hours=7)))

    def now(self) -> datetime:
        return self.t


def test_shield_stats_survive_restart(tmp_path: Path) -> None:
    db_path = tmp_path / "g.db"
    s = ShieldStats(StoreDB(db_path, SECRET))
    s.record("sess", DecisionTier.HARD_HOLD)
    s.record("sess", DecisionTier.ALLOW)
    again = ShieldStats(StoreDB(db_path, SECRET))
    assert again.get("sess") == {"checks": 2, "ALLOW": 1, "SOFT_FRICTION": 0, "HARD_HOLD": 1}


def test_risk_memory_survives_restart_and_expires(tmp_path: Path) -> None:
    db_path = tmp_path / "g.db"
    clock = FakeClock()
    mem = RiskMemory(24, clock, StoreDB(db_path, SECRET))
    mem.write("sess", account_key("970407", ACCOUNT), "RC_SIMO_OR_MULE_HIGH_RISK")

    reloaded = RiskMemory(24, clock, StoreDB(db_path, SECRET))
    hit = reloaded.lookup_account("sess", "970407", ACCOUNT)
    assert hit is not None and hit.reason_code == "RC_SIMO_OR_MULE_HIGH_RISK"
    assert reloaded.lookup_account("other", "970407", ACCOUNT) is None

    clock.t += timedelta(hours=25)
    expired = RiskMemory(24, clock, StoreDB(db_path, SECRET))
    assert expired.lookup_account("sess", "970407", ACCOUNT) is None


def test_ledger_total_survives_restart_within_24h(tmp_path: Path) -> None:
    db_path = tmp_path / "g.db"
    clock = FakeClock()
    Ledger(clock, StoreDB(db_path, SECRET)).add("sess", "970407", ACCOUNT, 9_800_000)
    clock.t += timedelta(hours=1)
    assert Ledger(clock, StoreDB(db_path, SECRET)).total_24h("sess") == 9_800_000
    clock.t += timedelta(hours=24)
    assert Ledger(clock, StoreDB(db_path, SECRET)).total_24h("sess") == 0


def test_database_never_holds_account_numbers_in_clear(tmp_path: Path) -> None:
    db_path = tmp_path / "g.db"
    db = StoreDB(db_path, SECRET)
    clock = FakeClock()
    RiskMemory(24, clock, db).write("sess", account_key("970407", ACCOUNT), "RC_SIMO_OR_MULE_HIGH_RISK")
    Ledger(clock, db).add("sess", "970407", ACCOUNT, 100_000)
    db.close()
    raw = b"".join(p.read_bytes() for p in tmp_path.iterdir())
    assert ACCOUNT.encode() not in raw


def test_default_settings_keep_state_in_memory() -> None:
    from guardian.container import build_container

    container = build_container(make_settings())
    assert container.store_db is None
