import hashlib
import json
import logging
import re
import time
from typing import Any, Callable, Optional, Type, TypeVar
import httpx
from pydantic import BaseModel, ValidationError

from app.core.config import get_settings

logger = logging.getLogger(__name__)
T = TypeVar("T", bound=BaseModel)


class LLMService:
    """Provider-agnostic LLM wrapper (Gemini / OpenAI-compatible) with JSON validation, caching, and fallback."""

    def __init__(self) -> None:
        self._cache: dict[str, tuple[float, Any]] = {}

    @staticmethod
    def _strip_json_fences(raw_text: str) -> str:
        text = raw_text.strip()
        fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", text)
        if fence_match:
            return fence_match.group(1).strip()
        return text

    @staticmethod
    def sanitize_untrusted_text(text: str, max_len: int = 4000) -> str:
        """Escape delimiter tags to mitigate prompt injection from user answers/resumes."""
        cleaned = (text or "")[:max_len]
        cleaned = cleaned.replace("</untrusted_input>", "[/untrusted_input]")
        cleaned = cleaned.replace("<untrusted_input>", "[untrusted_input]")
        return cleaned

    def _cache_key(self, system_prompt: str, user_prompt: str, schema_name: str) -> str:
        digest = hashlib.sha256(
            f"{schema_name}::{system_prompt}::{user_prompt}".encode("utf-8")
        ).hexdigest()
        return digest

    def _call_gemini(self, system_prompt: str, user_prompt: str) -> str:
        settings = get_settings()
        models_to_try = list(
            dict.fromkeys([settings.GEMINI_MODEL, "gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-flash-lite-latest"])
        )
        payload = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": 0.4,
                "responseMimeType": "application/json",
            },
        }
        last_exc: Optional[Exception] = None
        with httpx.Client(timeout=settings.LLM_TIMEOUT_SECONDS) as client:
            for model_name in models_to_try:
                url = (
                    f"https://generativelanguage.googleapis.com/v1beta/models/"
                    f"{model_name}:generateContent?key={settings.GEMINI_API_KEY}"
                )
                resp = client.post(url, json=payload)
                if resp.status_code == 404:
                    last_exc = httpx.HTTPStatusError(
                        f"404 Not Found for {model_name}", request=resp.request, response=resp
                    )
                    continue
                resp.raise_for_status()
                data = resp.json()
                candidates = data.get("candidates") or []
                if not candidates:
                    raise ValueError("Gemini returned empty candidates")
                parts = candidates[0].get("content", {}).get("parts", [])
                return "".join(p.get("text", "") for p in parts)
        if last_exc:
            raise last_exc
        raise ValueError("No Gemini model succeeded")

    def _call_openai(self, system_prompt: str, user_prompt: str) -> str:
        settings = get_settings()
        url = f"{settings.OPENAI_BASE_URL.rstrip('/')}/chat/completions"
        headers = {"Authorization": f"Bearer {settings.OPENAI_API_KEY}"}
        payload = {
            "model": settings.OPENAI_MODEL,
            "temperature": 0.4,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        with httpx.Client(timeout=settings.LLM_TIMEOUT_SECONDS) as client:
            resp = client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
        return data["choices"][0]["message"]["content"]

    def _provider_available(self) -> Optional[str]:
        settings = get_settings()
        provider = (settings.LLM_PROVIDER or "fallback").lower()
        if provider == "gemini" and settings.GEMINI_API_KEY:
            return "gemini"
        if provider == "openai" and settings.OPENAI_API_KEY:
            return "openai"
        if settings.GEMINI_API_KEY:
            return "gemini"
        if settings.OPENAI_API_KEY:
            return "openai"
        return None

    def generate_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        schema_cls: Type[T],
        fallback_fn: Callable[[], T],
        use_cache: bool = True,
    ) -> tuple[T, str]:
        """Generate structured Pydantic output from LLM with retries and deterministic fallback.

        Returns `(model_instance, provider_used)`.
        """
        settings = get_settings()
        key = self._cache_key(system_prompt, user_prompt, schema_cls.__name__)
        now = time.time()

        if use_cache and key in self._cache:
            expires_at, cached_val = self._cache[key]
            if now < expires_at:
                return cached_val, "cache"

        provider = self._provider_available()
        if not provider:
            result = fallback_fn()
            return result, "fallback"

        last_err: Optional[Exception] = None
        prompt_for_attempt = user_prompt
        for attempt in range(settings.LLM_MAX_RETRIES + 1):
            try:
                raw = (
                    self._call_gemini(system_prompt, prompt_for_attempt)
                    if provider == "gemini"
                    else self._call_openai(system_prompt, prompt_for_attempt)
                )
                cleaned = self._strip_json_fences(raw)
                parsed = schema_cls.model_validate(json.loads(cleaned))
                if use_cache:
                    self._cache[key] = (now + settings.LLM_CACHE_TTL_SECONDS, parsed)
                return parsed, provider
            except (httpx.HTTPError, json.JSONDecodeError, ValidationError, ValueError, KeyError) as exc:
                last_err = exc
                logger.warning("LLM attempt %s failed (%s): %s", attempt + 1, provider, exc)
                prompt_for_attempt = (
                    f"{user_prompt}\n\nIMPORTANT: Return ONLY valid JSON matching schema "
                    f"{list(schema_cls.model_fields.keys())}."
                )

        logger.warning("Falling back after LLM errors: %s", last_err)
        return fallback_fn(), "fallback"


llm_service = LLMService()
