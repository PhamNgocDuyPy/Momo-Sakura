from __future__ import annotations

from fastapi import APIRouter, Depends

from fastapi import Request

from guardian.api.deps import get_container, get_settings_dep
from guardian.config import VERSION, Settings

router = APIRouter()


def _llm_model(settings: Settings) -> str | None:
    if settings.llm_provider == "anthropic":
        return settings.anthropic_model
    if settings.llm_provider == "bedrock":
        return settings.bedrock_model_id
    if settings.llm_provider == "openai_compat":
        return settings.openai_compat_model
    return None


@router.get("/api/health")
async def health(
    request: Request, settings: Settings = Depends(get_settings_dep)
) -> dict[str, object]:
    container = get_container(request)
    return {
        "audit": container.audit.health,
        # "memory" = state is lost on restart; "ok"/"degraded" = SQLite at STORE_DB_PATH.
        "store": container.store_db.health if container.store_db is not None else "memory",
        # Last Flow B model call since start: "OK", or the failure (ERROR, TIMEOUT, INVALID_SCHEMA...).
        "llm_last_status": container.flow_b.llm_health["last_status"],
        "llm_calls_ok": container.flow_b.llm_health["ok"],
        "llm_calls_failed": container.flow_b.llm_health["failed"],
        "status": "ok",
        "llm_provider": settings.llm_provider,
        "llm_model": _llm_model(settings),
        "version": VERSION,
        "sandbox_now": settings.sandbox_now,
        "debug": settings.guardian_debug,
    }
