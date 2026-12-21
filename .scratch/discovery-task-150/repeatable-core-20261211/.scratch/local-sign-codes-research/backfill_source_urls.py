#!/usr/bin/env python3
"""Resolve reviewable source URLs for city-level sign-code triples.

The city metric archive already stores the extracted values and conditions in
source_url/source_scope/condition columns. This script does not add fields. It
only replaces the generic LOCUS landing-page URL with a per-jurisdiction URL:

1. an official municipal-code URL when the local AML/Zenodo/registry corpora
   provide one for the same jurisdiction; otherwise
2. a LOCUS Dataset Viewer link filtered to the exact source document_id used
   by the extraction.

Inputs are the pinned exports and candidates already present in .scratch. The
output is an idempotent SQL update plus an audit JSON; no database write here.
"""

from __future__ import annotations

import argparse
import csv
import json
import re
import unicodedata
from collections import Counter
from pathlib import Path
from urllib.parse import quote

# Storefront/on-premise sign only. Billboard, off-premises, outdoor-advertising
# and roadside/freeway/interstate rules are not usable for this product.
HIGHWAY_RE = re.compile(
    r"\b(?:billboards?|off[- ]premis(?:e|es)|outdoor\s+advertising|"
    r"advertising\s+display|highway|interstate|freeway|I-\d{1,3})\b",
    re.I,
)

LSAD_SUFFIX_RE = re.compile(
    r"(?: city and borough| consolidated government| metropolitan government|"
    r" unified government| urban county| borough| city| town| village|"
    r" municipality| corporation)$",
    re.I,
)
GENERIC_LOCUS = "https://huggingface.co/datasets/LocalLaws/LOCUS-v1"
CODIFIER_HOSTS = {
    "library.municode.com",
    "ecode360.com",
    "codelibrary.amlegal.com",
}


def registry_key(name: str, state: str) -> str | None:
    """Match scripts/sign-codes/build-municipal-registry-import.mjs."""
    value = LSAD_SUFFIX_RE.sub("", str(name or ""))
    value = unicodedata.normalize("NFKD", value)
    value = "".join(ch for ch in value if not unicodedata.combining(ch))
    normalized = re.sub(r"[^A-Z]+", "_", value.upper()).strip("_")
    if not re.fullmatch(r"[A-Z][A-Z_]{1,79}", normalized):
        return None
    return f"US:{state.upper()}:CITY:{normalized}:GENERAL"


def norm_slug(value: str) -> str:
    return re.sub(r"[^a-z0-9]", "", str(value or "").lower())


def host_of(url: str) -> str:
    return re.sub(r"^https?://", "", url, flags=re.I).split("/", 1)[0].lower()


def url_is_for_city(url: str, city: str, state: str) -> bool:
    """Reject obvious cross-jurisdiction links such as Warner, OK -> warnernh.gov."""
    host = host_of(url)
    if host in CODIFIER_HOSTS:
        return True
    slug = norm_slug(city)
    host_slug = norm_slug(host)
    if slug and slug in host_slug:
        return True
    # .gov hosts often use an abbreviation instead of the full city name.
    if host.endswith(".gov") and state.lower() in host_slug:
        return True
    return False


def locus_viewer_url(document_id: str) -> str:
    where = f"\"document_id\"='{document_id}'"
    return (
        "https://huggingface.co/datasets/LocalLaws/LOCUS-v1/viewer/"
        "sections/train?filter=" + quote(where, safe="")
    )


def iter_values_tuples(sql: str):
    """Yield top-level values(...) tuples, ignoring parentheses inside quotes."""
    pos = 0
    while True:
        match = re.search(r"values\s*\(", sql[pos:], re.I)
        if not match:
            break
        start = pos + match.end()
        depth = 1
        quoted = False
        i = start
        while i < len(sql) and depth:
            ch = sql[i]
            if quoted:
                if ch == "'":
                    if i + 1 < len(sql) and sql[i + 1] == "'":
                        i += 2
                        continue
                    quoted = False
            elif ch == "'":
                quoted = True
            elif ch == "(":
                depth += 1
            elif ch == ")":
                depth -= 1
            i += 1
        if depth:
            break
        yield sql[start : i - 1]
        pos = i


def split_fields(body: str) -> list[str]:
    fields: list[str] = []
    buf: list[str] = []
    quoted = False
    i = 0
    while i < len(body):
        ch = body[i]
        if quoted:
            if ch == "'":
                if i + 1 < len(body) and body[i + 1] == "'":
                    buf.append("'")
                    i += 2
                    continue
                quoted = False
            else:
                buf.append(ch)
        elif ch == "'":
            quoted = True
        elif ch == ",":
            fields.append("".join(buf).strip())
            buf = []
        else:
            buf.append(ch)
        i += 1
    fields.append("".join(buf).strip())
    return fields


def parse_export(path: Path) -> list[dict]:
    rows: list[dict] = []
    for body in iter_values_tuples(path.read_text(encoding="utf-8")):
        fields = split_fields(body)
        if len(fields) < 15:
            continue
        rows.append(
            {
                "jurisdictionKey": fields[0],
                "cityName": fields[1],
                "stateCode": fields[2],
                "metricOrigin": fields[3],
                "maxArea": fields[4],
                "height": fields[5],
                "permit": fields[6],
                "areaCondition": fields[7],
                "heightCondition": fields[8],
                "permitCondition": fields[9],
                "sourceScope": fields[10],
                "sourceUrl": fields[11],
            }
        )
    return rows


def load_json(base: Path, name: str):
    payload = json.loads((base / name).read_text(encoding="utf-8"))
    if isinstance(payload, dict):
        for key in ("rows", "candidates"):
            if isinstance(payload.get(key), list):
                return payload[key]
    return payload if isinstance(payload, list) else []


def condition_text(row: dict) -> str:
    summary = (row.get("payload") or {}).get("summary") or {}
    value = summary.get("maxArea") or {}
    return str(value.get("condition") or "")


def is_highway_or_billboard(row: dict) -> bool:
    conditions = " ".join(
        str(row.get(field) or "")
        for field in ("areaCondition", "heightCondition", "permitCondition")
    )
    return bool(HIGHWAY_RE.search(conditions))


def load_official_urls(base: Path) -> dict[str, str]:
    resolved: dict[str, str] = {}
    for name in (
        "dataset-candidates-2026-11-30.json",
        "city-candidates-curated-2026-11-30.json",
        "municipal-extracted-candidates-2026-11-30.json",
    ):
        for row in load_json(base, name):
            key = registry_key(row.get("city") or "", row.get("state") or "")
            if not key:
                continue
            urls = [u for u in (row.get("sourceUrls") or []) if str(u).startswith("https://")]
            if not urls and isinstance((row.get("payload") or {}).get("sources"), list):
                urls = [
                    str(src["url"])
                    for src in row["payload"]["sources"]
                    if src.get("url", "").startswith("https://")
                ]
            for url in urls:
                if url_is_for_city(url, row.get("city") or "", row.get("state") or ""):
                    resolved.setdefault(key, url)
                    break

    index_path = base / "source-cache/us-city-sign-codes-index-2026.csv"
    if index_path.exists():
        with index_path.open(encoding="utf-8-sig", newline="") as handle:
            for row in csv.DictReader(handle):
                key = registry_key(row.get("city") or "", row.get("state") or "")
                url = str(row.get("ordinance_source_url") or "")
                if key and url.startswith("https://") and url_is_for_city(
                    url, row.get("city") or "", row.get("state") or ""
                ):
                    resolved.setdefault(key, url)
    return resolved


def load_locus_documents(base: Path) -> dict[str, list[dict]]:
    by_key: dict[str, list[dict]] = {}
    for name in (
        "locus-candidates-all.json",
        "locus-v2-candidates-2026-11-30.json",
    ):
        for row in load_json(base, name):
            document_id = row.get("documentId")
            if not document_id:
                continue
            keys = {
                row.get("jurisdictionKey"),
                registry_key(row.get("city") or "", row.get("state") or ""),
            }
            for key in keys:
                if not key:
                    continue
                by_key.setdefault(str(key), []).append(
                    {
                        "documentId": str(document_id),
                        "condition": condition_text(row),
                        "source": name,
                    }
                )
    return by_key


def condition_prefix_match(left: str, right: str) -> bool:
    def clean(value: str) -> str:
        return re.sub(r"[^a-z0-9]+", " ", str(value or "").lower()).strip()

    a, b = clean(left), clean(right)
    if not a or not b:
        return False
    return a[:70] == b[:70] or a in b or b in a


def sql_literal(value: str) -> str:
    return "'" + str(value).replace("'", "''") + "'"


def render_downgrade_sql(keys: list[str]) -> str:
    lines = [
        "-- Rows whose evidence was billboard / off-premises / roadside rather than storefront signs.",
        "-- They are removed from CITY_VERIFIED; source_url is cleared so no billboard link is displayed.",
        "update app.sign_code_city_metric_archive",
        "set metric_origin = 'NONE',",
        "    max_area = null, height = null, permit = null,",
        "    area_condition = null, height_condition = null, permit_condition = null,",
        "    source_scope = null, source_url = null, updated_at = now()",
        "where jurisdiction_key in (",
    ]
    for index, key in enumerate(keys):
        suffix = "," if index < len(keys) - 1 else ""
        lines.append(f"  {sql_literal(key)}{suffix}")
    lines.extend(
        [
            ")",
            "  and metric_origin = 'CITY_VERIFIED';",
            "",
        ]
    )
    return "\n".join(lines)


def render_sql(updates: list[tuple[str, str]]) -> str:
    lines = [
        "-- Backfill reviewable source URLs for storefront/on-premise city sign rules only.",
        "-- No schema change: only app.sign_code_city_metric_archive.source_url is updated.",
        "-- Billboard/off-premises/roadside rows are excluded and downgraded separately.",
        "-- Official municipal-code URLs are preferred; LOCUS rows link to the exact document_id.",
        "-- Idempotent: rows with the same source_url are left untouched.",
        "update app.sign_code_city_metric_archive as a",
        "set source_url = v.source_url, updated_at = now()",
        "from (values",
    ]
    for index, (key, url) in enumerate(updates):
        suffix = "," if index < len(updates) - 1 else ""
        lines.append(f"  ({sql_literal(key)}, {sql_literal(url)}){suffix}")
    lines.extend(
        [
            ") as v(jurisdiction_key, source_url)",
            "where a.jurisdiction_key = v.jurisdiction_key",
            "  and a.metric_origin = 'CITY_VERIFIED'",
            "  and a.source_url is distinct from v.source_url;",
            "",
        ]
    )
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--base",
        default="/Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/local-sign-codes-research",
    )
    parser.add_argument(
        "--exports",
        default="/Users/chenzhijiang/Documents/ChatGPT/totti/supabase/exports",
    )
    parser.add_argument("--out-sql", required=True)
    parser.add_argument("--out-downgrade-sql", required=True)
    parser.add_argument("--out-json", required=True)
    args = parser.parse_args()

    base = Path(args.base)
    exports = Path(args.exports)
    rows = parse_export(exports / "city_verified_431.sql")
    rows += parse_export(exports / "city_verified_v2_high_confidence_204.sql")

    official = load_official_urls(base)
    locus_documents = load_locus_documents(base)

    resolutions: list[dict] = []
    excluded_keys: list[str] = []
    for row in rows:
        key = row["jurisdictionKey"]
        if is_highway_or_billboard(row):
            excluded_keys.append(key)
            resolutions.append(
                {
                    "jurisdictionKey": key,
                    "cityName": row["cityName"],
                    "stateCode": row["stateCode"],
                    "sourceUrl": None,
                    "resolution": "excluded_highway_billboard",
                    "storefrontEligible": False,
                    "changed": False,
                }
            )
            continue

        url = row["sourceUrl"]
        source = "already_official" if url and url != GENERIC_LOCUS else "unresolved"
        if url == GENERIC_LOCUS or not url:
            if key in official:
                url = official[key]
                source = "official_municipal_code"
            else:
                candidates = locus_documents.get(key, [])
                matched = [
                    item
                    for item in candidates
                    if condition_prefix_match(item["condition"], row["areaCondition"])
                ]
                chosen = matched[0] if matched else (candidates[0] if candidates else None)
                if chosen:
                    url = locus_viewer_url(chosen["documentId"])
                    source = (
                        "locus_document_exact"
                        if matched
                        else "locus_document_jurisdiction_only"
                    )
        resolutions.append(
            {
                "jurisdictionKey": key,
                "cityName": row["cityName"],
                "stateCode": row["stateCode"],
                "sourceUrl": url,
                "resolution": source,
                "storefrontEligible": True,
                "changed": url != row["sourceUrl"],
            }
        )

    changed = [item for item in resolutions if item["changed"]]
    Path(args.out_sql).write_text(
        render_sql([(r["jurisdictionKey"], r["sourceUrl"]) for r in changed]),
        encoding="utf-8",
    )
    Path(args.out_downgrade_sql).write_text(
        render_downgrade_sql(excluded_keys), encoding="utf-8"
    )
    audit = {
        "generatedFrom": [
            "supabase/exports/city_verified_431.sql",
            "supabase/exports/city_verified_v2_high_confidence_204.sql",
        ],
        "rows": len(resolutions),
        "storefrontEligibleRows": len(resolutions) - len(excluded_keys),
        "excludedHighwayBillboardRows": len(excluded_keys),
        "changedRows": len(changed),
        "resolutionCounts": dict(Counter(item["resolution"] for item in resolutions)),
        "changedResolutionCounts": dict(Counter(item["resolution"] for item in changed)),
        "sourceUrlDistinct": len(
            {item["sourceUrl"] for item in resolutions if item["sourceUrl"]}
        ),
        "rowsData": resolutions,
    }
    Path(args.out_json).write_text(json.dumps(audit, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: v for k, v in audit.items() if k != "rowsData"}, indent=2))


if __name__ == "__main__":
    main()
