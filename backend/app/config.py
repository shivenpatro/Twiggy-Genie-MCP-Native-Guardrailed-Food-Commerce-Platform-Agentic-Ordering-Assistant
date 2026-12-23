"""Centralized application settings loaded from environment / .env."""

from __future__ import annotations

import secrets
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = Path(__file__).resolve().parents[1]
ROOT_ENV_PATH = REPO_ROOT / ".env"
BACKEND_ENV_PATH = BACKEND_DIR / ".env"


def normalize_async_database_url(raw_url: str | None) -> str:
    """Normalize PostgreSQL URLs to asyncpg and fall back to local async SQLite."""
    if not raw_url or not raw_url.strip():
        default_sqlite = (BACKEND_DIR / "twiggy.db").as_posix()
        return f"sqlite+aiosqlite:///{default_sqlite}"

    url = raw_url.strip()
    if url.startswith("postgres://"):
        url = "postgresql+asyncpg://" + url[len("postgres://") :]
    elif url.startswith("postgresql://") and "+asyncpg" not in url:
        url = "postgresql+asyncpg://" + url[len("postgresql://") :]

    # asyncpg uses `ssl` rather than libpq `sslmode` in query strings
    if url.startswith("postgresql+asyncpg://") and "sslmode=require" in url:
        url = url.replace("sslmode=require", "ssl=require")
    if url.startswith("postgresql+asyncpg://") and "channel_binding=require" in url:
        url = url.replace("&channel_binding=require", "").replace("?channel_binding=require&", "?").replace("?channel_binding=require", "")
    return url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(str(ROOT_ENV_PATH), str(BACKEND_ENV_PATH)),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Server & Security
    port: int = Field(default=8000, validation_alias="PORT")
    environment: str = Field(default="development", validation_alias="ENVIRONMENT")
    jwt_secret_key: str = Field(
        default_factory=lambda: secrets.token_urlsafe(48),
        validation_alias="JWT_SECRET_KEY",
    )
    jwt_algorithm: str = Field(default="HS256", validation_alias="JWT_ALGORITHM")
    jwt_expire_hours: int = Field(default=168, validation_alias="JWT_EXPIRE_HOURS")
    cors_origins: str = Field(
        default="http://localhost:3000,http://127.0.0.1:3000",
        validation_alias="CORS_ORIGINS",
    )

    # Database
    database_url: str = Field(default="", validation_alias="DATABASE_URL")

    # Commerce & Simulator
    order_sim_step_seconds: float = Field(default=10.0, validation_alias="ORDER_SIM_STEP_SECONDS")
    confirmation_ttl_seconds: int = Field(default=300, validation_alias="CONFIRMATION_TTL_SECONDS")
    high_value_threshold_inr: int = Field(default=2000, validation_alias="HIGH_VALUE_THRESHOLD_INR")
    gst_rate: float = Field(default=0.05, validation_alias="GST_RATE")
    base_delivery_fee_inr: int = Field(default=39, validation_alias="BASE_DELIVERY_FEE_INR")
    free_delivery_threshold_inr: int = Field(default=499, validation_alias="FREE_DELIVERY_THRESHOLD_INR")

    # Demo user seeding
    seed_demo_user: bool = Field(default=True, validation_alias="SEED_DEMO_USER")
    demo_user_email: str = Field(default="demo@twiggy.in", validation_alias="DEMO_USER_EMAIL")
    demo_user_password: str = Field(default="TwiggyDemo@2026", validation_alias="DEMO_USER_PASSWORD")

    # MCP self URL (Genie agent dogfoods /mcp over Streamable HTTP)
    mcp_self_url: str = Field(default="", validation_alias="MCP_SELF_URL")

    # Agent & Multi-Provider LLM config
    agent_mode: Literal["auto", "llm", "deterministic"] = Field(
        default="auto", validation_alias="AGENT_MODE"
    )
    llm_provider: Literal["auto", "gemini", "nvidia", "groq", "cerebras", "openrouter", "openai"] = Field(
        default="auto", validation_alias="LLM_PROVIDER"
    )

    gemini_api_key: str = Field(default="", validation_alias="GEMINI_API_KEY")
    gemini_model: str = Field(default="gemini-2.5-flash", validation_alias="GEMINI_MODEL")

    nvidia_api_key: str = Field(default="", validation_alias="NVIDIA_API_KEY")
    nvidia_model: str = Field(default="meta/llama-3.3-70b-instruct", validation_alias="NVIDIA_MODEL")
    nvidia_base_url: str = Field(
        default="https://integrate.api.nvidia.com/v1", validation_alias="NVIDIA_BASE_URL"
    )

    groq_api_key: str = Field(default="", validation_alias="GROQ_API_KEY")
    groq_model: str = Field(default="llama-3.3-70b-versatile", validation_alias="GROQ_MODEL")

    cerebras_api_key: str = Field(default="", validation_alias="CEREBRAS_API_KEY")
    cerebras_model: str = Field(default="gpt-oss-120b", validation_alias="CEREBRAS_MODEL")
    cerebras_base_url: str = Field(
        default="https://api.cerebras.ai/v1", validation_alias="CEREBRAS_BASE_URL"
    )

    openrouter_api_key: str = Field(default="", validation_alias="OPENROUTER_API_KEY")
    openrouter_model: str = Field(default="google/gemini-2.5-flash", validation_alias="OPENROUTER_MODEL")
    openrouter_base_url: str = Field(
        default="https://openrouter.ai/api/v1", validation_alias="OPENROUTER_BASE_URL"
    )

    openai_api_key: str = Field(default="", validation_alias="OPENAI_API_KEY")
    openai_model: str = Field(default="gpt-4o-mini", validation_alias="OPENAI_MODEL")

    @property
    def resolved_database_url(self) -> str:
        return normalize_async_database_url(self.database_url)

    @property
    def resolved_mcp_url(self) -> str:
        if self.mcp_self_url and self.mcp_self_url.strip():
            return self.mcp_self_url.strip()
        return f"http://127.0.0.1:{self.port}/mcp"

    @property
    def cors_origin_list(self) -> list[str]:
        origins = [o.strip() for o in self.cors_origins.split(",") if o.strip()]
        return origins or ["http://localhost:3000"]

    def configured_llm_providers(self) -> list[str]:
        available: list[str] = []
        mapping = [
            ("gemini", self.gemini_api_key),
            ("groq", self.groq_api_key),
            ("cerebras", self.cerebras_api_key),
            ("nvidia", self.nvidia_api_key),
            ("openrouter", self.openrouter_api_key),
            ("openai", self.openai_api_key),
        ]
        if self.llm_provider != "auto":
            for name, key in mapping:
                if name == self.llm_provider and key.strip():
                    available.append(name)
        for name, key in mapping:
            if key.strip() and name not in available:
                available.append(name)
        return available


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
