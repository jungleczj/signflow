"""Task 150 runner: reuse the canonical Muse discovery chain helpers.

This script does not define a new discovery or contact-verification rule. It
uses scripts/contacts/build-discovery-archive.py (fetch/record/insert/source_id)
and its registered search-channel contract, only expanding the lead set to the
already registered state/representative-city sources.
"""

from __future__ import annotations

import datetime as dt
import glob
import hashlib
import json
import os
import re
import runpy
import urllib.parse
from pathlib import Path

ROOT = Path("/Users/chenzhijiang/Documents/ChatGPT/totti")
BUILD_PATH = ROOT / "scripts/contacts/build-discovery-archive.py"
STATES_GLOB = ROOT / ".scratch/us-source-registry-20261205/states*.json"
WORK = ROOT / ".scratch/discovery-task-150"
PRIVATE = ROOT / "private/discovery-contact-review-20261205/task150-scan"
NOW = dt.datetime.now(dt.timezone.utc)
WINDOW_START = NOW.date() - dt.timedelta(days=29)
ACTOR = "system:task150:registered-source-scan:20261206"

build = runpy.run_path(str(BUILD_PATH))
fetch = build["fetch"]
record = build["record"]
insert = build["insert"]
SQL = build["SQL"]
insert.__globals__["ACTOR"] = ACTOR
fetch.__globals__["OUT"] = PRIVATE

PRIVATE.mkdir(parents=True, exist_ok=True)
os.chmod(PRIVATE, 0o700)

STOREFRONT = re.compile(
    r"restaurant|cafe|coffee|retail|store|shop|commercial|office|tenant improvement"
    r"|\bTI\b|remodel|build[- ]?out|change of use|bar\b|salon|spa\b|gym\b|clinic"
    r"|daycare|brewery|tasting room|gallery|market|deli|bakery|food hall|studio",
    re.I,
)
NON_STOREFRONT = re.compile(
    r"single[- ]family|residential|roof|solar|fence|pool\b|driveway|utility"
    r"|water main|street\b|road\b|bridge|grading only|demolition only",
    re.I,
)


def load_sources() -> list[dict]:
    sources: list[dict] = []
    for path in sorted(glob.glob(str(STATES_GLOB))):
        data = json.loads(Path(path).read_text())
        states = data.get("states", []) if isinstance(data, dict) else data
        for state in states:
            for source in state.get("sources", []):
                sources.append({**source, "state_code": state.get("state_code")})
    return sources


def query_url(endpoint: str, platform: str) -> str:
    if "arcgis" in platform.lower() or "/arcgis/" in endpoint.lower() or "/rest/services/" in endpoint.lower():
        params = {"where": "1=1", "outFields": "*", "f": "json", "resultRecordCount": "100"}
    else:
        params = {"$limit": "100"}
    sep = "&" if "?" in endpoint else "?"
    return endpoint + sep + urllib.parse.urlencode(params)


def rows_from(payload) -> list[dict]:
    if isinstance(payload, list):
        return [row for row in payload if isinstance(row, dict)]
    if not isinstance(payload, dict):
        return []
    if isinstance(payload.get("features"), list):
        return [f.get("attributes", {}) for f in payload["features"] if isinstance(f, dict)]
    for key in ("results", "rows", "data", "items"):
        if isinstance(payload.get(key), list):
            return [row for row in payload[key] if isinstance(row, dict)]
    return [payload] if any(not isinstance(v, (dict, list)) for v in payload.values()) else []


def parse_date(value) -> dt.date | None:
    if value is None or value == "":
        return None
    if isinstance(value, (int, float)) or (isinstance(value, str) and value.isdigit()):
        number = float(value)
        if number > 10_000_000_000:
            number /= 1000
        try:
            return dt.datetime.fromtimestamp(number, tz=dt.timezone.utc).date()
        except Exception:
            return None
    if isinstance(value, str):
        try:
            return dt.datetime.fromisoformat(value.replace("Z", "+00:00")).date()
        except Exception:
            match = re.search(r"\d{4}-\d{2}-\d{2}", value)
            if match:
                return dt.date.fromisoformat(match.group(0))
    return None


def candidate(row: dict, source: dict) -> dict | None:
    haystack = " ".join(str(v) for v in row.values() if v is not None)
    if not STOREFRONT.search(haystack) or NON_STOREFRONT.search(haystack):
        return None
    date_field = None
    applied = None
    for key, value in row.items():
        if re.search(r"applied|filed|submitted|application", key, re.I):
            parsed = parse_date(value)
            if parsed and WINDOW_START <= parsed <= NOW.date():
                date_field, applied = key, parsed
                break
    if applied is None:
        return None
    address = ""
    for key, value in row.items():
        if re.search(r"address|location|site|street|project_name", key, re.I) and value:
            address = str(value)[:300]
            break
    record_id = ""
    for key in ("folderrsn", "record_id", "source_record_id", "permit_number", "permit", "case_number", "job_number", "objectid", "id"):
        if row.get(key) not in (None, ""):
            record_id = str(row[key])[:120]
            break
    description = ""
    for key, value in row.items():
        if re.search(r"description|scope|planned|use|project", key, re.I) and value:
            description = str(value)[:400]
            break
    return {
        "source_id": source["source_id"],
        "state_code": source.get("state_code"),
        "record_id": record_id or "UNRESOLVED",
        "applied_on": applied.isoformat(),
        "date_field": date_field,
        "address": address or "UNRESOLVED",
        "planned_use": description or "UNCONFIRMED_STOREFRONT_CANDIDATE",
        "qualification": "CANDIDATE_STOREFRONT_UNCONFIRMED",
        "identity_status": "UNKNOWN",
    }


def main() -> None:
    sources = load_sources()
    with_endpoints = [s for s in sources if s.get("api_endpoint")]
    results = []
    candidates = []
    for index, source in enumerate(with_endpoints):
        endpoint = source["api_endpoint"]
        filename = f"task150-source-{source['source_id']}-{index:03d}.response"
        entry = {
            "source_id": source["source_id"],
            "jurisdiction": source["jurisdiction_name"],
            "category": source["category"],
            "publication_stage": source["publication_stage"],
            "endpoint": endpoint,
        }
        try:
            raw = fetch(query_url(endpoint, source.get("provider_platform", "")), filename)
            payload = json.loads(raw.decode("utf-8", errors="replace"))
            rows = rows_from(payload)
            entry.update({
                "outcome": "READABLE",
                "row_count": len(rows),
                "raw_sha256": "sha256:" + hashlib.sha256(raw).hexdigest(),
            })
            record_expr = record(
                source["source_id"],
                f"task150:{source['source_id']}:{index:03d}",
                endpoint,
                raw,
                payload_format="task150-bounded-api-response-v1",
            )
            for row in rows:
                found = candidate(row, source)
                if found:
                    found["record_expr"] = record_expr
                    candidates.append(found)
        except Exception as exc:
            entry.update({"outcome": type(exc).__name__, "row_count": 0})
        results.append(entry)

    # Reuse the canonical Muse contact-channel contract: every candidate gets
    # the registered paths recorded as NOT_RUN, never as a zero-result.
    channels = [
        ("state-business-registry", "IDENTITY"), ("texas-sales-tax", "IDENTITY"),
        ("texas-franchise-status", "IDENTITY"), ("travis-dba", "IDENTITY"),
        ("tdlr-tenant", "IDENTITY"), ("merchant-website", "CONTACT"),
        ("merchant-team-page", "CONTACT"), ("brand-store-locator", "CONTACT"),
        ("facebook", "CONTACT"), ("instagram", "CONTACT"),
        ("linkedin-company", "CONTACT"), ("linkedin-person", "CONTACT"),
        ("whatsapp", "CONTACT"), ("google-business", "CONTACT"),
        ("apple-business", "CONTACT"), ("bing-places", "CONTACT"),
        ("yelp", "CONTACT"), ("chamber-directory", "CONTACT"),
        ("mall-tenant-directory", "CONTACT"), ("franchisee-disclosure", "IDENTITY"),
        ("food-health-permit", "IDENTITY"), ("alcohol-license", "IDENTITY"),
        ("opening-interview", "CONTACT"), ("merchant-linktree", "CONTACT"),
    ]
    lead_keys: list[str] = []
    for index, item in enumerate(candidates, 1):
        if not item.get("state_code"):
            continue
        lead_key = f"TASK150:{item['source_id']}:{item['record_id']}"
        insert("leads", {
            "lead_key": lead_key,
            "business_name": None,
            "entity_name": None,
            "identity_status": "UNKNOWN",
            "address": item["address"],
            "planned_use": item["planned_use"],
            "applied_on": item["applied_on"],
            "sign_check_status": "NOT_CHECKED",
            "supplier_selection": "UNKNOWN",
            "qualification_version": "task150-registered-source-v1",
        }, {
            "region_id": build["region_id"]("US:" + item["state_code"]),
            "renovation_record_id": item["record_expr"],
        })
        lead_keys.append(lead_key)

    for lead_key in lead_keys:
        for channel, kind in channels:
            insert("contact_searches", {
                "search_key": f"task150:{lead_key}:{channel}",
                "outcome": "NOT_RUN",
                "notes": f"{kind} path registered from canonical Muse chain; merchant-specific evidence URL/query not yet reviewed",
            }, {
                "lead_id": "(select id from private.discovery_leads where lead_key=" + build["literal"](lead_key) + ")",
                "source_id": build["source_id"]("contact:" + channel),
            })

    SQL.append("commit;")
    sql_path = PRIVATE / "task150-scan.local.sql"
    sql_path.write_text("\n".join(SQL) + "\n")
    os.chmod(sql_path, 0o600)
    report = {
        "task_reference": 150,
        "evidence_label": "OBSERVED",
        "observed_at": NOW.isoformat(),
        "chain": "scripts/contacts/build-discovery-archive.py helpers",
        "scope": {
            "states": len({s.get("state_code") for s in sources if s.get("state_code")}),
            "registered_sources": len(sources),
            "endpoint_sources_attempted": len(with_endpoints),
            "window_start": WINDOW_START.isoformat(),
            "window_end": NOW.date().isoformat(),
        },
        "attempts": results,
        "candidate_count": len(candidates),
        "candidates": [
            {key: value for key, value in item.items() if key != "record_expr"}
            for item in candidates
        ],
        "contact_channel_count": len(channels),
        "sql_path": str(sql_path),
        "limitations": [
            "Candidates are flagged, not confirmed storefront opportunities.",
            "All registered contact paths are NOT_RUN; no contact is published without the Muse-style evidence chain.",
            "No cloud writes, Project creation, outreach or paid query was performed.",
        ],
    }
    out = WORK / "task150-run-20261206.json"
    out.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n")
    print(json.dumps({
        "states": report["scope"]["states"],
        "sources": report["scope"]["registered_sources"],
        "attempted": len(with_endpoints),
        "candidates": len(candidates),
        "sql": str(sql_path),
        "report": str(out),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
