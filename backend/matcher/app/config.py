"""Configuration loader and validator for the AXORA matching service."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

MIN_API_KEY_LENGTH = 32
SCORING_VERSION = "v1"
MAX_CONTENT_LENGTH_BYTES = 2 * 1024 * 1024  # 2 MB per api_documentation.md §14
MAX_ITEMS = 500


class MatcherConfigError(RuntimeError):
    """Raised when required matcher environment variables are missing or invalid."""


@dataclass(frozen=True)
class MatcherConfig:
    port: int
    log_level: str
    api_key: str


def load_config(env: dict[str, str] | None = None, load_dotenv_file: bool = True) -> MatcherConfig:
    """Validate matcher environment configuration without printing secret values."""
    if env is None:
        if load_dotenv_file:
            env_path = Path(__file__).resolve().parent.parent / ".env"
            load_dotenv(dotenv_path=env_path, override=False)
        source = os.environ
    else:
        source = env

    errors: list[str] = []

    raw_port = source.get("PORT", "5001").strip()
    try:
        port = int(raw_port)
        if not (1 <= port <= 65535):
            errors.append("PORT must be an integer between 1 and 65535")
    except ValueError:
        port = 5001
        errors.append("PORT must be a valid integer")

    log_level = source.get("LOG_LEVEL", "info").strip().upper()
    if log_level not in {"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"}:
        errors.append("LOG_LEVEL must be one of debug, info, warning, error, critical")

    api_key = source.get("MATCHER_API_KEY", "")
    if not api_key or len(api_key) < MIN_API_KEY_LENGTH:
        errors.append(
            f"MATCHER_API_KEY is required and must be at least {MIN_API_KEY_LENGTH} characters"
        )

    if errors:
        raise MatcherConfigError("Invalid matcher configuration: " + "; ".join(errors))

    return MatcherConfig(port=port, log_level=log_level, api_key=api_key)
