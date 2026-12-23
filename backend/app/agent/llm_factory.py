"""Multi-provider LangChain LLM factory supporting Gemini, Groq, Cerebras, NVIDIA NIM, OpenRouter, OpenAI."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any

from langchain_core.language_models.chat_models import BaseChatModel

from app.config import get_settings
from app.constants import MODEL_PRICING_PER_1M, USD_TO_INR

logger = logging.getLogger("twiggy.llm")


@dataclass(slots=True)
class ProviderSpec:
    provider: str
    model_name: str
    chat_model: BaseChatModel


def estimate_cost(model_name: str, prompt_tokens: int, completion_tokens: int) -> dict[str, float]:
    inp_rate, out_rate = MODEL_PRICING_PER_1M.get(model_name, (0.0, 0.0))
    usd = (prompt_tokens / 1_000_000.0) * inp_rate + (completion_tokens / 1_000_000.0) * out_rate
    return {
        "estimated_cost_usd": round(usd, 6),
        "estimated_cost_inr": round(usd * USD_TO_INR, 4),
    }


def _build_single_provider(provider: str) -> ProviderSpec | None:
    s = get_settings()

    if provider == "gemini" and s.gemini_api_key.strip():
        from langchain_google_genai import ChatGoogleGenerativeAI

        return ProviderSpec(
            provider="gemini",
            model_name=s.gemini_model,
            chat_model=ChatGoogleGenerativeAI(
                model=s.gemini_model,
                google_api_key=s.gemini_api_key.strip(),
                max_retries=0,
                timeout=18,
            ),
        )

    if provider == "groq" and s.groq_api_key.strip():
        from langchain_groq import ChatGroq

        return ProviderSpec(
            provider="groq",
            model_name=s.groq_model,
            chat_model=ChatGroq(
                model=s.groq_model,
                api_key=s.groq_api_key.strip(),
                temperature=0.2,
                max_retries=1,
            ),
        )

    if provider == "cerebras" and s.cerebras_api_key.strip():
        from langchain_openai import ChatOpenAI

        return ProviderSpec(
            provider="cerebras",
            model_name=s.cerebras_model,
            chat_model=ChatOpenAI(
                model=s.cerebras_model,
                api_key=s.cerebras_api_key.strip(),
                base_url=s.cerebras_base_url,
                temperature=0.2,
                max_retries=1,
                timeout=30,
            ),
        )

    if provider == "nvidia" and s.nvidia_api_key.strip():
        from langchain_openai import ChatOpenAI

        return ProviderSpec(
            provider="nvidia",
            model_name=s.nvidia_model,
            chat_model=ChatOpenAI(
                model=s.nvidia_model,
                api_key=s.nvidia_api_key.strip(),
                base_url=s.nvidia_base_url,
                temperature=0.2,
                max_retries=1,
                timeout=35,
            ),
        )

    if provider == "openrouter" and s.openrouter_api_key.strip():
        from langchain_openai import ChatOpenAI

        return ProviderSpec(
            provider="openrouter",
            model_name=s.openrouter_model,
            chat_model=ChatOpenAI(
                model=s.openrouter_model,
                api_key=s.openrouter_api_key.strip(),
                base_url=s.openrouter_base_url,
                temperature=0.2,
                max_retries=1,
                timeout=35,
            ),
        )

    if provider == "openai" and s.openai_api_key.strip():
        from langchain_openai import ChatOpenAI

        return ProviderSpec(
            provider="openai",
            model_name=s.openai_model,
            chat_model=ChatOpenAI(
                model=s.openai_model,
                api_key=s.openai_api_key.strip(),
                temperature=0.2,
                max_retries=1,
                timeout=30,
            ),
        )
    return None


def get_configured_llm_specs() -> list[ProviderSpec]:
    s = get_settings()
    if s.agent_mode == "deterministic":
        return []
    specs: list[ProviderSpec] = []
    for name in s.configured_llm_providers():
        try:
            spec = _build_single_provider(name)
            if spec is not None:
                specs.append(spec)
        except Exception as exc:
            logger.warning("Failed to initialize LLM provider %s: %s", name, exc)
    return specs


def extract_token_usage(ai_message: Any) -> tuple[int, int]:
    meta = getattr(ai_message, "usage_metadata", None) or {}
    if isinstance(meta, dict):
        p = int(meta.get("input_tokens") or meta.get("prompt_tokens") or 0)
        c = int(meta.get("output_tokens") or meta.get("completion_tokens") or 0)
        if p or c:
            return p, c
    resp_meta = getattr(ai_message, "response_metadata", None) or {}
    tu = resp_meta.get("token_usage") or resp_meta.get("usage") or {}
    if isinstance(tu, dict):
        p = int(tu.get("prompt_tokens") or tu.get("input_tokens") or 0)
        c = int(tu.get("completion_tokens") or tu.get("output_tokens") or 0)
        return p, c
    return 0, 0
