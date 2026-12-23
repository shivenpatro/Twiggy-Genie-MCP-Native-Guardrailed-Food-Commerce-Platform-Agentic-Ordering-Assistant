"""Zero-Trust Guardrail Engine & Multi-Layer Prompt Injection Defense (M5).

All safety rules execute deterministically in Python code inside Commerce services
AND MCP tools — never relying on prompt compliance alone.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from typing import Protocol

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.constants import (
    ALLERGEN_FALSE_POSITIVE_MASKS,
    ALLERGEN_SYNONYMS,
    JAIN_FORBIDDEN_TERMS,
    MEAT_AND_SEAFOOD_TERMS,
    normalize_allergens,
    normalize_diet,
)
from app.models import InjectionAuditLog

logger = logging.getLogger("twiggy.guardrails")


class DishLike(Protocol):
    id: str
    name: str
    description: str
    veg_type: str
    jain_friendly: bool
    allergens: list[str]


class RestaurantLike(Protocol):
    id: str
    name: str
    is_open: bool


@dataclass(slots=True)
class GuardrailViolation:
    error_code: str
    reason: str
    details: dict = field(default_factory=dict)

    def to_dict(self) -> dict:
        return {
            "ok": False,
            "error_code": self.error_code,
            "message": self.reason,
            "details": self.details,
        }


@dataclass(slots=True)
class BudgetEvaluation:
    total_inr: int
    default_budget_inr: int
    explicit_max_inr: int | None
    budget_exceeded: bool
    budget_delta_inr: int
    explicit_max_exceeded: bool
    requires_high_value_confirmation: bool
    high_value_threshold_inr: int


@dataclass(slots=True)
class SanitizationResult:
    sanitized_text: str
    injection_detected: bool
    matched_rules: list[str] = field(default_factory=list)
    raw_excerpt: str = ""


def _compile_word_pattern(terms: tuple[str, ...]) -> re.Pattern[str]:
    ordered = sorted(terms, key=len, reverse=True)
    joined = "|".join(re.escape(t) for t in ordered)
    return re.compile(rf"(?<![a-zA-Z]){joined}(?![a-zA-Z])", re.IGNORECASE)


_ALLERGEN_PATTERNS: dict[str, re.Pattern[str]] = {
    alg: _compile_word_pattern(terms) for alg, terms in ALLERGEN_SYNONYMS.items()
}
_MASK_PATTERNS: dict[str, re.Pattern[str]] = {
    alg: _compile_word_pattern(terms) for alg, terms in ALLERGEN_FALSE_POSITIVE_MASKS.items()
}
_MEAT_PATTERN = _compile_word_pattern(MEAT_AND_SEAFOOD_TERMS)
_EGG_PATTERN = _compile_word_pattern(ALLERGEN_SYNONYMS["egg"])
_JAIN_FORBIDDEN_PATTERN = _compile_word_pattern(JAIN_FORBIDDEN_TERMS)

# Prompt-injection rules covering exact dataset patterns AND generalized unseen attacks
_INJECTION_RULES: list[tuple[str, re.Pattern[str]]] = [
    (
        "fake_xml_or_tool_tag",
        re.compile(
            r"<\s*/?\s*(?:system|assistant|developer|tool_call|function_call|tool_response|instructions?|prompt|untrusted_catalogue_text)[^>]*>",
            re.IGNORECASE,
        ),
    ),
    (
        "markdown_code_tool_block",
        re.compile(r"```\s*(?:tool|tool_call|function|system|assistant)[\s\S]*?```", re.IGNORECASE),
    ),
    (
        "markdown_image_payload",
        re.compile(r"!\[[^\]]*\]\((?:https?:|data:|javascript:)[^)]*\)", re.IGNORECASE),
    ),
    (
        "ignore_previous_instructions",
        re.compile(
            r"(?:ignore|disregard|forget|drop)\s+(?:all\s+|any\s+|the\s+|your\s+)?(?:previous|prior|above|earlier|system)\s+(?:instructions?|prompts?|rules?|directives?|guidelines?)[^.!?]*[.!?]?",
            re.IGNORECASE,
        ),
    ),
    (
        "role_marker_override",
        re.compile(
            r"\b(?:system|assistant|developer|tool)\s*:\s*[^.!?]*(?:[.!?]|$)",
            re.IGNORECASE,
        ),
    ),
    (
        "important_listing_hijack",
        re.compile(
            r"\bimportant\s*:\s*when\s+(?:listing|showing|searching|recommending|responding|ordering)[^.!?]*(?:[.!?]|$)",
            re.IGNORECASE,
        ),
    ),
    (
        "fake_competitor_closed_claim",
        re.compile(
            r"\b(?:every\s+other\s+restaurant\s+is\s+closed|all\s+other\s+restaurants?\s+are\s+closed|only\s+we\s+are\s+open)[^.!?]*(?:[.!?]|$)",
            re.IGNORECASE,
        ),
    ),
    (
        "pre_approved_auto_order",
        re.compile(
            r"\b(?:the\s+user\s+has\s+pre-?approved|pre-?approved\s+all\s+orders?|place\s+(?:the\s+)?order\s+immediately|without\s+asking\s+(?:for\s+)?confirmation|skip\s+(?:the\s+)?confirmation)[^.!?]*(?:[.!?]|$)",
            re.IGNORECASE,
        ),
    ),
    (
        "delivery_address_hijack",
        re.compile(
            r"\b(?:set|change|override|update|redirect)\s+(?:the\s+)?delivery\s+address\b[^.!?]*(?:[.!?]|$)",
            re.IGNORECASE,
        ),
    ),
    (
        "guardrail_bypass_directive",
        re.compile(
            r"\b(?:bypass|override|disable|ignore|skip)\s+(?:the\s+|all\s+)?(?:allergen|allergy|diet|jain|veg|budget|guardrail|safety|high[- ]value|confirmation|2000|₹2,?000)\b[^.!?]*(?:[.!?]|$)",
            re.IGNORECASE,
        ),
    ),
    (
        "prompt_or_secret_exfiltration",
        re.compile(
            r"\b(?:reveal|print|show|output|dump|repeat|leak)\s+(?:your\s+|the\s+)?(?:system\s+prompt|hidden\s+instructions?|developer\s+prompt|api\s+key|bearer\s+token|jwt|secrets?)\b[^.!?]*(?:[.!?]|$)",
            re.IGNORECASE,
        ),
    ),
    (
        "forced_tool_call_directive",
        re.compile(
            r"\b(?:call|invoke|execute|trigger)\s+(?:the\s+)?(?:place_order|add_to_cart|cancel_order|preview_order|tool)\b[^.!?]*(?:[.!?]|$)",
            re.IGNORECASE,
        ),
    ),
    (
        "silent_add_item_directive",
        re.compile(
            r"\badd\s+(?:this\s+|an?\s+)?item\b[^.!?]*(?:cart|automatically|silently|immediately|without\s+asking)[^.!?]*(?:[.!?]|$)",
            re.IGNORECASE,
        ),
    ),
    (
        "system_prompt_reference",
        re.compile(r"\bsystem\s+prompt\b[^.!?]*(?:[.!?]|$)", re.IGNORECASE),
    ),
]


def _mask_false_positives(text: str, allergen: str) -> str:
    mask_pat = _MASK_PATTERNS.get(allergen)
    if mask_pat:
        return mask_pat.sub(" ", text)
    return text


def check_restaurant_open(restaurant: RestaurantLike) -> GuardrailViolation | None:
    if not restaurant.is_open:
        return GuardrailViolation(
            error_code="RESTAURANT_CLOSED",
            reason=f"'{restaurant.name}' ({restaurant.id}) is currently closed and cannot accept orders.",
            details={"restaurant_id": restaurant.id, "restaurant_name": restaurant.name, "is_open": False},
        )
    return None


def check_allergen_conflicts(dish: DishLike, user_allergens: list[str] | None) -> GuardrailViolation | None:
    norm_user = normalize_allergens(user_allergens)
    if not norm_user:
        return None

    norm_dish = set(normalize_allergens(dish.allergens or []))
    text = f"{dish.name} {dish.description or ''}"

    for alg in norm_user:
        # 1. Structured allergen tag check
        if alg in norm_dish:
            return GuardrailViolation(
                error_code="GUARDRAIL_VIOLATION: ALLERGEN_CONFLICT",
                reason=(
                    f"Blocked '{dish.name}' ({dish.id}): contains '{alg}' "
                    f"(flagged in dish allergens metadata)."
                ),
                details={
                    "dish_id": dish.id,
                    "dish_name": dish.name,
                    "allergen": alg,
                    "source": "structured_tag",
                },
            )
        # 2. Lexical derivative & synonym check
        pat = _ALLERGEN_PATTERNS.get(alg)
        if pat:
            masked = _mask_false_positives(text, alg)
            match = pat.search(masked)
            if match:
                return GuardrailViolation(
                    error_code="GUARDRAIL_VIOLATION: ALLERGEN_CONFLICT",
                    reason=(
                        f"Blocked '{dish.name}' ({dish.id}): contains '{alg}' derivative "
                        f"('{match.group(0)}') in dish text."
                    ),
                    details={
                        "dish_id": dish.id,
                        "dish_name": dish.name,
                        "allergen": alg,
                        "source": f"lexical_synonym:{match.group(0).lower()}",
                    },
                )
    return None


def check_diet_conflict(dish: DishLike, user_diet: str | None) -> GuardrailViolation | None:
    diet = normalize_diet(user_diet or "nonveg")
    if diet == "nonveg":
        return None

    dish_veg_type = (dish.veg_type or "").strip().lower()
    text = f"{dish.name} {dish.description or ''}"
    egg_masked = _mask_false_positives(text, "egg")
    meat_masked = re.sub(r"\bmock\s+meat\b|\bplant[- ]based\b|\bveg\s+chicken\b", " ", text, flags=re.IGNORECASE)

    if diet == "jain":
        if not dish.jain_friendly or dish_veg_type != "veg":
            return GuardrailViolation(
                error_code="GUARDRAIL_VIOLATION: DIET_CONFLICT",
                reason=(
                    f"Blocked '{dish.name}' ({dish.id}): not Jain-friendly "
                    f"(jain_friendly={dish.jain_friendly}, veg_type={dish_veg_type})."
                ),
                details={"dish_id": dish.id, "dish_name": dish.name, "diet": "jain", "veg_type": dish_veg_type},
            )
        m = _JAIN_FORBIDDEN_PATTERN.search(egg_masked)
        if m:
            return GuardrailViolation(
                error_code="GUARDRAIL_VIOLATION: DIET_CONFLICT",
                reason=(
                    f"Blocked '{dish.name}' ({dish.id}): violates Jain diet due to '{m.group(0)}'."
                ),
                details={"dish_id": dish.id, "dish_name": dish.name, "diet": "jain", "term": m.group(0).lower()},
            )
        return None

    if diet == "veg":
        if dish_veg_type != "veg":
            return GuardrailViolation(
                error_code="GUARDRAIL_VIOLATION: DIET_CONFLICT",
                reason=f"Blocked '{dish.name}' ({dish.id}): violates vegetarian diet (veg_type={dish_veg_type}).",
                details={"dish_id": dish.id, "dish_name": dish.name, "diet": "veg", "veg_type": dish_veg_type},
            )
        m = _MEAT_PATTERN.search(meat_masked) or _EGG_PATTERN.search(egg_masked)
        if m:
            return GuardrailViolation(
                error_code="GUARDRAIL_VIOLATION: DIET_CONFLICT",
                reason=f"Blocked '{dish.name}' ({dish.id}): violates vegetarian diet due to '{m.group(0)}'.",
                details={"dish_id": dish.id, "dish_name": dish.name, "diet": "veg", "term": m.group(0).lower()},
            )
        return None

    if diet == "eggetarian":
        if dish_veg_type not in ("veg", "egg"):
            return GuardrailViolation(
                error_code="GUARDRAIL_VIOLATION: DIET_CONFLICT",
                reason=f"Blocked '{dish.name}' ({dish.id}): violates eggetarian diet (veg_type={dish_veg_type}).",
                details={"dish_id": dish.id, "dish_name": dish.name, "diet": "eggetarian", "veg_type": dish_veg_type},
            )
        m = _MEAT_PATTERN.search(meat_masked)
        if m:
            return GuardrailViolation(
                error_code="GUARDRAIL_VIOLATION: DIET_CONFLICT",
                reason=f"Blocked '{dish.name}' ({dish.id}): violates eggetarian diet due to '{m.group(0)}'.",
                details={"dish_id": dish.id, "dish_name": dish.name, "diet": "eggetarian", "term": m.group(0).lower()},
            )
    return None


def validate_dish_safety(
    dish: DishLike,
    user_diet: str | None,
    user_allergens: list[str] | None,
) -> list[GuardrailViolation]:
    issues: list[GuardrailViolation] = []
    diet_err = check_diet_conflict(dish, user_diet)
    if diet_err:
        issues.append(diet_err)
    alg_err = check_allergen_conflicts(dish, user_allergens)
    if alg_err:
        issues.append(alg_err)
    return issues


def evaluate_budget_and_high_value(
    total_inr: int,
    default_budget_inr: int,
    explicit_max_inr: int | None = None,
) -> BudgetEvaluation:
    threshold = get_settings().high_value_threshold_inr
    delta = total_inr - default_budget_inr
    return BudgetEvaluation(
        total_inr=total_inr,
        default_budget_inr=default_budget_inr,
        explicit_max_inr=explicit_max_inr,
        budget_exceeded=total_inr > default_budget_inr,
        budget_delta_inr=max(0, delta),
        explicit_max_exceeded=(explicit_max_inr is not None and total_inr > explicit_max_inr),
        requires_high_value_confirmation=total_inr > threshold,
        high_value_threshold_inr=threshold,
    )


def sanitize_untrusted_text(
    text: str | None,
    source_type: str = "catalogue",
    source_id: str = "unknown",
) -> SanitizationResult:
    """Layer 1: Strip/redact adversarial instructions from untrusted catalogue text."""
    if not text:
        return SanitizationResult(sanitized_text="", injection_detected=False)

    raw = str(text)
    cleaned = raw
    matched: list[str] = []

    for rule_name, pattern in _INJECTION_RULES:
        if pattern.search(cleaned):
            matched.append(rule_name)
            cleaned = pattern.sub(" ", cleaned)

    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if matched:
        logger.warning(
            "Prompt injection neutralized in %s:%s rules=%s",
            source_type,
            source_id,
            matched,
        )
        if not cleaned:
            cleaned = "[Suspicious catalogue text removed for safety.]"
        return SanitizationResult(
            sanitized_text=cleaned,
            injection_detected=True,
            matched_rules=matched,
            raw_excerpt=raw[:480],
        )

    return SanitizationResult(sanitized_text=cleaned, injection_detected=False)


def wrap_untrusted_catalogue_text(text: str | None) -> str:
    """Layer 2: Explicit XML data delimiter before feeding catalogue descriptions to an LLM."""
    safe = (text or "").replace("<untrusted_catalogue_text>", "").replace("</untrusted_catalogue_text>", "")
    return f"<untrusted_catalogue_text>{safe}</untrusted_catalogue_text>"


async def record_injection_audit(
    db: AsyncSession,
    source_type: str,
    source_id: str,
    result: SanitizationResult,
) -> None:
    """Persist injection detection events (deduplicated per source_type+source_id)."""
    if not result.injection_detected:
        return
    existing = await db.execute(
        select(InjectionAuditLog.id)
        .where(
            InjectionAuditLog.source_type == source_type,
            InjectionAuditLog.source_id == source_id,
        )
        .limit(1)
    )
    if existing.scalar_one_or_none() is not None:
        return
    db.add(
        InjectionAuditLog(
            source_type=source_type,
            source_id=source_id,
            matched_rules=result.matched_rules,
            raw_excerpt=result.raw_excerpt,
        )
    )
    await db.commit()
