#!/usr/bin/env python3
"""Discover real city sign-code triples from public municipal-code corpora.

The source index is the American Municipal Law dataset's official-source merge:
each row carries an official source URL, GNIS, city and state. We use those rows
only to locate official documents, then extract explicit area / height / permit
language. No value is invented and no row is emitted unless all three are found.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import hashlib
import html
import json
import re
import sys
import urllib.request
from collections import defaultdict
from pathlib import Path

import pyarrow.parquet as pq

DATASET = "https://huggingface.co/datasets/endomorphosis/american_municipal_law/resolve/main"
SUFFIXES = (" city", " town", " village", " township", " borough", " parish", " cdp", " city and borough")
AREA_UNITS = r"(?:square\s+feet|sq\.?\s*ft\.?|sqft)"
HEIGHT_UNITS = r"(?:feet|ft\.?)"
CAP_WORDS = r"(?:not\s+(?:to\s+)?exceed|maximum|max|larger\s+than|greater\s+than|limited\s+to|shall\s+not\s+be\s+(?:larger|greater)|no\s+larger\s+than)"
PERMIT_RE = re.compile(
    r"\b(?:sign\s+permit|permit\s+(?:is|shall\s+be)\s+required|no\s+sign\s+shall\b[^.]{0,180}\bpermit\b)\b",
    re.I,
)
SIGN_RE = re.compile(r"\b(?:sign|signs|billboard|advertising)\b", re.I)


def clean_text(raw: str) -> str:
    text = html.unescape(re.sub(r"<[^>]+>", " ", raw or ""))
    return re.sub(r"\s+", " ", text).strip()


def normalize_name(value: str) -> str:
    value = (value or "").strip().lower()
    for suffix in SUFFIXES:
        if value.endswith(suffix):
            value = value[: -len(suffix)]
            break
    return re.sub(r"[^a-z0-9]", "", value).upper()


def jurisdiction_key(name: str, state: str) -> str | None:
    norm = normalize_name(name)
    if not norm or not re.fullmatch(r"[A-Z]{2}", state or ""):
        return None
    return f"US:{state}:CITY:{norm}:GENERAL"


def sentence_around(text: str, start: int, end: int, width: int = 110) -> str:
    left = max(0, start - width)
    right = min(len(text), end + width)
    for boundary in (". ", "; "):
        found = text.rfind(boundary, left, start)
        if found != -1:
            left = found + len(boundary)
        found = text.find(boundary, end, right)
        if found != -1:
            right = found + 1
            break
    return text[left:right].strip()


def find_area(text: str) -> tuple[str, str] | None:
    patterns = [
        re.compile(
            rf"\b{CAP_WORDS}\b[^.]{{0,140}}?\b(\d{{1,5}}(?:,\d{{3}})*)\s*{AREA_UNITS}",
            re.I,
        ),
        re.compile(
            rf"\b(\d{{1,5}}(?:,\d{{3}})*)\s*{AREA_UNITS}\b[^.]{{0,80}}?\b(?:maximum|max|limit|cap)\b",
            re.I,
        ),
        re.compile(r"\b(\d{{1,3}})\s*%\s*of\s+(?:the\s+)?(?:facade|façade|wall\s+area)", re.I),
    ]
    matches: list[tuple[int, str, str]] = []
    for pattern in patterns:
        for match in pattern.finditer(text):
            window = text[max(0, match.start() - 180) : min(len(text), match.end() + 120)]
            if len(SIGN_RE.findall(window)) < 2:
                continue
            number = int(match.group(1).replace(",", ""))
            if number <= 0 or number > 100000:
                continue
            score = len(SIGN_RE.findall(window)) * 3
            lower = window.lower()
            if "sign area" in lower or "size limitation" in lower or "area of such sign" in lower:
                score += 6
            if "bulletin" in lower or "flag" in lower:
                score -= 5
            condition = sentence_around(text, match.start(), match.end())
            if not SIGN_RE.search(condition):
                continue
            value = f"{number}% of facade" if "%" in match.group(0) else f"{number} sq ft"
            matches.append((score, value, condition[:240]))
    if not matches:
        return None
    _, value, condition = max(matches, key=lambda item: item[0])
    return value, condition


def find_height(text: str) -> tuple[str, str] | None:
    patterns = [
        re.compile(
            rf"\b(?:height|sign)\b[^.]{{0,160}}?(?:{CAP_WORDS})[^.]{{0,100}}?\b(\d{{1,3}})\s*{HEIGHT_UNITS}",
            re.I,
        ),
        re.compile(
            rf"\b(\d{{1,3}})\s*{HEIGHT_UNITS}\b[^.]{{0,80}}?\b(?:in height|high)\b",
            re.I,
        ),
        re.compile(r"\(\s*(\d{{1,3}})\s*\)\s*" + HEIGHT_UNITS, re.I),
        re.compile(
            rf"\b(?:height|high|tall)\b[^.]{{0,140}}?\b(\d{{1,3}})\s*{HEIGHT_UNITS}",
            re.I,
        ),
    ]
    matches: list[tuple[int, str, str]] = []
    for pattern in patterns:
        for match in pattern.finditer(text):
            window = text[max(0, match.start() - 200) : min(len(text), match.end() + 120)]
            if len(SIGN_RE.findall(window)) < 1:
                continue
            number = int(match.group(1))
            if number <= 0 or number > 200:
                continue
            lower = window.lower()
            if "fixture" in lower or "lighting" in lower:
                continue
            score = len(SIGN_RE.findall(window)) * 3
            if "in height" in lower or "height shall" in lower:
                score += 5
            if "above sidewalk" in lower or "above grade" in lower:
                score -= 4
            condition = sentence_around(text, match.start(), match.end())
            if not SIGN_RE.search(condition):
                continue
            matches.append((score, f"{number} ft", condition[:240]))
    if not matches:
        return None
    _, value, condition = max(matches, key=lambda item: item[0])
    return value, condition


def find_permit(text: str) -> tuple[str, str] | None:
    match = PERMIT_RE.search(text)
    if not match:
        return None
    window = text[max(0, match.start() - 160) : min(len(text), match.end() + 160)]
    if len(SIGN_RE.findall(window)) < 1:
        return None
    condition = sentence_around(text, match.start(), match.end())
    if not SIGN_RE.search(condition):
        return None
    return "Permit required", condition[:240]


def extract_triple(text: str) -> dict | None:
    if len(SIGN_RE.findall(text)) < 5:
        return None
    area = find_area(text)
    height = find_height(text)
    permit = find_permit(text)
    if not (area and height and permit):
        return None
    return {
        "maxArea": area[0],
        "height": height[0],
        "permit": permit[0],
        "conditions": {
            "maxArea": area[1],
            "height": height[1],
            "permit": permit[1],
        },
    }


def load_source_index(path: Path) -> dict[str, dict]:
    grouped: dict[str, dict] = {}
    with path.open() as handle:
        for line in handle:
            row = json.loads(line)
            match = row["jurisdiction_match"]
            target = row["target"]
            gnis = match["gnis"]
            entry = grouped.setdefault(
                gnis,
                {
                    "gnis": gnis,
                    "name": match["name"],
                    "gazetteerName": match.get("gaz_name"),
                    "state": match["state"],
                    "htmlFile": target.get("html_file"),
                    "citationFile": target.get("citation_file"),
                    "sources": [],
                },
            )
            source_url = row["law"].get("source_url")
            if source_url and source_url not in entry["sources"]:
                entry["sources"].append(source_url)
    return grouped


def download(hf_file: str, cache: Path) -> Path | None:
    if not hf_file:
        return None
    target = cache / hf_file.replace("/", "__")
    if target.exists():
        return target
    request = urllib.request.Request(
        f"{DATASET}/{hf_file}",
        headers={"User-Agent": "sign-code-candidate-discovery/1.0"},
    )
    try:
        with urllib.request.urlopen(request, timeout=90) as response:
            payload = response.read()
    except Exception as error:  # noqa: BLE001 - network discovery is best-effort
        print(f"DOWNLOAD_FAILED {hf_file}: {error}", file=sys.stderr)
        return None
    target.write_bytes(payload)
    return target


def read_rows(path: Path) -> list[dict]:
    table = pq.read_table(path)
    return table.to_pylist()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-rows", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--cache", required=True)
    parser.add_argument("--limit", type=int)
    args = parser.parse_args()

    index = load_source_index(Path(args.source_rows))
    entries = list(index.values())
    if args.limit:
        entries = entries[: args.limit]
    cache = Path(args.cache)
    cache.mkdir(parents=True, exist_ok=True)

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        files = dict(
            zip(
                (entry["gnis"] for entry in entries),
                pool.map(lambda entry: download(entry["htmlFile"], cache), entries),
            )
        )

    candidates: list[dict] = []
    scanned = 0
    for entry in entries:
        path = files[entry["gnis"]]
        if not path:
            continue
        scanned += 1
        best: dict | None = None
        for row in read_rows(path):
            title = clean_text(row.get("html_title") or "")
            text = f"{title}. {clean_text(row.get('html') or '')}"
            triple = extract_triple(text)
            if not triple:
                continue
            score = len(SIGN_RE.findall(text))
            score += 50 if "sign" in title.lower() else 0
            if best is None or score > best["score"]:
                best = {"score": score, "triple": triple, "title": title}
        if not best:
            continue
        key = jurisdiction_key(entry["name"], entry["state"])
        if not key:
            continue
        reviewed = "2026-11-30"
        payload = {
            "status": "MUNICIPAL_REFERENCE",
            "scope": "MUNICIPAL_CONDITIONAL",
            "reviewedAt": reviewed,
            "sources": [
                {"title": best["title"] or f"{entry['name']} official sign rules", "url": url}
                for url in entry["sources"][:4]
            ],
            "maxArea": triple_text(best["triple"], "maxArea"),
            "height": triple_text(best["triple"], "height"),
            "permit": triple_text(best["triple"], "permit"),
            "summary": {
                "applicability": f"{entry['name']}, {entry['state']} official sign rules · Confirm zone & classification",
                "maxArea": {
                    "value": best["triple"]["maxArea"],
                    "condition": best["triple"]["conditions"]["maxArea"],
                },
                "height": {
                    "value": best["triple"]["height"],
                    "condition": best["triple"]["conditions"]["height"],
                },
                "permit": {
                    "value": best["triple"]["permit"],
                    "condition": best["triple"]["conditions"]["permit"],
                },
            },
            "guidance": [
                "Values were extracted from official municipal-sign text discovered in a public corpus.",
                "Confirm the current adopted code, zoning district, sign classification and exceptions before use.",
            ],
            "limitations": [
                "Conditional candidate: corpus retrieval is not a permit approval and may lag the adopted code.",
            ],
        }
        payload["jurisdictionText"] = f"{entry['name']}, {entry['state']}"
        encoded = json.dumps(payload, separators=(",", ":"), ensure_ascii=False)
        candidates.append(
            {
                "jurisdictionKey": key,
                "gnis": entry["gnis"],
                "city": entry["name"],
                "state": entry["state"],
                "sourceUrls": entry["sources"],
                "payload": payload,
                "payloadSha256": hashlib.sha256(encoded.encode()).hexdigest(),
                "sourceSha256": hashlib.sha256(best["triple"]["conditions"]["maxArea"].encode()).hexdigest(),
                "reviewedAt": reviewed,
                "extractionNote": "Official-source corpus candidate; verify current municipal code before publication.",
            }
        )

    Path(args.out).write_text(json.dumps({"scanned": scanned, "rows": candidates}, indent=2) + "\n")
    print(json.dumps({"scanned": scanned, "candidates": len(candidates)}))


def triple_text(triple: dict, key: str) -> str:
    condition = triple["conditions"][key]
    return f"{triple[key]} — {condition[:160]}"


if __name__ == "__main__":
    main()
