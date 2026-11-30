"""Tests for the AXORA matcher skeleton (T0.5, AC-MAT-4.3)."""

import pytest

from app import create_app
from app.config import MatcherConfig, MatcherConfigError, load_config

VALID_KEY = "a" * 32


def test_config_rejects_missing_api_key():
    with pytest.raises(MatcherConfigError) as exc:
        load_config({"PORT": "5001", "LOG_LEVEL": "info"}, load_dotenv_file=False)
    assert "MATCHER_API_KEY" in str(exc.value)


def test_config_rejects_short_api_key_without_leaking_value():
    short_secret = "too-short-secret-value"
    with pytest.raises(MatcherConfigError) as exc:
        load_config(
            {"PORT": "5001", "LOG_LEVEL": "info", "MATCHER_API_KEY": short_secret},
            load_dotenv_file=False,
        )
    assert "MATCHER_API_KEY" in str(exc.value)
    assert short_secret not in str(exc.value)


def test_health_route_returns_status_and_scoring_version():
    app = create_app(MatcherConfig(port=5001, log_level="INFO", api_key=VALID_KEY))
    client = app.test_client()

    res = client.get("/health")
    assert res.status_code == 200
    assert res.get_json() == {"status": "ok", "scoringVersion": "v1"}


def test_AC_MAT_4_3_rejects_missing_or_invalid_matcher_key():
    app = create_app(MatcherConfig(port=5001, log_level="INFO", api_key=VALID_KEY))
    client = app.test_client()

    res_missing = client.get("/v1/auth-check")
    assert res_missing.status_code == 401
    assert res_missing.get_json()["error"]["code"] == "UNAUTHENTICATED"

    res_wrong = client.get("/v1/auth-check", headers={"X-Matcher-Key": "b" * 32})
    assert res_wrong.status_code == 401

    res_valid = client.get("/v1/auth-check", headers={"X-Matcher-Key": VALID_KEY})
    assert res_valid.status_code == 200
    assert res_valid.get_json()["status"] == "authenticated"
