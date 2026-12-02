#!/usr/bin/env python3
"""Discover real city sign-code triples from the LOCUS municipal-code corpus.

For each jurisdiction, aggregate every section whose header or content is about
signs / signage / outdoor advertising, then extract explicit area / height /
permit language with the shared, general-purpose extractor. Nothing is invented:
a candidate is emitted only when all three values are found in real code text.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

import pyarrow.parquet as pq

from extract_dataset_candidates import (
    SUFFIXES,
    clean_text,
    extract_triple,
    jurisdiction_key,
    triple_text,
)

TITLE_RE = re.compile(r"\b(signs?|signage|outdoor advertising|billboards?)\b", re.I)
CONTENT_RE = re.compile(r"\b(signs?|signage|billboards?)\b", re.I)
SIGN_RE = re.compile(r"\b(?:sign|signs|billboard|advertising|signage)\b", re.I)


def normalize_name(value: str) -> str:
    value = (value or "").strip().lower()
    for suffix in SUFFIXES:
        if value.endswith(suffix):
            value = value[: -len(suffix)]
            break
    return re.sub(r"[^a-z0-9]", "", value).upper()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--parquet", nargs="+", required=True)
    parser.add_argument("--out", required=True)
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
            if not (TITLE_RE.search(header) or (CONTENT_RE.search(content) and SIGN_RE.search(header))):
                continue
            if len(SIGN_RE.findall(content)) < 2:
                continue
            ident = (row["state"] or "", normalize_name(row.get("jurisdiction_name") or ""), row.get("jurisdiction_type") or "")
            entry = grouped.setdefault(
                ident,
                {
                    "state": row["state"],
                    "name": row.get("jurisdiction_name") or "",
                    "type": row.get("jurisdiction_type") or "",
                    "documentId": row.get("document_id"),
                    "sections": [],
                },
            )
            entry["sections"].append((header, content))
        print(f"read {parquet}; grouped jurisdictions={len(grouped)}", file=sys.stderr)

    candidates: list[dict] = []
    for ident, entry in grouped.items():
        # Focus on city / city-county jurisdictions; skip counties and DC "other".
        if entry["type"] not in ("city", "city-county"):
            continue
        key = jurisdiction_key(entry["name"], entry["state"])
        if not key:
            continue
        combined = " ".join(f"{h}. {c}" for h, c in entry["sections"])
        if len(SIGN_RE.findall(combined)) < 10:
            continue
        triple = extract_triple(combined)
        if not triple:
            continue
        reviewed = "2026-11-30"
        source_url = "https://huggingface.co/datasets/LocalLaws/LOCUS-v1"
        payload = {
            "status": "MUNICIPAL_REFERENCE",
            "scope": "MUNICIPAL_CONDITIONAL",
            "reviewedAt": reviewed,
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
                "maxArea": {"value": triple["maxArea"], "condition": triple["conditions"]["maxArea"]},
                "height": {"value": triple["height"], "condition": triple["conditions"]["height"]},
                "permit": {"value": triple["permit"], "condition": triple["conditions"]["permit"]},
            },
            "guidance": [
                "Values extracted from the official municipal sign-code text in the LOCUS corpus.",
                "Confirm the current adopted code, zoning district, sign classification and exceptions before use.",
            ],
            "limitations": [
                "Conditional candidate: corpus retrieval is not a permit approval and may lag the adopted code.",
            ],
        }
        encoded = json.dumps(payload, separators=(",", ":"), ensure_ascii=False)
        candidates.append(
            {
                "jurisdictionKey": key,
                "city": entry["name"],
                "state": entry["state"],
                "type": entry["type"],
                "documentId": entry["documentId"],
                "sections": len(entry["sections"]),
                "sourceUrls": [source_url],
                "payload": payload,
                "payloadSha256": hashlib.sha256(encoded.encode()).hexdigest(),
                "sourceSha256": hashlib.sha256(triple["conditions"]["maxArea"].encode()).hexdigest(),
                "reviewedAt": reviewed,
                "extractionNote": "LOCUS corpus candidate; verify current municipal code before publication.",
            }
        )

    payload = {"grouped": len(grouped), "candidates": candidates}
    Path(args.out).write_text(json.dumps(payload, indent=2) + "\n")
    print(json.dumps({"grouped": len(grouped), "candidates": len(candidates)}))


if __name__ == "__main__":
    main()
