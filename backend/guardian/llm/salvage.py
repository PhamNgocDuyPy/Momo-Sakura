"""Salvage a model answer that fails the schema only in its optional parts.

A real model sometimes gets one optional detail wrong (an unknown product category, an upper-case
product key, an extra key). Rejecting the whole answer would also throw away the scam verdict, so the
answer is re-validated with only the broken optional parts removed:

* unknown top-level keys are dropped;
* ``manipulation_cues`` keeps only valid cue values (at most 6);
* ``extracted_entities`` falls back to its empty default, the other optional objects to ``None``.

The required fields (``reasoning_summary``, ``scam_playbook``, ``contains_prompt_injection``,
``confidence_level``) are never repaired: if one of them is invalid, the answer stays invalid.
Everything kept still passes the strict Pydantic schema.
"""
from __future__ import annotations

from typing import Any

from pydantic import ValidationError

from guardian.schemas.enums import Cue
from guardian.schemas.extraction import QuarantinedExtraction

_OPTIONAL_OBJECTS = ("extracted_entities", "payment_request", "receipt_items", "listing", "promo_claim")
_CUES = {c.value for c in Cue}


def salvage_extraction(raw: Any) -> tuple[QuarantinedExtraction | None, tuple[str, ...]]:
    """Return (extraction, dropped field names). ``extraction`` is ``None`` when not salvageable."""
    if not isinstance(raw, dict):
        return None, ()
    try:
        return QuarantinedExtraction.model_validate(raw), ()
    except ValidationError as exc:
        broken = {str(e["loc"][0]) for e in exc.errors() if e.get("loc")}
    data = dict(raw)
    dropped: list[str] = []
    known = set(QuarantinedExtraction.model_fields)
    for key in [k for k in data if k not in known]:
        data.pop(key)
        dropped.append(key)
    if "manipulation_cues" in broken and isinstance(data.get("manipulation_cues"), list):
        data["manipulation_cues"] = [c for c in data["manipulation_cues"] if c in _CUES][:6]
        dropped.append("manipulation_cues")
    for key in _OPTIONAL_OBJECTS:
        if key in broken and key in data:
            data.pop(key)
            dropped.append(key)
    if not dropped:
        return None, ()
    try:
        return QuarantinedExtraction.model_validate(data), tuple(dropped)
    except ValidationError:
        return None, tuple(dropped)
