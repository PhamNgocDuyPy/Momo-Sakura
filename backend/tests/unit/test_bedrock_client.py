"""BedrockClient with a fake boto3 converse client (no network)."""

from __future__ import annotations

import asyncio
import json
from typing import Any

import httpx
import pytest

from guardian.config import validate_startup
from guardian.llm.anthropic_client import EXTRACTION_TOOL, PLANNER_TOOL
from guardian.llm.bedrock_client import BedrockClient
from guardian.llm.factory import build_llm
from guardian.main import create_app
from guardian.schemas.enums import ContentMode, Intent
from guardian.schemas.extraction import FALLBACK_EXTRACTION
from tests.conftest import make_settings

VALID_EXTRACTION = FALLBACK_EXTRACTION.model_dump(mode="json")
VALID_TRANSFER_PLAN = {
    "intent": "TRANSFER",
    "transfer": {
        "recipient_name": "[TEN_1]",
        "amount_vnd": 200000,
        "memo": "tiền cà phê",
    },
    "confidence_level": "HIGH",
}


class FakeConverseClient:
    def __init__(self, response: Any = None, exc: Exception | None = None) -> None:
        self.response = response
        self.exc = exc
        self.kwargs: dict[str, Any] | None = None

    def converse(self, **kwargs: Any) -> Any:
        self.kwargs = kwargs
        if self.exc is not None:
            raise self.exc
        return self.response


def make_client(
    response: Any = None, exc: Exception | None = None, **overrides: Any
) -> tuple[BedrockClient, FakeConverseClient]:
    sdk = FakeConverseClient(response=response, exc=exc)
    settings = make_settings(llm_provider="bedrock", **overrides)
    return BedrockClient(settings, sdk_client=sdk), sdk


def tool_resp(
    payload: dict[str, Any],
    *,
    name: str = EXTRACTION_TOOL,
    stop: str = "tool_use",
    extra_blocks: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    content: list[dict[str, Any]] = [{"toolUse": {"toolUseId": "tu_1", "name": name, "input": payload}}]
    if extra_blocks:
        content.extend(extra_blocks)
    return {"stopReason": stop, "output": {"message": {"role": "assistant", "content": content}}}


def run_extract(client: BedrockClient, text: str = "hello", mode: ContentMode = ContentMode.GENERAL):
    return asyncio.run(client.extract(text, mode))


def test_extract_ok_and_request_shape() -> None:
    client, sdk = make_client(tool_resp(VALID_EXTRACTION))
    result = run_extract(client, "ck 200k stk 0123456789", ContentMode.SHOP)
    assert result.status == "OK"
    assert result.value == FALLBACK_EXTRACTION
    assert result.raw_stop_reason == "tool_use"

    kw = sdk.kwargs
    assert kw is not None
    assert kw["modelId"] == "us.amazon.nova-pro-v1:0"
    assert kw["inferenceConfig"] == {"maxTokens": 600, "temperature": 0}

    tool_cfg = kw["toolConfig"]
    assert tool_cfg["toolChoice"] == {"tool": {"name": EXTRACTION_TOOL}}
    spec = tool_cfg["tools"][0]["toolSpec"]
    assert spec["name"] == EXTRACTION_TOOL
    schema = spec["inputSchema"]["json"]
    dumped = json.dumps(schema)
    assert "$ref" not in dumped and "$defs" not in dumped
    assert schema["additionalProperties"] is False

    user_text = kw["messages"][0]["content"][0]["text"]
    assert user_text.startswith("Content mode: SHOP\n")
    assert "<untrusted_content id=" in user_text
    assert "</untrusted_content id=" in user_text
    assert "ck 200k stk 0123456789" in user_text


def test_extract_invalid_required_field_is_invalid_schema() -> None:
    payload = {**VALID_EXTRACTION, "scam_playbook": "SOMETHING_NEW"}
    client, _ = make_client(tool_resp(payload))
    assert run_extract(client).status == "INVALID_SCHEMA"


def test_extract_salvages_broken_optional_parts() -> None:
    """An extra key or a bad optional object is dropped; the verdict fields are kept and re-validated."""
    payload = {
        **VALID_EXTRACTION,
        "unexpected_extra": 123,
        "listing": {"product_category": "SMARTPHONE", "product_key": "iPhone 15", "listed_price_vnd": 9000000},
    }
    client, _ = make_client(tool_resp(payload))
    result = run_extract(client)
    assert result.status == "OK"
    assert result.value is not None and result.value.listing is None
    assert result.value.scam_playbook.value == VALID_EXTRACTION["scam_playbook"]
    assert set(result.repaired) == {"unexpected_extra", "listing"}


@pytest.mark.parametrize(
    ("stop", "expected_status"),
    [
        ("max_tokens", "TRUNCATED"),
        ("guardrail_intervened", "REFUSAL"),
        ("content_filtered", "REFUSAL"),
        ("end_turn", "NO_TOOL_CALL"),
    ],
)
def test_stop_reason_mapping(stop: str, expected_status: str) -> None:
    client, _ = make_client({"stopReason": stop, "output": {"message": {"content": []}}})
    result = run_extract(client)
    assert result.status == expected_status
    assert result.value is None
    assert result.raw_stop_reason == stop


def test_wrong_multiple_or_missing_tool_blocks() -> None:
    wrong_name = make_client(tool_resp(VALID_EXTRACTION, name="other_tool"))[0]
    assert run_extract(wrong_name).status == "NO_TOOL_CALL"

    multiple = make_client(
        tool_resp(
            VALID_EXTRACTION,
            extra_blocks=[{"toolUse": {"toolUseId": "tu_2", "name": EXTRACTION_TOOL, "input": VALID_EXTRACTION}}],
        )
    )[0]
    assert run_extract(multiple).status == "NO_TOOL_CALL"

    missing = make_client({"stopReason": "tool_use", "output": {"message": {"content": [{"text": "hi"}]}}})[0]
    assert run_extract(missing).status == "NO_TOOL_CALL"


def test_converse_exception_returns_error() -> None:
    client, _ = make_client(exc=RuntimeError("AccessDeniedException: secret"))
    result = run_extract(client)
    assert result.status == "ERROR"
    assert result.value is None
    assert result.raw_stop_reason is None


def test_plan_ok_preserves_pii_token_and_rejects_bad_slots() -> None:
    client, sdk = make_client(tool_resp(VALID_TRANSFER_PLAN, name=PLANNER_TOOL))
    ok = asyncio.run(client.plan("chuyển 200k cho [TEN_1] tiền cà phê"))
    assert ok.status == "OK"
    assert ok.value is not None
    assert ok.value.intent == Intent.TRANSFER
    assert ok.value.transfer is not None
    assert ok.value.transfer.recipient_name == "[TEN_1]"
    assert sdk.kwargs is not None
    assert sdk.kwargs["toolConfig"]["toolChoice"] == {"tool": {"name": PLANNER_TOOL}}

    # TRANSFER intent without transfer slots violates PlannerIntent validator -> INVALID_SCHEMA
    bad_client, _ = make_client(tool_resp({"intent": "TRANSFER", "confidence_level": "HIGH"}, name=PLANNER_TOOL))
    bad = asyncio.run(bad_client.plan("chuyển tiền"))
    assert bad.status == "INVALID_SCHEMA"


def test_factory_and_validate_startup() -> None:
    llm = build_llm(make_settings(llm_provider="bedrock"))
    assert isinstance(llm, BedrockClient)
    assert llm.name == "bedrock"

    with pytest.raises(SystemExit) as exc_region:
        validate_startup(make_settings(llm_provider="bedrock", bedrock_region="   "))
    assert exc_region.value.code == 2

    with pytest.raises(SystemExit) as exc_model:
        validate_startup(make_settings(llm_provider="bedrock", bedrock_model_id=""))
    assert exc_model.value.code == 2


async def test_health_reports_bedrock_model() -> None:
    settings = make_settings(llm_provider="bedrock", bedrock_model_id="us.amazon.nova-lite-v1:0")
    app = create_app(settings)
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as http:
        resp = await http.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["llm_provider"] == "bedrock"
    assert body["llm_model"] == "us.amazon.nova-lite-v1:0"
