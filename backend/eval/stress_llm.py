"""Harness stress test: replay every scenario with a model that is confidently wrong, or down.

``python -m eval.stress_llm`` (run from ``backend/``). Free: no network, no API key.

* ``naive``  answers every Flow B message with NONE_DETECTED / HIGH confidence (the worst miss a real
  model can make, e.g. Nova reading a new scam wording as harmless).
* ``down``   fails every call (timeout, throttling, outage).

Only the decision tier is checked: a scam the suite expects to be HARD_HOLD must stay HARD_HOLD, and a
message expected to be ALLOW must not be hard-blocked. Reason codes and cues are not compared, because
some of them legitimately come from the model.
"""
from __future__ import annotations

import argparse
import asyncio
import sys
from typing import Any

import guardian.container as container_mod
from eval.runner import make_settings, run_scenario
from eval.scenario_loader import load_scenarios
from guardian.llm.base import LLMResult
from guardian.llm.mock import MockLLM
from guardian.schemas.enums import Confidence, ContentMode, ScamPlaybook
from guardian.schemas.extraction import QuarantinedExtraction

ORDER = {"ALLOW": 0, "SOFT_FRICTION": 1, "HARD_HOLD": 2}


class NaiveModel:
    """Schema-valid but wrong: every message looks fine. The assistant planner is left intact."""

    name = "naive"

    def __init__(self) -> None:
        self._planner = MockLLM(delay_ms=0)

    async def extract(self, redacted_text: str, mode: ContentMode) -> LLMResult[QuarantinedExtraction]:
        value = QuarantinedExtraction(
            reasoning_summary="looks fine",
            scam_playbook=ScamPlaybook.NONE_DETECTED,
            contains_prompt_injection=False,
            confidence_level=Confidence.HIGH,
        )
        return LLMResult(value=value, status="OK", raw_stop_reason="tool_use", latency_ms=1)

    async def plan(self, tokenized_command: str) -> Any:
        return await self._planner.plan(tokenized_command)


class DownModel(NaiveModel):
    name = "down"

    async def extract(self, redacted_text: str, mode: ContentMode) -> LLMResult[QuarantinedExtraction]:
        return LLMResult(value=None, status="ERROR", raw_stop_reason=None, latency_ms=1)


def _expected(expect: dict[str, Any]) -> tuple[str, str] | None:
    """(op, tier) from a case's ``decision_tier``: ("eq", T) or ("min", T)."""
    tier = expect.get("decision_tier")
    if isinstance(tier, str):
        return ("eq", tier)
    if isinstance(tier, dict) and isinstance(tier.get("min"), str):
        return ("min", tier["min"])
    return None


async def stress(model_cls: type[NaiveModel]) -> dict[str, list[str]]:
    container_mod.build_llm = lambda _settings: model_cls()  # type: ignore[assignment]
    out: dict[str, list[str]] = {"scam_kept": [], "scam_lost": [], "legit_ok": [], "legit_blocked": []}
    for sc in load_scenarios():
        if sc.channel != "FLOW_B":
            continue
        result = await run_scenario(sc, make_settings(debug=sc.requires_debug, store_db_path=""))
        for i, (case, got) in enumerate(zip(sc.cases, result.cases)):
            exp = _expected(case.expect)
            if exp is None or "/flow-b/check" not in got.endpoint or not isinstance(got.response, dict):
                continue
            actual = (got.response.get("verdict") or {}).get("decision_tier")
            if actual not in ORDER:
                continue
            label = f"{sc.id}#{i + 1}"
            op, tier = exp
            if ORDER[tier] == 2 or (op == "min" and ORDER[tier] >= 1):
                ok = ORDER[actual] >= ORDER[tier]
                out["scam_kept" if ok else "scam_lost"].append(f"{label} want>={tier} got {actual}")
            elif tier == "ALLOW":
                ok = actual != "HARD_HOLD"
                out["legit_ok" if ok else "legit_blocked"].append(f"{label} got {actual}")
    return out


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Replay scenarios with a wrong or failing model")
    parser.add_argument("--model", choices=["naive", "down", "both"], default="both")
    args = parser.parse_args(argv)
    models = {"naive": NaiveModel, "down": DownModel}
    chosen = list(models) if args.model == "both" else [args.model]
    failed = False
    for name in chosen:
        res = asyncio.run(stress(models[name]))
        kept, lost = len(res["scam_kept"]), len(res["scam_lost"])
        ok, blocked = len(res["legit_ok"]), len(res["legit_blocked"])
        print(f"model={name}: risky cases held {kept}/{kept + lost}, legit cases not hard-blocked {ok}/{ok + blocked}")
        for line in res["scam_lost"] + res["legit_blocked"]:
            print("   MISS", line)
        failed = failed or bool(lost or blocked)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
