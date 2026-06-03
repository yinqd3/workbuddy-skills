#!/usr/bin/env python3
"""
Tool Call Input Repair Utility

Implements the "validate-then-repair" pipeline for LLM tool calling.
Four common shape repairs + Markdown autolink unwrapping.

Usage:
    python repair.py --input '<json>' --schema-path schema.json --tool-name writeFile
    python repair.py --input '<json>' --schema-json '<zod-schema>' --tool-name readFile

Output: JSON on stdout with { repaired, output, repairs_applied, telemetry }
"""

import argparse
import json
import re
import sys
from typing import Any, Optional


# ──────────────────────────────────────────────
# Repair 1: Strip null values from objects
# ──────────────────────────────────────────────
def repair_strip_nulls(obj: dict) -> tuple[dict, bool]:
    """Remove keys whose value is null. Returns (repaired_obj, applied)."""
    if not isinstance(obj, dict):
        return obj, False
    null_keys = [k for k, v in obj.items() if v is None]
    if not null_keys:
        return obj, False
    repaired = {k: v for k, v in obj.items() if v is not None}
    return repaired, True


# ──────────────────────────────────────────────
# Repair 2: Parse stringified JSON arrays/objects
# ──────────────────────────────────────────────
def repair_json_parse(value: Any) -> tuple[Any, bool]:
    """If value is a JSON-encoded string of an array/object, parse it.
    Returns (parsed_value, applied)."""
    if not isinstance(value, str):
        return value, False
    stripped = value.strip()
    if not (stripped.startswith("[") or stripped.startswith("{")):
        return value, False
    try:
        parsed = json.loads(stripped)
        if isinstance(parsed, (list, dict)):
            return parsed, True
    except (json.JSONDecodeError, ValueError):
        pass
    return value, False


# ──────────────────────────────────────────────
# Repair 3: Unwrap single-key object wrapping
# ──────────────────────────────────────────────
def repair_unwrap_object(value: Any, expected_type: str) -> tuple[Any, bool]:
    """If expected_type is not 'object' but value is a dict with one key,
    unwrap to the inner value. E.g., {"query": "hello"} → "hello".
    Returns (unwrapped_value, applied)."""
    if expected_type == "object":
        return value, False
    if not isinstance(value, dict):
        return value, False
    if len(value) == 1:
        return list(value.values())[0], True
    return value, False


# ──────────────────────────────────────────────
# Repair 4: Wrap bare value as single-element array
# ──────────────────────────────────────────────
def repair_wrap_array(value: Any, expected_type: str) -> tuple[Any, bool]:
    """If expected_type is 'array' but value is a string/number,
    wrap it in a single-element list.
    Returns (wrapped_value, applied)."""
    if expected_type != "array":
        return value, False
    if isinstance(value, list):
        return value, False
    if isinstance(value, (str, int, float, bool)):
        return [value], True
    return value, False


# ──────────────────────────────────────────────
# Markdown autolink unwrap
# ──────────────────────────────────────────────
def repair_autolink(value: str) -> tuple[str, bool]:
    """Unwrap degenerate Markdown autolinks where link text equals the URL
    without protocol. E.g., [notes.md](notes.md) → notes.md.
    Leaves legitimate Markdown links (e.g., [click](https://x.com)) untouched.
    Returns (unwrapped_value, applied)."""
    if not isinstance(value, str):
        return value, False
    match = re.match(r'^\[(.+?)\]\((\1)\)$', value)
    if not match:
        return value, False
    unwrapped = match.group(1)
    # Only unwrap if the result is NOT a full URL
    if re.match(r'^https?://', unwrapped):
        return value, False
    return unwrapped, True


# ──────────────────────────────────────────────
# Recursive repair walker
# ──────────────────────────────────────────────
def apply_repairs(obj: Any, schema_hints: dict | None = None) -> tuple[Any, list[str]]:
    """
    Recursively walk the input and apply all four shape repairs.
    Returns (repaired_obj, list_of_repair_names_applied).

    schema_hints can provide per-key expected types, e.g.:
        {"filePath": "array", "limit": "number"}
    """
    repairs_applied = []

    if isinstance(obj, dict):
        # First pass: strip nulls
        obj, applied = repair_strip_nulls(obj)
        if applied:
            repairs_applied.append("strip_nulls")

        # Second pass: apply repairs to each value
        for key, value in list(obj.items()):
            expected_type = (schema_hints or {}).get(key)

            # Repair 2: parse stringified JSON (MUST run before repair 4)
            new_value, applied = repair_json_parse(value)
            if applied:
                repairs_applied.append(f"json_parse:{key}")
                obj[key] = new_value
                value = new_value

            # Repair 3: unwrap object wrapping
            if expected_type:
                new_value, applied = repair_unwrap_object(value, expected_type)
                if applied:
                    repairs_applied.append(f"unwrap_object:{key}")
                    obj[key] = new_value
                    value = new_value

            # Repair 4: wrap bare value as array (MUST run after repair 2)
            if expected_type:
                new_value, applied = repair_wrap_array(value, expected_type)
                if applied:
                    repairs_applied.append(f"wrap_array:{key}")
                    obj[key] = new_value
                    value = new_value

            # Autolink unwrap for string fields
            if isinstance(value, str):
                new_value, applied = repair_autolink(value)
                if applied:
                    repairs_applied.append(f"autolink_unwrap:{key}")
                    obj[key] = new_value

            # Recurse into nested objects/arrays
            if isinstance(obj[key], (dict, list)):
                nested, nested_repairs = apply_repairs(obj[key], schema_hints)
                obj[key] = nested
                repairs_applied.extend(nested_repairs)

    elif isinstance(obj, list):
        for i, item in enumerate(obj):
            if isinstance(item, (dict, list)):
                nested, nested_repairs = apply_repairs(item, schema_hints)
                obj[i] = nested
                repairs_applied.extend(nested_repairs)

    return obj, repairs_applied


# ──────────────────────────────────────────────
# Main CLI
# ──────────────────────────────────────────────
def main():
    parser = argparse.ArgumentParser(
        description="Tool Call Input Repair Utility"
    )
    parser.add_argument(
        "--input", "-i", required=True,
        help="JSON string of the tool call arguments"
    )
    parser.add_argument(
        "--schema-path",
        help="Path to a JSON Schema or Zod schema file for type hints"
    )
    parser.add_argument(
        "--schema-hints",
        help='Inline type hints JSON, e.g. \'{"filePath":"array","limit":"number"}\''
    )
    parser.add_argument(
        "--tool-name", default="unknown",
        help="Name of the tool being called (for telemetry)"
    )
    parser.add_argument(
        "--no-autolink", action="store_true",
        help="Skip Markdown autolink unwrapping"
    )

    args = parser.parse_args()

    # Parse input
    try:
        input_obj = json.loads(args.input)
    except json.JSONDecodeError as e:
        print(json.dumps({
            "repaired": False,
            "error": f"Invalid input JSON: {e}",
            "output": None,
            "repairs_applied": [],
            "telemetry": f"tool_input_invalid:{args.tool_name}"
        }, ensure_ascii=False))
        sys.exit(1)

    # Load schema hints
    schema_hints = None
    if args.schema_path:
        try:
            with open(args.schema_path, "r", encoding="utf-8") as f:
                schema = json.load(f)
            schema_hints = _extract_hints(schema)
        except Exception as e:
            print(f"Warning: could not load schema: {e}", file=sys.stderr)

    if args.schema_hints:
        try:
            hints = json.loads(args.schema_hints)
            schema_hints = {**(schema_hints or {}), **hints}
        except json.JSONDecodeError:
            print(f"Warning: invalid schema-hints JSON", file=sys.stderr)

    # Apply repairs
    repaired_obj, repairs_applied = apply_repairs(
        input_obj, schema_hints
    )

    telemetry = (
        f"tool_input_repaired:{args.tool_name}"
        if repairs_applied
        else f"tool_input_valid:{args.tool_name}"
    )

    print(json.dumps({
        "repaired": len(repairs_applied) > 0,
        "output": repaired_obj,
        "repairs_applied": repairs_applied,
        "telemetry": telemetry
    }, ensure_ascii=False, indent=2))


def _extract_hints(schema: dict) -> dict:
    """Extract per-field type hints from a simple JSON Schema or simplified format.
    
    Supports:
    - JSON Schema: {"properties": {"filePath": {"type": "array"}}}
    - Simplified: {"filePath": "array", "limit": "number"}
    """
    if "properties" in schema:
        hints = {}
        for key, prop in schema["properties"].items():
            if isinstance(prop, dict) and "type" in prop:
                hints[key] = prop["type"]
            elif isinstance(prop, str):
                hints[key] = prop
        return hints
    # Assume simplified format
    return {
        k: v for k, v in schema.items()
        if isinstance(v, str) and not k.startswith("$")
    }


if __name__ == "__main__":
    main()
