"""AXORA v1 deterministic NLP-assisted ranking engine.

Implements PRD.md §5.4 and architecture.md §6:
- Formula: 0.45*skill + 0.20*text + 0.15*interest + 0.10*experience + 0.10*availability
- Special token preservation for C, C++, C#, .NET, and Node.js
- Relevance cutoff: skill > 0 or text >= 0.05
- Deterministic tie-breaking: score desc, skill desc, id asc
"""

from __future__ import annotations

import math
import re
from typing import Any

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

EXPERIENCE_LEVEL_MAP: dict[str, int] = {
    "beginner": 1,
    "intermediate": 2,
    "advanced": 3,
}

VALID_PREFERRED_EXPERIENCE = {"any", "beginner", "intermediate", "advanced"}
FORBIDDEN_IDENTITY_KEYS = {"name", "email", "gender", "college", "reputation"}

WEIGHT_SKILL = 0.45
WEIGHT_TEXT = 0.20
WEIGHT_INTEREST = 0.15
WEIGHT_EXPERIENCE = 0.10
WEIGHT_AVAILABILITY = 0.10
MIN_TEXT_THRESHOLD = 0.05

# Pre-substitution patterns preserve languages/frameworks broken by default sklearn tokenizers.
_SPECIAL_TOKEN_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"(?<![a-z0-9_])c\+\+(?![a-z0-9_+])", re.IGNORECASE), " tok_cpp "),
    (re.compile(r"(?<![a-z0-9_])c#(?![a-z0-9_#])", re.IGNORECASE), " tok_csharp "),
    (re.compile(r"(?<![a-z0-9_])\.net(?![a-z0-9_])", re.IGNORECASE), " tok_dotnet "),
    (re.compile(r"(?<![a-z0-9_])node\.js(?![a-z0-9_])", re.IGNORECASE), " tok_nodejs "),
    (re.compile(r"(?<![a-z0-9_+#.])c(?![a-z0-9_+#])", re.IGNORECASE), " tok_lang_c "),
]

_WHITESPACE_RE = re.compile(r"\s+")


def preprocess_text(raw_text: Any) -> str:
    """Lowercase, preserve special tech tokens, and normalize whitespace."""
    if not isinstance(raw_text, str):
        return ""
    text = raw_text.strip().lower()
    if not text:
        return ""
    for pattern, replacement in _SPECIAL_TOKEN_PATTERNS:
        text = pattern.sub(replacement, text)
    return _WHITESPACE_RE.sub(" ", text).strip()


def compute_text_similarities(anchor_text: str, item_texts: list[str]) -> list[float]:
    """Compute TF-IDF cosine similarity between anchor and each item.

    Per architecture.md §6:
    - Fitted per request on anchor + candidate pool
    - English stop words, word 1-2 grams, sublinear TF
    - Empty anchor or empty item text returns 0.0 without error
    """
    if not item_texts:
        return []

    clean_anchor = preprocess_text(anchor_text)
    if not clean_anchor:
        return [0.0] * len(item_texts)

    clean_items = [preprocess_text(t) for t in item_texts]
    non_empty_indices = [idx for idx, txt in enumerate(clean_items) if txt]
    if not non_empty_indices:
        return [0.0] * len(item_texts)

    corpus = [clean_anchor] + [clean_items[idx] for idx in non_empty_indices]
    vectorizer = TfidfVectorizer(
        lowercase=False,
        stop_words="english",
        ngram_range=(1, 2),
        sublinear_tf=True,
        token_pattern=r"(?u)\b[a-z0-9_]+\b",
    )

    try:
        matrix = vectorizer.fit_transform(corpus)
    except ValueError:
        # Empty vocabulary (e.g. only stop words)
        return [0.0] * len(item_texts)

    if matrix.shape[1] == 0:
        return [0.0] * len(item_texts)

    sims = cosine_similarity(matrix[0:1], matrix[1:]).flatten()
    scores = [0.0] * len(item_texts)
    for pos, item_idx in enumerate(non_empty_indices):
        val = float(sims[pos])
        if math.isnan(val) or math.isinf(val) or val < 0.0:
            val = 0.0
        elif val > 1.0:
            val = 1.0
        scores[item_idx] = val
    return scores


def compute_skill_factor(
    required_skill_ids: list[str], candidate_skill_ids: list[str]
) -> tuple[float, list[str], list[str]]:
    """Return (skill_ratio, matched_ids, missing_ids) preserving required order."""
    candidate_set = {str(s) for s in candidate_skill_ids}
    matched: list[str] = []
    missing: list[str] = []
    for req_id in required_skill_ids:
        sid = str(req_id)
        if sid in candidate_set:
            matched.append(sid)
        else:
            missing.append(sid)
    if not required_skill_ids:
        return 0.0, matched, missing
    return len(matched) / len(required_skill_ids), matched, missing


def compute_interest_factor(domain: str, interests: list[str]) -> float:
    return 1.0 if domain and domain in set(interests) else 0.0


def compute_experience_factor(
    candidate_level: str | None, preferred_experience: str | None
) -> float:
    pref = preferred_experience or "any"
    if pref == "any":
        return 1.0
    cand_val = EXPERIENCE_LEVEL_MAP.get(candidate_level or "")
    pref_val = EXPERIENCE_LEVEL_MAP.get(pref)
    if cand_val is None or pref_val is None:
        return 0.0
    gap = abs(cand_val - pref_val)
    return max(0.0, 1.0 - 0.5 * gap)


def compute_availability_factor(
    candidate_hours: int | float | None, project_hours: int | float | None
) -> float:
    if not candidate_hours or not project_hours or project_hours <= 0:
        return 0.0
    return min(1.0, max(0.0, float(candidate_hours) / float(project_hours)))


def compute_final_score(
    *,
    skill: float,
    text: float,
    interest: float,
    experience: float,
    availability: float,
) -> float:
    return (
        WEIGHT_SKILL * skill
        + WEIGHT_TEXT * text
        + WEIGHT_INTEREST * interest
        + WEIGHT_EXPERIENCE * experience
        + WEIGHT_AVAILABILITY * availability
    )


def _round_factor(value: float) -> float:
    return round(float(value), 4)


def rank_candidates(
    project: dict[str, Any], candidates: list[dict[str, Any]], limit: int = 20
) -> list[dict[str, Any]]:
    """Rank eligible candidates for a single project."""
    if not candidates:
        return []

    req_skills = [str(s) for s in project.get("skillIds", [])]
    domain = str(project.get("domain", ""))
    pref_exp = str(project.get("preferredExperience", "any"))
    proj_hours = project.get("hoursPerWeek", 0)
    text_scores = compute_text_similarities(
        project.get("text", ""),
        [str(c.get("text", "")) for c in candidates],
    )

    ranked: list[tuple[float, float, str, dict[str, Any]]] = []
    for idx, cand in enumerate(candidates):
        cand_id = str(cand["id"])
        skill_score, matched, missing = compute_skill_factor(
            req_skills, cand.get("skillIds", [])
        )
        text_score = text_scores[idx]
        if skill_score <= 0.0 and text_score < MIN_TEXT_THRESHOLD:
            continue

        interest_score = compute_interest_factor(domain, cand.get("interests", []))
        experience_score = compute_experience_factor(
            cand.get("experienceLevel"), pref_exp
        )
        availability_score = compute_availability_factor(
            cand.get("hoursPerWeek"), proj_hours
        )
        final_score = compute_final_score(
            skill=skill_score,
            text=text_score,
            interest=interest_score,
            experience=experience_score,
            availability=availability_score,
        )

        entry = {
            "id": cand_id,
            "score": round(final_score, 6),
            "breakdown": {
                "skill": _round_factor(skill_score),
                "text": _round_factor(text_score),
                "interest": _round_factor(interest_score),
                "experience": _round_factor(experience_score),
                "availability": _round_factor(availability_score),
            },
            "matchedSkillIds": matched,
            "missingSkillIds": missing,
        }
        ranked.append((round(final_score, 12), round(skill_score, 12), cand_id, entry))

    # Deterministic tie-breaking: score desc, skill desc, id asc
    ranked.sort(key=lambda item: (-item[0], -item[1], item[2]))
    return [item[3] for item in ranked[:limit]]


def rank_projects(
    user: dict[str, Any], projects: list[dict[str, Any]], limit: int = 20
) -> list[dict[str, Any]]:
    """Rank recruiting projects for a single user."""
    if not projects:
        return []

    user_skills = [str(s) for s in user.get("skillIds", [])]
    user_interests = [str(i) for i in user.get("interests", [])]
    user_exp = user.get("experienceLevel")
    user_hours = user.get("hoursPerWeek", 0)
    text_scores = compute_text_similarities(
        user.get("text", ""),
        [str(p.get("text", "")) for p in projects],
    )

    ranked: list[tuple[float, float, str, dict[str, Any]]] = []
    for idx, proj in enumerate(projects):
        proj_id = str(proj["id"])
        req_skills = [str(s) for s in proj.get("skillIds", [])]
        skill_score, matched, missing = compute_skill_factor(req_skills, user_skills)
        text_score = text_scores[idx]
        if skill_score <= 0.0 and text_score < MIN_TEXT_THRESHOLD:
            continue

        interest_score = compute_interest_factor(
            str(proj.get("domain", "")), user_interests
        )
        experience_score = compute_experience_factor(
            user_exp, proj.get("preferredExperience", "any")
        )
        availability_score = compute_availability_factor(
            user_hours, proj.get("hoursPerWeek", 0)
        )
        final_score = compute_final_score(
            skill=skill_score,
            text=text_score,
            interest=interest_score,
            experience=experience_score,
            availability=availability_score,
        )

        entry = {
            "id": proj_id,
            "score": round(final_score, 6),
            "breakdown": {
                "skill": _round_factor(skill_score),
                "text": _round_factor(text_score),
                "interest": _round_factor(interest_score),
                "experience": _round_factor(experience_score),
                "availability": _round_factor(availability_score),
            },
            "matchedSkillIds": matched,
            "missingSkillIds": missing,
        }
        ranked.append((round(final_score, 12), round(skill_score, 12), proj_id, entry))

    ranked.sort(key=lambda item: (-item[0], -item[1], item[2]))
    return [item[3] for item in ranked[:limit]]
