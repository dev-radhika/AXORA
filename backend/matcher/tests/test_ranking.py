"""Tests for AXORA Python matching endpoints and v1 ranking formula."""

from __future__ import annotations

import math

import pytest

from app import create_app
from app.config import MatcherConfig
from app.ranking import (
    compute_availability_factor,
    compute_experience_factor,
    compute_final_score,
    preprocess_text,
)

TEST_KEY = "test-matcher-key-at-least-32-characters-long"


@pytest.fixture()
def client():
    app = create_app(MatcherConfig(api_key=TEST_KEY, port=5000, log_level="WARNING"))
    app.config["TESTING"] = True
    with app.test_client() as test_client:
        yield test_client


def auth_headers() -> dict[str, str]:
    return {"X-Matcher-Key": TEST_KEY}


def test_ac_mat_4_3_rejects_missing_or_wrong_api_key(client):
    payload = {
        "scoringVersion": "v1",
        "limit": 20,
        "project": {
            "text": "web api",
            "skillIds": ["s1"],
            "domain": "web",
            "preferredExperience": "any",
            "hoursPerWeek": 8,
        },
        "candidates": [],
    }
    res_missing = client.post("/v1/rank/candidates", json=payload)
    assert res_missing.status_code == 401
    res_wrong = client.post(
        "/v1/rank/candidates",
        json=payload,
        headers={"X-Matcher-Key": "wrong-key"},
    )
    assert res_wrong.status_code == 401


def test_ac_mat_1_3_exact_score_example_gives_83():
    final = compute_final_score(
        skill=1.0,
        text=0.40,
        interest=1.0,
        experience=1.0,
        availability=0.5,
    )
    assert math.isclose(final, 0.83, rel_tol=1e-9)
    assert round(final * 100) == 83


def test_ac_mat_1_6_and_1_7_experience_and_availability_factors():
    assert compute_experience_factor("beginner", "any") == 1.0
    assert compute_experience_factor("intermediate", "intermediate") == 1.0
    assert compute_experience_factor("beginner", "intermediate") == 0.5
    assert compute_experience_factor("advanced", "intermediate") == 0.5
    assert compute_experience_factor("beginner", "advanced") == 0.0
    assert compute_availability_factor(4, 8) == 0.5
    assert compute_availability_factor(20, 8) == 1.0


def test_special_tokens_c_cpp_csharp_dotnet_nodejs_are_preserved():
    assert "tok_lang_c" in preprocess_text("Systems programming in C and Linux")
    assert "tok_cpp" in preprocess_text("Modern C++ engines")
    assert "tok_csharp" in preprocess_text("Enterprise C# services")
    assert "tok_dotnet" in preprocess_text("Backend with .NET runtime")
    assert "tok_nodejs" in preprocess_text("APIs built in Node.js")
    assert "tok_lang_c" not in preprocess_text("Modern C++ and C#")


def test_ac_mat_1_2_1_4_1_5_1_8_candidates_ranking_and_tie_breaking(client):
    payload = {
        "scoringVersion": "v1",
        "limit": 20,
        "project": {
            "text": "Node.js backend API with C++ worker and .NET integration",
            "skillIds": ["s1", "s2", "s3", "s4"],
            "domain": "web",
            "preferredExperience": "intermediate",
            "hoursPerWeek": 8,
        },
        "candidates": [
            {
                "id": "u_full",
                "text": "Node.js backend API with C++ worker and .NET integration",
                "skillIds": ["s1", "s2", "s3", "s4"],
                "interests": ["web"],
                "experienceLevel": "intermediate",
                "hoursPerWeek": 8,
            },
            {
                "id": "u_one",
                "text": "Node.js backend API with C++ worker and .NET integration",
                "skillIds": ["s1"],
                "interests": ["web"],
                "experienceLevel": "intermediate",
                "hoursPerWeek": 8,
            },
            {
                "id": "u_empty_text",
                "text": "",
                "skillIds": ["s1", "s2"],
                "interests": ["web"],
                "experienceLevel": "intermediate",
                "hoursPerWeek": 8,
            },
            {
                "id": "u_tie_b",
                "text": "",
                "skillIds": ["s1"],
                "interests": ["web"],
                "experienceLevel": "intermediate",
                "hoursPerWeek": 8,
            },
            {
                "id": "u_tie_a",
                "text": "",
                "skillIds": ["s1"],
                "interests": ["web"],
                "experienceLevel": "intermediate",
                "hoursPerWeek": 8,
            },
            {
                "id": "u_excluded",
                "text": "gardening ceramics poetry",
                "skillIds": ["s99"],
                "interests": ["design"],
                "experienceLevel": "beginner",
                "hoursPerWeek": 2,
            },
        ],
    }

    res = client.post("/v1/rank/candidates", json=payload, headers=auth_headers())
    assert res.status_code == 200
    results = res.get_json()["results"]
    ids = [r["id"] for r in results]

    assert "u_excluded" not in ids
    assert ids[0] == "u_full"
    assert ids.index("u_full") < ids.index("u_one")

    empty_entry = next(r for r in results if r["id"] == "u_empty_text")
    assert empty_entry["breakdown"]["text"] == 0.0

    # Deterministic tie-breaking: u_tie_a before u_tie_b
    assert ids.index("u_tie_a") < ids.index("u_tie_b")


def test_rank_projects_endpoint_and_limits_and_fairness(client):
    res_too_many = client.post(
        "/v1/rank/candidates",
        json={
            "scoringVersion": "v1",
            "limit": 20,
            "project": {
                "text": "api",
                "skillIds": ["s1"],
                "domain": "web",
                "preferredExperience": "any",
                "hoursPerWeek": 8,
            },
            "candidates": [
                {
                    "id": f"u{i}",
                    "text": "api",
                    "skillIds": ["s1"],
                    "interests": ["web"],
                    "experienceLevel": "beginner",
                    "hoursPerWeek": 4,
                }
                for i in range(501)
            ],
        },
        headers=auth_headers(),
    )
    assert res_too_many.status_code == 400

    res_identity = client.post(
        "/v1/rank/candidates",
        json={
            "scoringVersion": "v1",
            "limit": 20,
            "project": {
                "text": "api",
                "skillIds": ["s1"],
                "domain": "web",
                "preferredExperience": "any",
                "hoursPerWeek": 8,
            },
            "candidates": [
                {
                    "id": "u1",
                    "name": "Should Not Be Sent",
                    "text": "api",
                    "skillIds": ["s1"],
                    "interests": ["web"],
                    "experienceLevel": "beginner",
                    "hoursPerWeek": 4,
                }
            ],
        },
        headers=auth_headers(),
    )
    assert res_identity.status_code == 400

    res_projects = client.post(
        "/v1/rank/projects",
        json={
            "scoringVersion": "v1",
            "limit": 20,
            "user": {
                "text": "C# and .NET backend developer",
                "skillIds": ["s1", "s2"],
                "interests": ["web"],
                "experienceLevel": "intermediate",
                "hoursPerWeek": 10,
            },
            "projects": [
                {
                    "id": "p1",
                    "text": "C# .NET API",
                    "skillIds": ["s1", "s2"],
                    "domain": "web",
                    "preferredExperience": "intermediate",
                    "hoursPerWeek": 8,
                },
                {
                    "id": "p2",
                    "text": "unrelated botany",
                    "skillIds": ["s9"],
                    "domain": "other",
                    "preferredExperience": "advanced",
                    "hoursPerWeek": 20,
                },
            ],
        },
        headers=auth_headers(),
    )
    assert res_projects.status_code == 200
    results = res_projects.get_json()["results"]
    assert [r["id"] for r in results] == ["p1"]
