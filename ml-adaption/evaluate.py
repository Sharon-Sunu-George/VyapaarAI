"""
Dataset validation and model evaluation suite for VyapaarAI.

Usage:
  # Validate train_seed.jsonl and eval.jsonl schema, minification, and disjointness:
  python ml-adaption/evaluate.py

  # Evaluate model predictions JSONL (with "prompt" and "completion" or "prediction") against eval.jsonl:
  python ml-adaption/evaluate.py --predictions path/to/preds.jsonl
"""

from __future__ import annotations

import argparse
import json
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
VALID_PAYMENT = {"paid", "pending", "unknown"}
VALID_STATUS = {"clear", "ambiguous"}


def validate_completion_obj(obj: Any) -> list[str]:
    errors: list[str] = []
    if not isinstance(obj, dict):
        return ["Completion is not a JSON object"]
    if set(obj.keys()) != TOP_KEYS:
        errors.append(f"Top-level keys mismatch: {set(obj.keys())}")
    if obj.get("customer_name") is not None and not isinstance(obj.get("customer_name"), str):
        errors.append("customer_name must be string or null")
    if obj.get("payment_status") not in VALID_PAYMENT:
        errors.append(f"Invalid payment_status: {obj.get('payment_status')}")
    if obj.get("notes") is not None and not isinstance(obj.get("notes"), str):
        errors.append("notes must be string or null")

    items = obj.get("items")
    if not isinstance(items, list) or len(items) == 0:
        errors.append("items must be a non-empty list")
        return errors

    for idx, it in enumerate(items):
        if not isinstance(it, dict):
            errors.append(f"item[{idx}] is not an object")
            continue
        if set(it.keys()) != ITEM_KEYS:
            errors.append(f"item[{idx}] keys mismatch: {set(it.keys())}")
        if not isinstance(it.get("raw_term"), str) or not it["raw_term"]:
            errors.append(f"item[{idx}].raw_term must be non-empty string")
        if not isinstance(it.get("product_name"), str) or not it["product_name"]:
            errors.append(f"item[{idx}].product_name must be non-empty string")
        if it.get("status") not in VALID_STATUS:
            errors.append(f"item[{idx}].status invalid: {it.get('status')}")
        if it.get("resolved_via_memory") is not False:
            errors.append(f"item[{idx}].resolved_via_memory must be false")
        if it.get("memory_note") is not None:
            errors.append(f"item[{idx}].memory_note must be null")

        qty = it.get("quantity")
        unit = it.get("unit")
        if it.get("status") == "ambiguous":
            if qty is not None or unit is not None:
                errors.append(f"item[{idx}] is ambiguous so quantity and unit must be null")
        else:
            if isinstance(qty, bool) or not isinstance(qty, (int, float)):
                errors.append(f"item[{idx}] is clear so quantity must be a number")
            if not isinstance(unit, str) or not unit:
                errors.append(f"item[{idx}] is clear so unit must be a non-empty string")

    return errors


def validate_jsonl(path: Path) -> tuple[list[dict[str, Any]], list[str]]:
    records: list[dict[str, Any]] = []
    errors: list[str] = []
    prompts: set[str] = set()

    for line_no, raw_line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        if not raw_line.strip():
            continue
        try:
            row = json.loads(raw_line)
        except json.JSONDecodeError as exc:
            errors.append(f"{path.name}:{line_no}: invalid outer JSON: {exc}")
            continue

        prompt = row.get("prompt")
        completion = row.get("completion")
        if not isinstance(prompt, str) or not prompt.strip():
            errors.append(f"{path.name}:{line_no}: missing/empty prompt")
        elif prompt in prompts:
            errors.append(f"{path.name}:{line_no}: duplicate prompt")
        else:
            prompts.add(prompt)

        if not isinstance(completion, str):
            errors.append(f"{path.name}:{line_no}: completion must be a JSON string")
            continue

        try:
            comp_obj = json.loads(completion)
        except json.JSONDecodeError as exc:
            errors.append(f"{path.name}:{line_no}: invalid completion JSON: {exc}")
            continue

        minified = json.dumps(comp_obj, separators=(",", ":"), ensure_ascii=False)
        if minified != completion:
            errors.append(f"{path.name}:{line_no}: completion is not minified JSON")

        schema_errs = validate_completion_obj(comp_obj)
        for err in schema_errs:
            errors.append(f"{path.name}:{line_no}: {err}")

        records.append({"prompt": prompt, "completion": comp_obj})

    return records, errors


def print_stats(name: str, records: list[dict[str, Any]]) -> None:
    pay_counts = Counter(r["completion"]["payment_status"] for r in records)
    status_counts = Counter(
        it["status"] for r in records for it in r["completion"]["items"]
    )
    products = {
        it["product_name"] for r in records for it in r["completion"]["items"]
    }
    print(f"[{name}] examples={len(records)}, unique_products={len(products)}, "
          f"payment={dict(pay_counts)}, item_status={dict(status_counts)}")


def evaluate_predictions(eval_records: list[dict[str, Any]], pred_path: Path) -> None:
    preds_by_prompt: dict[str, str] = {}
    for line in pred_path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        row = json.loads(line)
        preds_by_prompt[row["prompt"]] = row.get("prediction") or row.get("completion", "")

    valid_json = 0
    schema_ok = 0
    pay_match = 0
    cust_match = 0
    tp = fp = fn = 0

    for rec in eval_records:
        gold = rec["completion"]
        raw_pred = preds_by_prompt.get(rec["prompt"], "")
        try:
            pred = json.loads(raw_pred) if isinstance(raw_pred, str) else raw_pred
            valid_json += 1
        except Exception:
            fn += len(gold["items"])
            continue

        if not validate_completion_obj(pred):
            schema_ok += 1
        if pred.get("payment_status") == gold["payment_status"]:
            pay_match += 1
        if pred.get("customer_name") == gold["customer_name"]:
            cust_match += 1

        gold_prods = Counter(it["product_name"] for it in gold["items"])
        pred_prods = Counter(it.get("product_name", "") for it in pred.get("items", []))
        for k, v in (gold_prods & pred_prods).items():
            tp += v
        for k, v in (pred_prods - gold_prods).items():
            fp += v
        for k, v in (gold_prods - pred_prods).items():
            fn += v

    n = len(eval_records)
    prec = tp / (tp + fp) if (tp + fp) else 0.0
    rec_score = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = 2 * prec * rec_score / (prec + rec_score) if (prec + rec_score) else 0.0

    print("\n--- Prediction Evaluation ---")
    print(f"Valid JSON:       {valid_json}/{n} ({valid_json / n:.1%})")
    print(f"Schema Compliant: {schema_ok}/{n} ({schema_ok / n:.1%})")
    print(f"Payment Accuracy: {pay_match}/{n} ({pay_match / n:.1%})")
    print(f"Customer Acc:     {cust_match}/{n} ({cust_match / n:.1%})")
    print(f"Product F1:       {f1:.3f} (P={prec:.3f}, R={rec_score:.3f})")


def main() -> None:
    parser = argparse.ArgumentParser(description="Validate and evaluate VyapaarAI datasets")
    parser.add_argument("--predictions", type=Path, default=None, help="Optional predictions JSONL")
    args = parser.parse_args()

    base = Path(__file__).resolve().parent / "dataset"
    train_path = base / "train_seed.jsonl"
    eval_path = base / "eval.jsonl"

    train_recs, train_errs = validate_jsonl(train_path)
    eval_recs, eval_errs = validate_jsonl(eval_path)

    overlap = {r["prompt"] for r in train_recs} & {r["prompt"] for r in eval_recs}
    if overlap:
        eval_errs.append(f"Found {len(overlap)} overlapping prompts between train and eval!")

    print_stats("train_seed.jsonl", train_recs)
    print_stats("eval.jsonl", eval_recs)

    all_errs = train_errs + eval_errs
    if all_errs:
        print(f"\nFAILED with {len(all_errs)} errors:")
        for e in all_errs[:20]:
            print("  -", e)
        raise SystemExit(1)

    print("\nALL VALIDATION CHECKS PASSED (schema, minification, uniqueness, disjointness).")

    if args.predictions:
        evaluate_predictions(eval_recs, args.predictions)


if __name__ == "__main__":
    main()
