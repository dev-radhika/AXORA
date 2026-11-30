"""AXORA Flask matching service application factory."""

from __future__ import annotations

import hmac
import logging
from functools import wraps
from typing import Any, Callable

from flask import Flask, jsonify, request
from werkzeug.exceptions import HTTPException

from .config import (
    MAX_CONTENT_LENGTH_BYTES,
    MAX_ITEMS,
    SCORING_VERSION,
    MatcherConfig,
    load_config,
)
from .ranking import (
    FORBIDDEN_IDENTITY_KEYS,
    VALID_PREFERRED_EXPERIENCE,
    rank_candidates,
    rank_projects,
)


def _validation_error(message: str, details: list[dict[str, str]] | None = None) -> tuple[Any, int]:
    payload: dict[str, Any] = {
        "error": {
            "code": "VALIDATION_ERROR",
            "message": message,
        }
    }
    if details:
        payload["error"]["details"] = details
    return jsonify(payload), 400


def _contains_forbidden_identity_fields(obj: Any) -> list[str]:
    if not isinstance(obj, dict):
        return []
    return [k for k in obj.keys() if k in FORBIDDEN_IDENTITY_KEYS]


def _validate_limit(raw_limit: Any) -> int | None:
    if raw_limit is None:
        return 20
    if isinstance(raw_limit, bool) or not isinstance(raw_limit, int):
        return None
    if raw_limit < 1 or raw_limit > MAX_ITEMS:
        return None
    return raw_limit


def _validate_str_list(value: Any, max_len: int = 100) -> bool:
    return (
        isinstance(value, list)
        and len(value) <= max_len
        and all(isinstance(v, str) for v in value)
    )


def create_app(config: MatcherConfig | None = None) -> Flask:
    """Create and configure the Flask matching service."""
    cfg = config if config is not None else load_config()

    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = MAX_CONTENT_LENGTH_BYTES
    app.config["MATCHER_CONFIG"] = cfg

    logging.basicConfig(level=getattr(logging, cfg.log_level, logging.INFO))

    def require_matcher_key(fn: Callable[..., Any]) -> Callable[..., Any]:
        @wraps(fn)
        def wrapper(*args: Any, **kwargs: Any) -> Any:
            provided = request.headers.get("X-Matcher-Key", "")
            expected = cfg.api_key
            if not provided or not hmac.compare_digest(provided, expected):
                return (
                    jsonify(
                        {
                            "error": {
                                "code": "UNAUTHENTICATED",
                                "message": "Valid matcher API key required.",
                            }
                        }
                    ),
                    401,
                )
            return fn(*args, **kwargs)

        return wrapper

    @app.get("/health")
    def health() -> tuple[Any, int]:
        return jsonify({"status": "ok", "scoringVersion": SCORING_VERSION}), 200

    @app.get("/v1/auth-check")
    @require_matcher_key
    def auth_check() -> tuple[Any, int]:
        """Internal verification route confirming X-Matcher-Key validation."""
        return jsonify({"status": "authenticated", "scoringVersion": SCORING_VERSION}), 200

    @app.post("/v1/rank/candidates")
    @require_matcher_key
    def rank_candidates_route() -> tuple[Any, int]:
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return _validation_error("Request body must be a JSON object.")

        if body.get("scoringVersion", SCORING_VERSION) != SCORING_VERSION:
            return _validation_error("Unsupported scoringVersion.")

        limit = _validate_limit(body.get("limit"))
        if limit is None:
            return _validation_error(f"limit must be an integer between 1 and {MAX_ITEMS}.")

        project = body.get("project")
        candidates = body.get("candidates")
        if not isinstance(project, dict):
            return _validation_error("project must be an object.")
        if not isinstance(candidates, list):
            return _validation_error("candidates must be a list.")
        if len(candidates) > MAX_ITEMS:
            return _validation_error(f"candidates exceeds maximum limit of {MAX_ITEMS}.")

        if _contains_forbidden_identity_fields(project):
            return _validation_error("Identity fields are not permitted in matcher requests.")

        if not _validate_str_list(project.get("skillIds", []), max_len=50):
            return _validation_error("project.skillIds must be a list of strings.")
        if project.get("preferredExperience", "any") not in VALID_PREFERRED_EXPERIENCE:
            return _validation_error("Invalid project.preferredExperience.")
        if not isinstance(project.get("hoursPerWeek"), (int, float)) or isinstance(
            project.get("hoursPerWeek"), bool
        ):
            return _validation_error("project.hoursPerWeek must be a number.")

        for idx, cand in enumerate(candidates):
            if not isinstance(cand, dict) or not isinstance(cand.get("id"), str) or not cand["id"]:
                return _validation_error(f"candidates[{idx}] must include a non-empty string id.")
            if _contains_forbidden_identity_fields(cand):
                return _validation_error("Identity fields are not permitted in matcher requests.")
            if not _validate_str_list(cand.get("skillIds", []), max_len=50):
                return _validation_error(f"candidates[{idx}].skillIds must be a list of strings.")
            if not _validate_str_list(cand.get("interests", []), max_len=20):
                return _validation_error(f"candidates[{idx}].interests must be a list of strings.")

        results = rank_candidates(project, candidates, limit=limit)
        return jsonify({"scoringVersion": SCORING_VERSION, "results": results}), 200

    @app.post("/v1/rank/projects")
    @require_matcher_key
    def rank_projects_route() -> tuple[Any, int]:
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return _validation_error("Request body must be a JSON object.")

        if body.get("scoringVersion", SCORING_VERSION) != SCORING_VERSION:
            return _validation_error("Unsupported scoringVersion.")

        limit = _validate_limit(body.get("limit"))
        if limit is None:
            return _validation_error(f"limit must be an integer between 1 and {MAX_ITEMS}.")

        user = body.get("user")
        projects = body.get("projects")
        if not isinstance(user, dict):
            return _validation_error("user must be an object.")
        if not isinstance(projects, list):
            return _validation_error("projects must be a list.")
        if len(projects) > MAX_ITEMS:
            return _validation_error(f"projects exceeds maximum limit of {MAX_ITEMS}.")

        if _contains_forbidden_identity_fields(user):
            return _validation_error("Identity fields are not permitted in matcher requests.")
        if not _validate_str_list(user.get("skillIds", []), max_len=50):
            return _validation_error("user.skillIds must be a list of strings.")
        if not _validate_str_list(user.get("interests", []), max_len=20):
            return _validation_error("user.interests must be a list of strings.")

        for idx, proj in enumerate(projects):
            if not isinstance(proj, dict) or not isinstance(proj.get("id"), str) or not proj["id"]:
                return _validation_error(f"projects[{idx}] must include a non-empty string id.")
            if _contains_forbidden_identity_fields(proj):
                return _validation_error("Identity fields are not permitted in matcher requests.")
            if not _validate_str_list(proj.get("skillIds", []), max_len=50):
                return _validation_error(f"projects[{idx}].skillIds must be a list of strings.")
            if proj.get("preferredExperience", "any") not in VALID_PREFERRED_EXPERIENCE:
                return _validation_error(f"Invalid projects[{idx}].preferredExperience.")

        results = rank_projects(user, projects, limit=limit)
        return jsonify({"scoringVersion": SCORING_VERSION, "results": results}), 200

    @app.errorhandler(413)
    def payload_too_large(_err: HTTPException) -> tuple[Any, int]:
        return (
            jsonify(
                {
                    "error": {
                        "code": "VALIDATION_ERROR",
                        "message": "Request payload exceeds the 2 MB limit.",
                    }
                }
            ),
            413,
        )

    @app.errorhandler(404)
    def not_found(_err: HTTPException) -> tuple[Any, int]:
        return (
            jsonify(
                {
                    "error": {
                        "code": "NOT_FOUND",
                        "message": "Endpoint not found.",
                    }
                }
            ),
            404,
        )

    @app.errorhandler(Exception)
    def unhandled_error(_err: Exception) -> tuple[Any, int]:
        app.logger.exception("Unhandled matcher error")
        return (
            jsonify(
                {
                    "error": {
                        "code": "INTERNAL_ERROR",
                        "message": "Unexpected matching service error.",
                    }
                }
            ),
            500,
        )

    return app
