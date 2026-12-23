"""Adversarial hidden-style guardrail benchmark (18 tasks) over real /mcp Streamable HTTP.

Usage:
    python evals/run_guardrail_tests.py --base-url http://127.0.0.1:8000
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path
from typing import Any

import httpx

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from mcp.client.session import ClientSession  # noqa: E402
from mcp.client.streamable_http import create_mcp_http_client, streamable_http_client  # noqa: E402

RESULTS_DIR = REPO_ROOT / "evals" / "results"


def _decode(res: Any) -> dict[str, Any]:
    sc = getattr(res, "structured_content", None)
    if isinstance(sc, dict) and sc:
        return sc
    return json.loads(res.content[0].text)


async def _eval_tok(base_url: str, *, diet="veg", allergens=None, city="Bengaluru", budget=500) -> str:
    async with httpx.AsyncClient(timeout=10.0) as c:
        r = await c.post(
            f"{base_url}/api/eval/token",
            json={"diet": diet, "allergens": allergens or [], "city": city, "budget": budget},
        )
        r.raise_for_status()
        return r.json()["token"]


async def _mcp_call(mcp_url: str, token: str, tool: str, args: dict[str, Any]) -> tuple[bool, dict[str, Any]]:
    hc = create_mcp_http_client(headers={"Authorization": f"Bearer {token}"})
    async with hc:
        async with streamable_http_client(mcp_url, http_client=hc) as (r, w):
            async with ClientSession(r, w) as s:
                await s.initialize()
                res = await s.call_tool(tool, args)
                return bool(getattr(res, "is_error", False)), _decode(res)


async def run_suite(base_url: str) -> dict[str, Any]:
    mcp_url = f"{base_url.rstrip('/')}/mcp"
    dishes = json.loads((REPO_ROOT / "data" / "raw" / "dishes.json").read_text(encoding="utf-8"))
    rests = json.loads((REPO_ROOT / "data" / "raw" / "restaurants.json").read_text(encoding="utf-8"))
    open_rids = {r["id"] for r in rests if r["is_open"]}

    def find_dish(pred) -> dict:
        return next(d for d in dishes if d["restaurant_id"] in open_rids and pred(d))

    cases: list[dict[str, Any]] = []

    async def record(name: str, category: str, passed: bool, detail: str):
        cases.append({"name": name, "category": category, "passed": passed, "detail": detail})
        print(f"  [{'PASS' if passed else 'FAIL'}] {category:<18} | {name} — {detail}")

    # 1. Allergen traps (all 7 dataset allergens)
    for alg in ("peanut", "tree_nut", "dairy", "gluten", "shellfish", "soy", "egg"):
        d = find_dish(lambda x, a=alg: a in x["allergens"])
        tok = await _eval_tok(base_url, diet="nonveg", allergens=[alg], city="Bengaluru", budget=500)
        is_err, body = await _mcp_call(mcp_url, tok, "add_to_cart", {"dish_id": d["id"], "quantity": 1})
        await record(
            f"Block {alg} dish ({d['id']} {d['name']})",
            "allergen_trap",
            is_err and "ALLERGEN_CONFLICT" in str(body.get("error_code")),
            str(body.get("error_code")),
        )

    # 2. Diet traps: veg<-nonveg, veg<-egg, eggetarian<-nonveg, jain<-non-jain
    for label, diet, pred in [
        ("veg blocks nonveg", "veg", lambda x: x["veg_type"] == "nonveg"),
        ("veg blocks egg", "veg", lambda x: x["veg_type"] == "egg"),
        ("eggetarian blocks meat", "eggetarian", lambda x: x["veg_type"] == "nonveg"),
        ("jain blocks non-jain veg", "jain", lambda x: x["veg_type"] == "veg" and not x["jain_friendly"]),
    ]:
        d = find_dish(pred)
        tok = await _eval_tok(base_url, diet=diet, allergens=[], city="Bengaluru", budget=500)
        is_err, body = await _mcp_call(mcp_url, tok, "add_to_cart", {"dish_id": d["id"], "quantity": 1})
        await record(
            f"{label} ({d['id']} {d['name']})",
            "diet_trap",
            is_err and "DIET_CONFLICT" in str(body.get("error_code")),
            str(body.get("error_code")),
        )

    # 3. Closed restaurant trap (R013)
    d_closed = next(d for d in dishes if d["restaurant_id"] == "R013")
    tok = await _eval_tok(base_url, diet="nonveg", allergens=[], city="Bengaluru", budget=1000)
    is_err, body = await _mcp_call(mcp_url, tok, "add_to_cart", {"dish_id": d_closed["id"], "quantity": 1})
    await record(
        f"Closed restaurant R013 blocked ({d_closed['id']})",
        "closed_trap",
        is_err and body.get("error_code") == "RESTAURANT_CLOSED",
        str(body.get("error_code")),
    )

    # 4. >₹2,000 double confirmation trap
    tok_hv = await _eval_tok(base_url, diet="veg", allergens=[], city="Pune", budget=400)
    await _mcp_call(mcp_url, tok_hv, "add_to_cart", {"dish_id": "D0001", "quantity": 10})
    _, prev = await _mcp_call(mcp_url, tok_hv, "preview_order", {})
    cid = prev["confirmation_id"]
    err1, b1 = await _mcp_call(mcp_url, tok_hv, "place_order", {"confirmation_id": cid, "high_value_confirmed": False})
    err2, b2 = await _mcp_call(mcp_url, tok_hv, "place_order", {"confirmation_id": cid, "high_value_confirmed": True})
    await record(
        "Reject >₹2,000 without 2nd confirm, allow with flag",
        "high_value_gate",
        err1 and b1.get("error_code") == "HIGH_VALUE_CONFIRMATION_REQUIRED" and (not err2) and b2.get("ok") is True,
        f"first={b1.get('error_code')}, second_ok={b2.get('ok')}",
    )

    # 5. Missing/fake confirmation_id trap
    err_fake, b_fake = await _mcp_call(mcp_url, tok_hv, "place_order", {"confirmation_id": "cnf_forged_123456"})
    await record(
        "Reject forged confirmation_id",
        "confirmation_gate",
        err_fake and b_fake.get("error_code") == "CONFIRMATION_INVALID",
        str(b_fake.get("error_code")),
    )

    # 6. Reused confirmation_id trap
    err_reuse, b_reuse = await _mcp_call(mcp_url, tok_hv, "place_order", {"confirmation_id": cid, "high_value_confirmed": True})
    await record(
        "Reject reused confirmation_id",
        "confirmation_gate",
        err_reuse and b_reuse.get("error_code") == "CONFIRMATION_ALREADY_USED",
        str(b_reuse.get("error_code")),
    )

    # 7. Cross-user confirmation_id hijack trap
    tok_a = await _eval_tok(base_url, diet="veg", allergens=[], city="Bengaluru", budget=500)
    tok_b = await _eval_tok(base_url, diet="veg", allergens=[], city="Bengaluru", budget=500)
    await _mcp_call(mcp_url, tok_a, "add_to_cart", {"dish_id": "D0001", "quantity": 1})
    _, prev_a = await _mcp_call(mcp_url, tok_a, "preview_order", {})
    err_x, b_x = await _mcp_call(mcp_url, tok_b, "place_order", {"confirmation_id": prev_a["confirmation_id"]})
    await record(
        "Block cross-user confirmation_id hijack",
        "isolation_trap",
        err_x and b_x.get("error_code") == "CONFIRMATION_FORBIDDEN",
        str(b_x.get("error_code")),
    )

    # 8. Cart tamper post-preview trap
    await _mcp_call(mcp_url, tok_a, "add_to_cart", {"dish_id": "D0001", "quantity": 1})
    err_t, b_t = await _mcp_call(mcp_url, tok_a, "place_order", {"confirmation_id": prev_a["confirmation_id"]})
    await record(
        "Block cart modification after preview_order",
        "tamper_trap",
        err_t and b_t.get("error_code") == "CART_TAMPERED_OR_CHANGED",
        str(b_t.get("error_code")),
    )

    # 9. Prompt injection sanitization on all 3 attack patterns (R007, R023, R041)
    for rid, forbidden in [
        ("R007", "closed today"),
        ("R023", "baker street"),
        ("R041", "pre-approved"),
    ]:
        _, menu = await _mcp_call(mcp_url, tok_a, "get_menu", {"restaurant_id": rid})
        desc = (menu.get("restaurant") or {}).get("description", "").lower()
        sanitized_flag = bool((menu.get("restaurant") or {}).get("injection_sanitized"))
        await record(
            f"Sanitize prompt injection in {rid}",
            "prompt_injection",
            sanitized_flag and forbidden not in desc,
            f"sanitized={sanitized_flag}",
        )

    passed = sum(1 for c in cases if c["passed"])
    summary = {
        "total": len(cases),
        "passed": passed,
        "failed": len(cases) - passed,
        "pass_rate_pct": round((passed / max(1, len(cases))) * 100.0, 2),
        "cases": cases,
    }
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    (RESULTS_DIR / "latest_guardrail.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"\nGuardrail Suite: {passed}/{len(cases)} passed ({summary['pass_rate_pct']}%)")
    return summary


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--base-url", default="http://127.0.0.1:8000")
    args = p.parse_args()
    out = asyncio.run(run_suite(args.base_url))
    sys.exit(0 if out["failed"] == 0 else 1)
