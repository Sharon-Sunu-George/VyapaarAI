"""
Comprehensive dataset audit script for VyapaarAI before uploading to Adaption Labs.

Checks:
  1. JSONL & ExtractionResult schema integrity (exact keys, minified JSON, memory fields)
  2. Label consistency & normalization rules (ambiguity, unit allowlist, payment cues, product drift)
  3. Diversity & template overfitting (duplicates, train/eval overlap, skeleton repetitiveness, distributions)
  4. Outputs terminal summary (PASS/WARN/FAIL), ml-adaption/audit_report.json, and ml-adaption/audit_samples.txt

Usage:
  python ml-adaption/audit_dataset.py
"""

from __future__ import annotations

import difflib
import json
import random
import re
from collections import Counter
from pathlib import Path
from typing import Any

TOP_KEYS = {"customer_name", "payment_status", "notes", "items"}
ITEM_KEYS = {
    "raw_term",
    "product_name",
    "quantity",
    "unit",
    "status",
    "resolved_via_memory",
    "memory_note",
}
ALLOWED_PAYMENT = {"paid", "pending", "unknown"}
ALLOWED_STATUS = {"clear", "ambiguous"}
ALLOWED_UNITS = {"kg", "g", "L", "ml", "packet", "piece", "dozen", "peti", "bori"}
PAYMENT_KEYWORDS = ["udhaar", "udhar", "baaki", "pending", "paid", "gpay", "cash", "upi", "paytm", "phonepe"]


def load_jsonl(path: Path) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    rows: list[dict[str, Any]] = []
    schema_errors: list[dict[str, Any]] = []

    for line_no, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        if not raw.strip():
            continue
        try:
            outer = json.loads(raw)
        except json.JSONDecodeError as exc:
            schema_errors.append({"file": path.name, "line": line_no, "error": f"Invalid outer JSON: {exc}"})
            continue

        if set(outer.keys()) != {"prompt", "completion"}:
            schema_errors.append({
                "file": path.name,
                "line": line_no,
                "error": f"Outer keys mismatch: {sorted(outer.keys())}",
            })
            continue

        prompt = outer["prompt"]
        completion_str = outer["completion"]
        if not isinstance(prompt, str) or not prompt.strip():
            schema_errors.append({"file": path.name, "line": line_no, "error": "prompt must be non-empty string"})
            continue
        if not isinstance(completion_str, str):
            schema_errors.append({"file": path.name, "line": line_no, "error": "completion must be JSON string"})
            continue

        try:
            comp = json.loads(completion_str)
        except json.JSONDecodeError as exc:
            schema_errors.append({"file": path.name, "line": line_no, "error": f"Invalid completion JSON: {exc}"})
            continue

        minified = json.dumps(comp, separators=(",", ":"), ensure_ascii=False)
        if minified != completion_str:
            schema_errors.append({"file": path.name, "line": line_no, "error": "completion is not minified JSON"})

        if not isinstance(comp, dict) or set(comp.keys()) != TOP_KEYS:
            schema_errors.append({
                "file": path.name,
                "line": line_no,
                "error": f"Top-level keys mismatch: {sorted(comp.keys()) if isinstance(comp, dict) else type(comp).__name__}",
            })
            continue

        if comp["customer_name"] is not None and not isinstance(comp["customer_name"], str):
            schema_errors.append({"file": path.name, "line": line_no, "error": "customer_name must be string or null"})
        if comp["payment_status"] not in ALLOWED_PAYMENT:
            schema_errors.append({
                "file": path.name,
                "line": line_no,
                "error": f"Invalid payment_status: {comp['payment_status']!r}",
            })
        if comp["notes"] is not None and not isinstance(comp["notes"], str):
            schema_errors.append({"file": path.name, "line": line_no, "error": "notes must be string or null"})

        items = comp["items"]
        if not isinstance(items, list) or not items:
            schema_errors.append({"file": path.name, "line": line_no, "error": "items must be a non-empty list"})
            continue

        for idx, it in enumerate(items):
            if not isinstance(it, dict) or set(it.keys()) != ITEM_KEYS:
                schema_errors.append({
                    "file": path.name,
                    "line": line_no,
                    "item_index": idx,
                    "error": f"Item keys mismatch: {sorted(it.keys()) if isinstance(it, dict) else type(it).__name__}",
                })
                continue
            if it["resolved_via_memory"] is not False:
                schema_errors.append({
                    "file": path.name,
                    "line": line_no,
                    "item_index": idx,
                    "error": f"resolved_via_memory must be false, got {it['resolved_via_memory']!r}",
                })
            if it["memory_note"] is not None:
                schema_errors.append({
                    "file": path.name,
                    "line": line_no,
                    "item_index": idx,
                    "error": f"memory_note must be null, got {it['memory_note']!r}",
                })
            if it["status"] not in ALLOWED_STATUS:
                schema_errors.append({
                    "file": path.name,
                    "line": line_no,
                    "item_index": idx,
                    "error": f"Invalid item status: {it['status']!r}",
                })

        rows.append({"line": line_no, "file": path.name, "prompt": prompt, "completion_str": completion_str, "completion": comp})

    return rows, schema_errors


def check_label_consistency(rows: list[dict[str, Any]]) -> dict[str, list[dict[str, Any]]]:
    ambiguity_issues: list[dict[str, Any]] = []
    unit_issues: list[dict[str, Any]] = []
    payment_cue_issues: list[dict[str, Any]] = []

    for row in rows:
        fname = row["file"]
        line_no = row["line"]
        prompt = row["prompt"]
        comp = row["completion"]

        # Payment keyword check when payment_status == "unknown"
        if comp["payment_status"] == "unknown":
            low = prompt.lower()
            matched_kws = [kw for kw in PAYMENT_KEYWORDS if re.search(rf"\b{re.escape(kw)}\b", low)]
            if matched_kws:
                payment_cue_issues.append({
                    "file": fname,
                    "line": line_no,
                    "matched_keywords": matched_kws,
                    "payment_status": comp["payment_status"],
                    "prompt": prompt,
                })

        for idx, it in enumerate(comp["items"]):
            status = it.get("status")
            qty = it.get("quantity")
            unit = it.get("unit")

            if status == "ambiguous" and (qty is not None or unit is not None):
                ambiguity_issues.append({
                    "file": fname,
                    "line": line_no,
                    "item_index": idx,
                    "reason": "ambiguous item has non-null quantity or unit",
                    "item": it,
                })
            elif status == "clear" and qty is None and unit is None:
                ambiguity_issues.append({
                    "file": fname,
                    "line": line_no,
                    "item_index": idx,
                    "reason": "clear item has both quantity and unit null",
                    "item": it,
                })

            if unit is not None and unit not in ALLOWED_UNITS:
                unit_issues.append({
                    "file": fname,
                    "line": line_no,
                    "item_index": idx,
                    "unit": unit,
                    "raw_term": it.get("raw_term"),
                    "product_name": it.get("product_name"),
                })

    return {
        "ambiguity_issues": ambiguity_issues,
        "unit_issues": unit_issues,
        "payment_cue_issues": payment_cue_issues,
    }


def check_product_drift(train_rows: list[dict[str, Any]], eval_rows: list[dict[str, Any]]) -> dict[str, Any]:
    train_products = {it["product_name"] for r in train_rows for it in r["completion"]["items"]}
    eval_products = {it["product_name"] for r in eval_rows for it in r["completion"]["items"]}

    train_lower = {p.lower(): p for p in train_products}
    unseen_in_train = sorted(p for p in eval_products if p.lower() not in train_lower)

    near_duplicates: list[dict[str, Any]] = []
    for ep in sorted(eval_products):
        ep_low = ep.lower()
        for tp in sorted(train_products):
            tp_low = tp.lower()
            if ep_low == tp_low:
                continue
            ratio = difflib.SequenceMatcher(None, ep_low, tp_low).ratio()
            ep_tokens = set(ep_low.split())
            tp_tokens = set(tp_low.split())
            if ratio >= 0.78 or (ep_tokens and (ep_tokens <= tp_tokens or tp_tokens <= ep_tokens)):
                near_duplicates.append({
                    "eval_product": ep,
                    "train_product": tp,
                    "similarity": round(ratio, 3),
                })

    return {
        "train_unique_products": len(train_products),
        "eval_unique_products": len(eval_products),
        "eval_unseen_in_train": unseen_in_train,
        "near_duplicates": near_duplicates,
    }


def prompt_skeleton(row: dict[str, Any]) -> str:
    text = row["prompt"].lower()
    if row["completion"]["customer_name"]:
        text = text.replace(row["completion"]["customer_name"].lower(), "<CUST>")
    for it in row["completion"]["items"]:
        raw = it["raw_term"].lower()
        if raw in text:
            text = text.replace(raw, "<ITEM>")
    text = re.sub(r"\d+(\.\d+)?", "<NUM>", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def compute_diversity_and_distributions(
    train_rows: list[dict[str, Any]],
    eval_rows: list[dict[str, Any]],
) -> dict[str, Any]:
    def file_duplicates(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
        seen: dict[str, int] = {}
        dups: list[dict[str, Any]] = []
        for r in rows:
            p = r["prompt"]
            if p in seen:
                dups.append({"file": r["file"], "line": r["line"], "first_line": seen[p], "prompt": p})
            else:
                seen[p] = r["line"]
        return dups

    train_dups = file_duplicates(train_rows)
    eval_dups = file_duplicates(eval_rows)
    overlap = sorted({r["prompt"] for r in train_rows} & {r["prompt"] for r in eval_rows})

    all_rows = train_rows + eval_rows
    skeletons = [prompt_skeleton(r) for r in all_rows]
    skel_counts = Counter(skeletons)
    unique_skeletons = len(skel_counts)
    top_skeletons = [{"skeleton": k, "count": v} for k, v in skel_counts.most_common(10)]
    max_skel_share = (skel_counts.most_common(1)[0][1] / len(all_rows)) if all_rows else 0.0

    def summarize(rows: list[dict[str, Any]]) -> dict[str, Any]:
        pay_dist = Counter(r["completion"]["payment_status"] for r in rows)
        status_dist = Counter(it["status"] for r in rows for it in r["completion"]["items"])
        unit_dist = Counter(str(it["unit"]) for r in rows for it in r["completion"]["items"])
        with_customer = sum(1 for r in rows if r["completion"]["customer_name"] is not None)
        with_notes = sum(1 for r in rows if r["completion"]["notes"] is not None)
        return {
            "total_rows": len(rows),
            "total_items": sum(len(r["completion"]["items"]) for r in rows),
            "payment_status": dict(pay_dist),
            "item_status": dict(status_dist),
            "unit_distribution": dict(unit_dist),
            "non_null_customer_name": with_customer,
            "non_null_notes": with_notes,
        }

    return {
        "train_duplicates": train_dups,
        "eval_duplicates": eval_dups,
        "train_eval_overlap": overlap,
        "template_repetitiveness": {
            "total_prompts": len(all_rows),
            "unique_skeletons": unique_skeletons,
            "unique_skeleton_ratio": round(unique_skeletons / len(all_rows), 3) if all_rows else 0.0,
            "max_single_skeleton_share": round(max_skel_share, 3),
            "top_skeletons": top_skeletons,
        },
        "distributions": {
            "train_seed": summarize(train_rows),
            "eval": summarize(eval_rows),
        },
    }


def write_samples(train_rows: list[dict[str, Any]], eval_rows: list[dict[str, Any]], out_path: Path) -> None:
    rng = random.Random(42)
    train_sample = rng.sample(train_rows, min(10, len(train_rows)))
    eval_sample = rng.sample(eval_rows, min(5, len(eval_rows)))

    lines: list[str] = ["=== TRAIN_SEED SAMPLES (10) ===\n"]
    for i, r in enumerate(train_sample, start=1):
        lines.append(f"[Train #{i} | line {r['line']}]\nPROMPT: {r['prompt']}\nCOMPLETION: {r['completion_str']}\n")

    lines.append("\n=== EVAL SAMPLES (5) ===\n")
    for i, r in enumerate(eval_sample, start=1):
        lines.append(f"[Eval #{i} | line {r['line']}]\nPROMPT: {r['prompt']}\nCOMPLETION: {r['completion_str']}\n")

    out_path.write_text("\n".join(lines), encoding="utf-8")


def main() -> None:
    ml_dir = Path(__file__).resolve().parent
    train_path = ml_dir / "dataset" / "train_seed.jsonl"
    eval_path = ml_dir / "dataset" / "eval.jsonl"

    train_rows, train_schema_errs = load_jsonl(train_path)
    eval_rows, eval_schema_errs = load_jsonl(eval_path)
    schema_errors = train_schema_errs + eval_schema_errs

    consistency = check_label_consistency(train_rows + eval_rows)
    drift = check_product_drift(train_rows, eval_rows)
    diversity = compute_diversity_and_distributions(train_rows, eval_rows)

    # Determine PASS / WARN / FAIL statuses
    checks = {
        "schema_integrity": "FAIL" if schema_errors else "PASS",
        "ambiguity_rules": "FAIL" if consistency["ambiguity_issues"] else "PASS",
        "unit_normalization": "FAIL" if consistency["unit_issues"] else "PASS",
        "payment_cue_consistency": "WARN" if consistency["payment_cue_issues"] else "PASS",
        "product_naming_drift": "WARN" if (drift["near_duplicates"] or drift["eval_unseen_in_train"]) else "PASS",
        "duplicates_and_overlap": "FAIL" if (diversity["train_duplicates"] or diversity["eval_duplicates"] or diversity["train_eval_overlap"]) else "PASS",
        "template_diversity": (
            "WARN"
            if diversity["template_repetitiveness"]["unique_skeleton_ratio"] < 0.45
            or diversity["template_repetitiveness"]["max_single_skeleton_share"] > 0.15
            else "PASS"
        ),
    }

    report = {
        "summary_status": checks,
        "schema_errors": schema_errors,
        "label_consistency": {
            "ambiguity_issues_count": len(consistency["ambiguity_issues"]),
            "ambiguity_issues": consistency["ambiguity_issues"],
            "unit_issues_count": len(consistency["unit_issues"]),
            "unit_issues_by_unit": dict(Counter(x["unit"] for x in consistency["unit_issues"])),
            "unit_issues": consistency["unit_issues"],
            "payment_cue_issues_count": len(consistency["payment_cue_issues"]),
            "payment_cue_issues": consistency["payment_cue_issues"],
        },
        "product_naming_drift": drift,
        "diversity_and_distributions": diversity,
    }

    report_path = ml_dir / "audit_report.json"
    samples_path = ml_dir / "audit_samples.txt"
    report_path.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    write_samples(train_rows, eval_rows, samples_path)

    # Terminal summary
    print("=== VyapaarAI Dataset Audit Summary ===")
    for name, status in checks.items():
        print(f"  [{status:4s}] {name}")

    d_train = diversity["distributions"]["train_seed"]
    d_eval = diversity["distributions"]["eval"]
    print("\n--- Distributions ---")
    print(f"  train_seed: rows={d_train['total_rows']}, items={d_train['total_items']}, "
          f"customer_name={d_train['non_null_customer_name']}, notes={d_train['non_null_notes']}")
    print(f"    payment_status: {d_train['payment_status']}")
    print(f"    item_status:    {d_train['item_status']}")
    print(f"    units:          {d_train['unit_distribution']}")
    print(f"  eval:       rows={d_eval['total_rows']}, items={d_eval['total_items']}, "
          f"customer_name={d_eval['non_null_customer_name']}, notes={d_eval['non_null_notes']}")
    print(f"    payment_status: {d_eval['payment_status']}")
    print(f"    item_status:    {d_eval['item_status']}")
    print(f"    units:          {d_eval['unit_distribution']}")

    rep = diversity["template_repetitiveness"]
    print(f"\n--- Template Diversity ---")
    print(f"  unique_skeletons={rep['unique_skeletons']}/{rep['total_prompts']} "
          f"(ratio={rep['unique_skeleton_ratio']}, max_share={rep['max_single_skeleton_share']})")

    if consistency["unit_issues"]:
        print(f"\n--- Unnormalized Units Found ({len(consistency['unit_issues'])} items) ---")
        print(f"  {report['label_consistency']['unit_issues_by_unit']}")

    if drift["near_duplicates"]:
        print(f"\n--- Potential Product Naming Drift ({len(drift['near_duplicates'])} pairs) ---")
        for pair in drift["near_duplicates"][:10]:
            print(f"  eval={pair['eval_product']!r} <-> train={pair['train_product']!r} (sim={pair['similarity']})")

    print(f"\nDetailed report saved to: {report_path}")
    print(f"15 random samples saved to: {samples_path}")


if __name__ == "__main__":
    main()
