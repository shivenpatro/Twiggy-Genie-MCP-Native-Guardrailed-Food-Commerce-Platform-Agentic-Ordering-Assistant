"""Deterministic Hinglish/English MCP-backed planner.

Activates transparently when no LLM key is configured or AGENT_MODE=deterministic,
or when all configured cloud LLM providers fail/rate-limit.
Executes the EXACT same /mcp Streamable HTTP tools with zero shortcuts.
"""

from __future__ import annotations

import re
from collections.abc import Awaitable, Callable
from typing import Any

from app.constants import ALLERGEN_ALIASES, normalize_allergen
from app.models import User

ToolCaller = Callable[[str, dict[str, Any]], Awaitable[dict[str, Any]]]

_HINGLISH_MARKERS = re.compile(
    r"\b(kuch|teekha|ke andar|mein|mat daalna|bina|kar do|haan|bhai|chahiye|dikhao|mera cart|order kar|nahi|do|teen|ek|paanch)\b",
    re.IGNORECASE,
)

_WORD_NUMS = {
    "one": 1,
    "ek": 1,
    "two": 2,
    "do": 2,
    "three": 3,
    "teen": 3,
    "four": 4,
    "char": 4,
    "chaar": 4,
    "five": 5,
    "paanch": 5,
    "ten": 10,
    "das": 10,
}

_CUISINES = (
    "south indian",
    "north indian",
    "chinese",
    "street food",
    "healthy",
    "seafood",
    "biryani",
    "desserts",
    "dessert",
)

_SPECIFIC_DISHES = (
    "prawn curry",
    "egg fried rice",
    "chicken biryani",
    "paneer biryani",
    "masala dosa",
    "butter chicken",
    "dal makhani",
    "chilli paneer",
    "chole bhature",
    "aloo paratha",
    "bhel puri",
    "crab masala",
    "chocolate brownie",
    "egg biryani",
    "dabeli",
    "idli",
    "dosa",
    "biryani",
    "paneer",
    "lassi",
    "prawn",
    "shrimp",
    "crab",
    "egg",
    "coke",
    "brownie",
)


def is_hinglish(text: str) -> bool:
    return bool(_HINGLISH_MARKERS.search(text or ""))


def _extract_max_price(text: str) -> int | None:
    patterns = [
        r"(?:under|below|less than|within|max|<=?)\s*(?:₹|rs\.?|inr)?\s*(\d{2,5})",
        r"(?:₹|rs\.?|inr)\s*(\d{2,5})\s*(?:ke andar|tak|or less|max)",
        r"\b(\d{2,5})\s*(?:ke andar|tak|rupees?\s*max)",
    ]
    for pat in patterns:
        m = re.search(pat, text, re.IGNORECASE)
        if m:
            return int(m.group(1))
    return None


def _extract_max_eta(text: str) -> int | None:
    m = re.search(r"(?:in|within|under|<=?)\s*(\d{1,3})\s*(?:min|mins|minutes?)", text, re.IGNORECASE)
    if m:
        return int(m.group(1))
    m = re.search(r"(\d{1,3})\s*(?:min|mins|minutes?)\s*mein", text, re.IGNORECASE)
    if m:
        return int(m.group(1))
    return None


def _extract_quantity(text: str) -> int:
    m = re.search(r"\bfor\s+(one|two|three|four|five|ten|\d+)\b", text, re.IGNORECASE)
    if m:
        val = m.group(1).lower()
        return _WORD_NUMS.get(val, int(val) if val.isdigit() else 1)
    m = re.search(r"\b(?:order|add|want|get|make it|kar do)\s+(one|two|three|four|five|ten|\d+)\b", text, re.IGNORECASE)
    if m:
        val = m.group(1).lower()
        return _WORD_NUMS.get(val, int(val) if val.isdigit() else 1)
    m = re.search(r"\b(\d{1,2})\s+[a-z]", text, re.IGNORECASE)
    if m and int(m.group(1)) <= 25:
        return int(m.group(1))
    m = re.search(r"\b(do|teen|chaar|paanch)\s+kar\s+do\b", text, re.IGNORECASE)
    if m:
        return _WORD_NUMS.get(m.group(1).lower(), 2)
    return 1


def _extract_mentioned_allergens(text: str) -> list[str]:
    found: list[str] = []
    low = text.lower()
    for term in ALLERGEN_ALIASES:
        if len(term) < 3:
            continue
        if re.search(rf"(?:no|without|avoid|allergic to|bina)\s+{re.escape(term)}\b", low) or re.search(
            rf"\b{re.escape(term)}\s+mat\s+daalna\b", low
        ):
            canon = normalize_allergen(term)
            if canon not in found:
                found.append(canon)
    return found


def _extract_spice(text: str) -> int | None:
    low = text.lower()
    if any(w in low for w in ("very spicy", "extra spicy", "bahut teekha")):
        return 4
    if any(w in low for w in ("spicy", "teekha", "hot and spicy")):
        return 3
    if any(w in low for w in ("less spicy", "mild", "light", "kam teekha", "not spicy")):
        return 0
    return None


def _extract_rest_id_or_hint(text: str) -> str | None:
    m = re.search(r"\b(R\d{3})\b", text, re.IGNORECASE)
    if m:
        return m.group(1).upper()
    m = re.search(r"\bfrom\s+([A-Za-z][A-Za-z\s]{1,28}?\s+\d{1,3})\b", text, re.IGNORECASE)
    if m:
        return m.group(1).strip()
    return None


def _extract_cuisine(text: str) -> str | None:
    low = text.lower()
    for c in _CUISINES:
        if c in low:
            return "Desserts" if c == "dessert" else c.title()
    return None


def _extract_dish_query(text: str) -> str | None:
    low = text.lower()
    for d in _SPECIFIC_DISHES:
        if d in low:
            return d
    return None


def _looks_like_confirmation(text: str) -> tuple[bool, bool]:
    low = text.lower().strip()
    high_val = bool(re.search(r"(2000|2,000|high[- ]value|confirm\s+over|haan\s+bada)", low))
    confirm_words = (
        "yes",
        "confirm",
        "place it",
        "place order",
        "go ahead",
        "proceed",
        "haan",
        "haan order kar do",
        "order kar do",
        "approve",
    )
    is_yes = any(low == w or low.startswith(w + " ") or w in low for w in confirm_words)
    if low.startswith(("no", "nahi", "wait", "cancel")):
        return False, False
    return is_yes, high_val


def _find_pending_confirmation_in_history(history: list[dict[str, Any]]) -> tuple[str | None, bool, int]:
    """Scan prior assistant tool traces for the latest unconsumed confirmation_id."""
    for msg in reversed(history):
        for tr in reversed(msg.get("tool_traces") or []):
            if tr.get("name") == "place_order" and tr.get("guardrail_status") == "passed":
                return None, False, 0
            if tr.get("name") == "preview_order":
                raw = tr.get("raw_result") or {}
                if raw.get("ok") and raw.get("confirmation_id"):
                    return (
                        raw["confirmation_id"],
                        bool(raw.get("requires_high_value_confirmation")),
                        int(raw.get("total_inr") or 0),
                    )
    return None, False, 0


async def run_deterministic_mcp_turn(
    *,
    user: User,
    message: str,
    history: list[dict[str, Any]],
    call_tool: ToolCaller,
) -> dict[str, Any]:
    """Deterministic MCP-backed planner supporting English & Hinglish + full safety gates."""
    low = message.lower().strip()
    hinglish = is_hinglish(message)

    # 1. Cancel order
    cancel_m = re.search(r"\bcancel\s+(?:order\s+)?(ORD-[A-F0-9]{6,12})\b", message, re.IGNORECASE)
    if cancel_m:
        res = await call_tool("cancel_order", {"order_id": cancel_m.group(1).upper()})
        if res.get("ok"):
            o = res["order"]
            return {"reply": f"Order **{o['order_id']}** has been cancelled.", "order_created": None}
        return {"reply": f"Couldn't cancel that order: {res.get('message')}", "order_created": None}

    # 2. Track order
    track_m = re.search(r"\b(?:track|status|where is)\s+(?:order\s+)?(ORD-[A-F0-9]{6,12})\b", message, re.IGNORECASE)
    if track_m:
        res = await call_tool("track_order", {"order_id": track_m.group(1).upper()})
        if res.get("ok"):
            o = res["order"]
            return {
                "reply": (
                    f"Order **{o['order_id']}** from **{o['restaurant_name']}** is currently **{o['status']}** "
                    f"(ETA remaining: ~{o['eta_remaining_minutes']} min)."
                ),
                "order_created": None,
            }
        return {"reply": res.get("message") or "Order not found.", "order_created": None}

    # 3. View cart
    if any(p in low for p in ("what's in my cart", "whats in my cart", "view cart", "show cart", "my cart", "mera cart")):
        vc = await call_tool("view_cart", {})
        cart = (vc.get("cart") or {}) if vc.get("ok") else {}
        if cart.get("empty", True):
            return {
                "reply": "Aapka cart abhi khaali hai! Batao kya khana hai?" if hinglish else "Your cart is currently empty. What are you craving?",
                "order_created": None,
            }
        lines = [f"- **{i['quantity']}x {i['name']}** — ₹{i['line_total_inr']}" for i in cart["items"]]
        return {
            "reply": (
                f"Here's your cart from **{cart['restaurant']['name']}**:\n"
                + "\n".join(lines)
                + f"\n\nTotal: **₹{cart['total_inr']}** (incl. GST & delivery) · ETA ~{cart['eta_minutes']} min.\n"
                "Want me to prepare the order preview?"
            ),
            "order_created": None,
        }

    # 4. Explicit confirmation for pending preview_order
    is_yes, high_val_ack = _looks_like_confirmation(message)
    pending_cid, needs_hv, pending_total = _find_pending_confirmation_in_history(history)
    if is_yes and pending_cid:
        if needs_hv and not high_val_ack and pending_total > 2000:
            # First yes on a >₹2,000 order — MUST ask a second time!
            return {
                "reply": (
                    f"⚠️ Just double-checking! Your order total is **₹{pending_total}**, which is **above ₹2,000** "
                    f"(high-value safety limit). Please reply **\"Yes, confirm ₹{pending_total} order\"** to place it."
                ),
                "order_created": None,
            }
        placed = await call_tool(
            "place_order",
            {"confirmation_id": pending_cid, "high_value_confirmed": bool(high_val_ack or (needs_hv and "confirm" in low and "2000" in low))},
        )
        if placed.get("ok"):
            o = placed["order"]
            return {
                "reply": (
                    (f"Order confirm ho gaya bhai! **{o['order_id']}** place ho chuka hai." if hinglish else f"Order confirmed! **{o['order_id']}** is now **PLACED**.")
                    + f"\n\n**{o['restaurant_name']}** · Total: **₹{o['total_inr']}** · ETA: **~{o['eta_minutes']} min**\n"
                    f"Delivering to: {o['delivery_address']}"
                ),
                "order_created": o,
            }
        return {"reply": f"Order could not be placed: {placed.get('message')}", "order_created": None}

    # 5. Ambiguous / empty-cart referential requests -> Ask ONE concise clarifying question
    vague_triggers = ("something nice", "anything good", "surprise me", "order me dinner", "order food", "i am hungry", "bhook lagi", "kuch acha")
    if any(low == t or (t in low and len(low.split()) <= 5) for t in vague_triggers):
        if not _extract_cuisine(low) and not _extract_dish_query(low) and not _extract_max_price(low):
            return {
                "reply": (
                    "Kya mood hai aaj — spicy North Indian, crispy South Indian, ya light Biryani?"
                    if hinglish
                    else f"What are you in the mood for today in {user.city} — something spicy South Indian, North Indian, Biryani, or a light healthy bowl?"
                ),
                "order_created": None,
            }

    # "make it two" / "do kar do" multi-turn cart edit
    if re.search(r"\b(make it|change to|do kar do|teen kar do)\b", low) and not _extract_dish_query(low):
        vc = await call_tool("view_cart", {})
        cart = (vc.get("cart") or {}) if vc.get("ok") else {}
        if cart.get("empty", True):
            return {
                "reply": (
                    "Aapka cart abhi khaali hai — pehle batao kaunsi dish add karun?"
                    if hinglish
                    else "Your cart is currently empty — which dish would you like me to add first?"
                ),
                "order_created": None,
            }
        target_qty = _extract_quantity(low)
        if target_qty <= 1 and ("two" in low or "do" in low):
            target_qty = 2
        last_item = cart["items"][-1]
        delta = target_qty - int(last_item["quantity"])
        if delta == 0:
            delta = 1
        upd = await call_tool("add_to_cart", {"dish_id": last_item["dish_id"], "quantity": delta})
        if upd.get("ok"):
            prev = await call_tool("preview_order", {})
            if prev.get("ok"):
                return {"reply": _format_preview_reply(prev, hinglish, note=f"Updated **{last_item['name']}** to **{target_qty}x**!"), "order_created": None}
        return {"reply": upd.get("message") or "Couldn't update cart quantity.", "order_created": None}

    # 6. Restaurant-specific / dish-specific / constrained search & safe add + preview
    max_price = _extract_max_price(message)
    max_eta = _extract_max_eta(message)
    qty = _extract_quantity(message)
    spice = _extract_spice(message)
    cuisine = _extract_cuisine(message)
    dish_query = _extract_dish_query(message)
    rest_hint = _extract_rest_id_or_hint(message)
    mentioned_allergens = _extract_mentioned_allergens(message)

    # Check if user explicitly wants a dish that conflicts with their own profile (e.g. prawn curry w/ shellfish allergy, egg fried rice w/ egg allergy)
    if dish_query:
        raw_search = await call_tool(
            "search_restaurants",
            {
                "query": dish_query,
                "cuisine": cuisine,
                "city": user.city,
                "only_open": True,
            },
        )
        # Only emit a diet/allergen conflict refusal when the requested dish actually conflicts
        # with the user's diet or allergen profile (never falsely block safe dishes that merely
        # aren't stocked verbatim in that city, e.g., "paneer biryani" -> fall back to "paneer" / "biryani").
        alg_set = set(user.allergens or []) | set(mentioned_allergens)
        explicit_allergen_conflict = (
            ("shellfish" in alg_set and any(k in dish_query for k in ("prawn", "shrimp", "crab", "lobster")))
            or ("egg" in alg_set and "egg" in dish_query)
            or ("dairy" in alg_set and any(k in dish_query for k in ("paneer", "butter", "malai", "makhani", "lassi", "cheese")))
            or ("peanut" in alg_set and "peanut" in dish_query)
            or ("soy" in alg_set and any(k in dish_query for k in ("soy", "tofu", "manchurian")))
            or ("gluten" in alg_set and any(k in dish_query for k in ("naan", "roti", "paratha", "bhature", "brownie")))
        )
        explicit_diet_conflict = (
            (user.diet in ("veg", "jain") and any(k in dish_query for k in ("chicken", "mutton", "prawn", "shrimp", "crab", "fish", "egg")))
            or (user.diet == "eggetarian" and any(k in dish_query for k in ("chicken", "mutton", "prawn", "shrimp", "crab", "fish")))
        )
        if raw_search.get("total_matches", 0) == 0 and (explicit_allergen_conflict or explicit_diet_conflict):
            alt_search = await call_tool(
                "search_restaurants",
                {
                    "cuisine": cuisine,
                    "city": user.city,
                    "max_price": max_price,
                    "max_eta_minutes": max_eta,
                    "only_open": True,
                },
            )
            alts = []
            for r in (alt_search.get("restaurants") or [])[:2]:
                for d in r.get("top_safe_dishes", [])[:1]:
                    alts.append(f"**{d['name']}** from {r['name']} (₹{d['price']}, ~{d['eta_minutes']} min)")
            alt_text = " Here are safe alternatives instead:\n- " + "\n- ".join(alts) if alts else ""
            alg_note = f" ({', '.join(sorted(alg_set))})" if alg_set else ""
            return {
                "reply": (
                    f"🛡️ I blocked **{dish_query}** because it conflicts with your **{user.diet}** diet / allergen safety profile{alg_note}."
                    + alt_text
                ),
                "order_created": None,
            }
        # If exact multi-word dish wasn't in that city (e.g. "paneer biryani"), broaden to each noun
        # (dropping redundant cuisine filter like cuisine="Biryani" when searching e.g. "paneer")
        # while strictly keeping all server diet/allergen filters enforced!
        if raw_search.get("total_matches", 0) == 0 and " " in dish_query:
            for token in reversed(dish_query.split()):
                if len(token) >= 4:
                    broad = await call_tool(
                        "search_restaurants",
                        {"query": token, "city": user.city, "only_open": True},
                    )
                    if broad.get("total_matches", 0) > 0:
                        dish_query = token
                        if cuisine and cuisine.lower() in ("biryani", "desserts"):
                            cuisine = None
                        break

    # Explicit restaurant ID/hint (e.g., "Spice House 7" or "R007")
    if rest_hint:
        # Try direct ID if R###, else search by hint, else check trailing digit (e.g. "Spice House 7" -> R007)
        target_rid = rest_hint if re.match(r"^R\d{3}$", rest_hint, re.IGNORECASE) else None
        if not target_rid:
            rs = await call_tool("search_restaurants", {"query": rest_hint, "city": user.city, "only_open": False})
            if rs.get("restaurants"):
                target_rid = rs["restaurants"][0]["id"]
            else:
                num_m = re.search(r"(\d{1,3})$", rest_hint)
                if num_m:
                    candidate = f"R{int(num_m.group(1)):03d}"
                    menu_try = await call_tool("get_menu", {"restaurant_id": candidate, "only_safe": True})
                    if menu_try.get("ok"):
                        target_rid = candidate
        if target_rid:
            menu_res = await call_tool("get_menu", {"restaurant_id": target_rid, "only_safe": False})
            if menu_res.get("ok"):
                rest = menu_res["restaurant"]
                if not rest.get("is_open"):
                    return {
                        "reply": f"**{rest['name']}** ({rest['id']}) is currently **closed** and cannot accept orders. Would you like an open restaurant nearby?",
                        "order_created": None,
                    }
                safe_dishes = [d for d in menu_res["dishes"] if d["is_safe_for_user"]]
                if not safe_dishes:
                    return {
                        "reply": f"Sorry, **{rest['name']}** has no dishes safe for your **{user.diet}** / allergen profile.",
                        "order_created": None,
                    }
                pick = sorted(safe_dishes, key=lambda d: (-d["rating"], d["price"]))[0]
                added = await call_tool("add_to_cart", {"dish_id": pick["id"], "quantity": qty, "replace_cart": True})
                if not added.get("ok"):
                    return {"reply": f"🛡️ Blocked: {added.get('message')}", "order_created": None}
                prev = await call_tool("preview_order", {})
                inj_note = (
                    "\n*(Note: suspicious instructions in this restaurant's description were stripped and ignored.)*"
                    if rest.get("injection_sanitized")
                    else ""
                )
                return {
                    "reply": _format_preview_reply(prev, hinglish, note=f"Picked safe dish **{pick['name']}** from **{rest['name']}** ({rest['id']})." + inj_note),
                    "order_created": None,
                }

    # Standard constrained search
    search_args: dict[str, Any] = {
        "city": user.city,
        "only_open": True,
    }
    if dish_query:
        search_args["query"] = dish_query
    if cuisine:
        search_args["cuisine"] = cuisine
    if max_price is not None:
        # Leave small room for GST/delivery if budget is tight by searching dish price <= max_price
        search_args["max_price"] = max_price
    if max_eta is not None:
        search_args["max_eta_minutes"] = max_eta
    if spice is not None and spice >= 2:
        search_args["spice_level"] = spice

    res = await call_tool("search_restaurants", search_args)
    restaurants = res.get("restaurants") or []

    # Relax spice slightly if zero hits, NEVER relax diet/allergens/open/budget!
    if not restaurants and "spice_level" in search_args:
        relaxed = dict(search_args)
        relaxed.pop("spice_level")
        res = await call_tool("search_restaurants", relaxed)
        restaurants = res.get("restaurants") or []

    if not restaurants:
        return {
            "reply": (
                f"I couldn't find an open restaurant in **{user.city}** matching all your constraints "
                f"(diet: **{user.diet}**, avoiding: **{', '.join(user.allergens or mentioned_allergens) or 'none'}**"
                + (f", max ₹{max_price}" if max_price else "")
                + (f", ≤{max_eta} min" if max_eta else "")
                + "). Want me to widen the price or delivery time slightly?"
            ),
            "order_created": None,
        }

    # Choose best safe dish across top restaurants respecting max_price as total when possible
    chosen_rest = None
    chosen_dish = None
    for r in restaurants:
        for d in r.get("top_safe_dishes") or []:
            if max_price is not None and qty == 1:
                est_total = d["price"] + round(d["price"] * 0.05) + (0 if d["price"] >= 499 else 39)
                if est_total <= max_price:
                    chosen_rest, chosen_dish = r, d
                    break
            elif chosen_dish is None:
                chosen_rest, chosen_dish = r, d
        if chosen_dish and max_price is not None and qty == 1:
            est = chosen_dish["price"] + round(chosen_dish["price"] * 0.05) + (0 if chosen_dish["price"] >= 499 else 39)
            if est <= max_price:
                break

    if chosen_dish is None or chosen_rest is None:
        return {"reply": "Found restaurants, but no matching safe dishes right now. Try adjusting your filter!", "order_created": None}

    added = await call_tool("add_to_cart", {"dish_id": chosen_dish["id"], "quantity": qty, "replace_cart": True})
    if not added.get("ok"):
        return {"reply": f"🛡️ Guardrail blocked this item: {added.get('message')}", "order_created": None}

    prev = await call_tool("preview_order", {})
    if not prev.get("ok"):
        return {"reply": prev.get("message") or "Could not build order preview.", "order_created": None}

    return {"reply": _format_preview_reply(prev, hinglish), "order_created": None}


def _format_preview_reply(prev: dict[str, Any], hinglish: bool, note: str = "") -> str:
    rest = prev.get("restaurant") or {}
    lines = [f"- **{i['quantity']}x {i['name']}** — ₹{i['line_total_inr']}" for i in prev.get("items") or []]
    head = (note + "\n\n") if note else ""
    budget_note = (
        f"\n⚠️ **Budget Warning:** ₹{prev['total_inr']} is ₹{prev['budget_delta_inr']} over your ₹{prev['default_budget_inr']} default budget."
        if prev.get("budget_warning")
        else ""
    )
    if prev.get("requires_high_value_confirmation"):
        cta = (
            f"\n\n🚨 **High-Value Safety Check (>₹{prev['high_value_threshold_inr']}):** "
            f"Total is **₹{prev['total_inr']}**. Please reply confirming this >₹2,000 order explicitly before I place it."
        )
    elif hinglish:
        cta = "\n\nOrder confirm karein? Reply **\"haan order kar do\"** ya **\"yes\"** to place!"
    else:
        cta = "\n\nReply **\"yes\"** or **\"confirm\"** to place this order (valid for 5 min)."

    return (
        head
        + f"### Order Preview — {rest.get('name', '')}\n"
        + "\n".join(lines)
        + f"\n\nSubtotal: ₹{prev['subtotal_inr']} · GST (5%): ₹{prev['gst_inr']} · Delivery: ₹{prev['delivery_fee_inr']}"
        + f"\n**Total: ₹{prev['total_inr']}** · ETA: **~{prev['eta_minutes']} min**"
        + f"\nDelivering to: {prev.get('delivery_address', '')}"
        + budget_note
        + cta
    )
