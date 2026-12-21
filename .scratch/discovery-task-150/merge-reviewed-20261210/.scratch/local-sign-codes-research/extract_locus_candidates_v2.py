#!/usr/bin/env python3
"""LOCUS v1.1 city three-metric discovery with cross-section evidence."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import unicodedata
from pathlib import Path

import pyarrow.parquet as pq

from extract_dataset_candidates import clean_text, jurisdiction_key, triple_text
from sign_metric_extractor_v2 import SIGN_RE, choose_triple, is_sign_section

LSAD_SUFFIX_RE = re.compile(
    r"(?: city and borough| consolidated government| metropolitan government|"
    r" unified government| urban county| borough| city| town| village|"
    r" municipality| corporation)$",
    re.I,
)


def normalize_name(value: str) -> str:
    return "".join(ch for ch in (value or "").lower() if ch.isalnum()).upper()


def registry_jurisdiction_key(name: str, state: str) -> str | None:
    """Match scripts/sign-codes/build-municipal-registry-import.mjs exactly."""
    value = LSAD_SUFFIX_RE.sub("", str(name or ""))
    value = unicodedata.normalize("NFKD", value)
    value = "".join(ch for ch in value if not unicodedata.combining(ch))
    normalized = re.sub(r"[^A-Z]+", "_", value.upper()).strip("_")
    if not re.fullmatch(r"[A-Z][A-Z_]{1,79}", normalized):
        return None
    return f"US:{state}:CITY:{normalized}:GENERAL"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--parquet", nargs="+", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--reviewed-at", default="2026-11-30")
    args = parser.parse_args()

    grouped: dict[tuple[str, str, str], dict] = {}
    for parquet in args.parquet:
        table = pq.read_table(
            parquet,
            columns=[
                "document_id",
                "state",
                "jurisdiction_name",
                "jurisdiction_type",
                "header",
                "content",
            ],
        )
        for row in table.to_pylist():
            header = clean_text(row.get("header") or "")
            content = clean_text(row.get("content") or "")
            if not is_sign_section(header, content):
                continue
            ident = (
                row.get("state") or "",
                normalize_name(row.get("jurisdiction_name") or ""),
                row.get("jurisdiction_type") or "",
            )
            entry = grouped.setdefault(
                ident,
                {
                    "state": row.get("state") or "",
                    "name": row.get("jurisdiction_name") or "",
                    "type": row.get("jurisdiction_type") or "",
                    "documentId": row.get("document_id"),
                    "sections": [],
                },
            )
            entry["sections"].append((header, content))
        print(f"read {parquet}; grouped jurisdictions={len(grouped)}", file=sys.stderr)

    candidates: list[dict] = []
    by_key: dict[str, dict] = {}
    for entry in grouped.values():
        if entry["type"] not in ("city", "city-county"):
            continue
        key = registry_jurisdiction_key(entry["name"], entry["state"])
        if not key:
            continue
        combined = " ".join(f"{h}. {c}" for h, c in entry["sections"])
        if len(SIGN_RE.findall(combined)) < 4:
            continue
        triple = choose_triple(entry["sections"])
        if not triple:
            continue
        source_url = "https://huggingface.co/datasets/LocalLaws/LOCUS-v1"
        payload = {
            "status": "MUNICIPAL_REFERENCE",
            "scope": "MUNICIPAL_CONDITIONAL",
            "reviewedAt": args.reviewed_at,
            "jurisdictionText": f"{entry['name']}, {entry['state']}",
            "sources": [
                {
                    "title": f"{entry['name']} sign regulations (LOCUS document {entry['documentId']})",
                    "url": source_url,
                }
            ],
            "maxArea": triple_text(triple, "maxArea"),
            "height": triple_text(triple, "height"),
            "permit": triple_text(triple, "permit"),
            "summary": {
                "applicability": f"{entry['name']}, {entry['state']} official sign rules · Confirm zone & classification",
                "maxArea": {
                    "value": triple["maxArea"],
                    "condition": triple["conditions"]["maxArea"],
                },
                "height": {
                    "value": triple["height"],
                    "condition": triple["conditions"]["height"],
                },
                "permit": {
                    "value": triple["permit"],
                    "condition": triple["conditions"]["permit"],
                },
            },
            "guidance": [
                "Values extracted from official municipal sign-code text in the LOCUS corpus.",
                "Confirm the current adopted code, zoning district, sign classification and exceptions before use.",
            ],
            "limitations": [
                "Conditional candidate: corpus retrieval is not a permit approval and may lag the adopted code.",
            ],
        }
        encoded = json.dumps(payload, separators=(",", ":"), ensure_ascii=False)
        candidate = {
            "jurisdictionKey": key,
            "city": entry["name"],
            "state": entry["state"],
            "type": entry["type"],
            "documentId": entry["documentId"],
            "sections": len(entry["sections"]),
            "score": triple["score"],
            "sameSection": triple["sameSection"],
            "sourceUrls": [source_url],
            "payload": payload,
            "payloadSha256": hashlib.sha256(encoded.encode()).hexdigest(),
            "sourceSha256": hashlib.sha256(
                triple["conditions"]["maxArea"].encode()
            ).hexdigest(),
            "reviewedAt": args.reviewed_at,
            "extractionNote": (
                "LOCUS v2 cross-section corpus candidate; "
                "verify current municipal code before publication."
            ),
        }
        previous = by_key.get(key)
        if previous is None or candidate["score"] > previous["score"]:
            by_key[key] = candidate

    candidates = list(by_key.values())
    output = {"grouped": len(grouped), "candidates": candidates}
    Path(args.out).write_text(json.dumps(output, indent=2) + "\n")
    print(json.dumps({"grouped": len(grouped), "candidates": len(candidates)}))


if __name__ == "__main__":
    main()
