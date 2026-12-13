from functools import lru_cache
from typing import List
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "PrepVault - AI Prep Studio"
    APP_ENV: str = "development"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"

    # MongoDB
    MONGODB_URI: str = "mongodb://127.0.0.1:27017"
    MONGODB_DB_NAME: str = "prepvault_db"

    # JWT & Security
    JWT_SECRET_KEY: str = "prepvault_local_dev_secret_key_change_in_production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    PASSWORD_RESET_EXPIRE_MINUTES: int = 20
    CORS_ORIGINS: List[str] | str = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]

    # Rate limits
    RATE_LIMIT_AUTH_PER_MINUTE: int = 15
    RATE_LIMIT_AI_PER_MINUTE: int = 30

    # LLM Config
    LLM_PROVIDER: str = "gemini"
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    OPENAI_API_KEY: str = ""
    OPENAI_MODEL: str = "gpt-4o-mini"
    OPENAI_BASE_URL: str = "https://api.openai.com/v1"
    LLM_TIMEOUT_SECONDS: int = 25
    LLM_MAX_RETRIES: int = 2
    LLM_CACHE_TTL_SECONDS: int = 3600

    # Isolated Coding Sandbox
    SANDBOX_PROVIDER: str = "judge0"
    JUDGE0_BASE_URL: str = "https://ce.judge0.com"
    JUDGE0_API_KEY: str = ""
    PISTON_BASE_URL: str = "https://emkc.org/api/v2/piston"
    SANDBOX_TIMEOUT_SECONDS: int = 15
    SANDBOX_CPU_TIME_LIMIT: int = 5
    SANDBOX_MEMORY_LIMIT_KB: int = 262144
    SANDBOX_MAX_OUTPUT_BYTES: int = 65536

    # Resume storage (outside web root)
    RESUME_STORAGE_DIR: str = "./storage/resumes"
    RESUME_MAX_SIZE_MB: int = 5

    # Topic Assessment
    TOPIC_ASSESSMENT_PASSING_SCORE: int = 70

    # Seed defaults
    SEED_ADMIN_EMAIL: str = "admin@prepvault.dev"
    SEED_ADMIN_PASSWORD: str = "Admin@123456"
    SEED_STUDENT_EMAIL: str = "student@prepvault.dev"
    SEED_STUDENT_PASSWORD: str = "Student@123456"
    SEED_PRO_EMAIL: str = "pro@prepvault.dev"
    SEED_PRO_PASSWORD: str = "Pro@123456"

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, value):
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value


@lru_cache
def get_settings() -> Settings:
    """Return cached settings singleton."""
    return Settings()
