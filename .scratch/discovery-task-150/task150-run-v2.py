# REVIEW WARNING 2026-12-06: this generic probe is NOT a qualified-lead importer.
# Its any-date and broad office/remodel keywords failed the storefront/application
# contract. Do not execute generated SQL or count 329 rows as opportunities.
# Use source-matrix.md and source-specific reviewed cohorts instead.
"""Task 150 runner v2: canonical Muse helpers, corrected bounded queries.

Fixes versus the first runner:
 - Python urllib TLS trust (13 sources failed with CERTIFICATE_VERIFY_FAILED).
 - Server-side date-descending ordering; the first runner fetched the first 100
   rows of each dataset, which for Nashville/Denver/Louisville were 2011-2025.
 - NON_STOREFRONT no longer rejects every address containing "street"/"road".
 - Per-source diagnostics record recent-row and storefront-recent-row counts.

Discovery/contact semantics stay the canonical Muse chain: recent commercial
storefront applications, sign check, entity-before-person, registered channels.
"""

from __future__ import annotations

import datetime as dt
import glob
import hashlib
import json
import os
import re
import runpy
import ssl
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path("/Users/chenzhijiang/Documents/ChatGPT/totti")
BUILD_PATH = ROOT / "scripts/contacts/build-discovery-archive.py"
STATES_GLOB = ROOT / ".scratch/us-source-registry-20261205/states*.json"
WORK = ROOT / ".scratch/discovery-task-150"
PRIVATE = ROOT / "private/discovery-contact-review-20261205/task150-scan-v2"
NOW = dt.datetime.now(dt.timezone.utc)
WINDOW_START = NOW.date() - dt.timedelta(days=29)
ACTOR = "system:task150:registered-source-scan-v2:20261206"

# The canonical fetch() uses urllib with the process default TLS context, which
# does not trust this machine's CA bundle. Supply certifi's bundle to the same
# urlopen call instead of replacing the fetch implementation.
try:
    import certifi
    _TLS_CONTEXT = ssl.create_default_context(cafile=certifi.where())
except Exception:
    _TLS_CONTEXT = ssl.create_default_context()
_ORIGINAL_URLopen = urllib.request.urlopen


def _trusted_urlopen(request, *args, **kwargs):
    kwargs.setdefault("context", _TLS_CONTEXT)
    return _ORIGINAL_URLopen(request, *args, **kwargs)


urllib.request.urlopen = _trusted_urlopen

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
    r"restaurant|cafe|coffee|retail|store|shop|commercial|tenant improvement"
    r"|\bTI\b|remodel|build[- ]?out|change of use|bar\b|salon|spa\b|gym\b|clinic"
    r"|daycare|brewery|tasting room|gallery|market|deli|bakery|food hall|studio",
    re.I,
)
# Never match address fields: "E 7th Street" is not a residential exclusion.
NON_STOREFRONT = re.compile(
    r"single[- ]family|residential|roof|solar|fence|pool\b|driveway|utility"
    r"|water main|bridge|grading only|demolition only|accessory structure",
    re.I,
)
DATE_FIELD = re.compile(r"date|applied|filed|submitted|entered|application", re.I)
SCOPE_FIELD = re.compile(
    r"description|purpose|scope|work_class|subtype|permit_type|project_name|plan|use",
    re.I,
)
ADDRESS_FIELD = re.compile(r"address|location|site|street|project_name", re.I)
RECORD_ID_KEYS = (
    "folderrsn", "record_id", "source_record_id", "permit_number", "permit__",
    "permit", "case_number", "job_number", "objectid", "Permit__", "id",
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
    return []


def with_params(endpoint: str, params: dict[str, str]) -> str:
    sep = "&" if "?" in endpoint else "?"
    return endpoint + sep + urllib.parse.urlencode(params)


def is_arcgis(endpoint: str, platform: str) -> bool:
    return "/rest/services/" in endpoint.lower() or "arcgis" in platform.lower()


def probe_params(endpoint: str, platform: str) -> dict[str, str]:
    if is_arcgis(endpoint, platform):
        return {"where": "1=1", "outFields": "*", "f": "json", "resultRecordCount": "2"}
    return {"$limit": "2"}


def bounded_params(endpoint: str, platform: str, date_key: str | None) -> dict[str, str]:
    if is_arcgis(endpoint, platform):
        params = {"where": "1=1", "outFields": "*", "f": "json", "resultRecordCount": "1000"}
        if date_key:
            params["orderByFields"] = f"{date_key} DESC"
        return params
    params = {"$limit": "1000"}
    if date_key:
        params["$order"] = f"{date_key} DESC"
    return params


def date_keys(rows: list[dict]) -> list[str]:
    keys: list[str] = []
    for row in rows:
        for key, value in row.items():
            if DATE_FIELD.search(str(key)) and parse_date(value) is not None and key not in keys:
                keys.append(key)
    return keys


def candidate(row: dict, source: dict) -> tuple[dict | None, str]:
    scope = " ".join(
        str(v) for k, v in row.items() if SCOPE_FIELD.search(str(k)) and v is not None
    )
    if not STOREFRONT.search(scope):
        return None, "NO_STOREFRONT_SCOPE"
    if NON_STOREFRONT.search(scope):
        return None, "NON_STOREFRONT_SCOPE"
    applied = None
    date_field = None
    for key, value in row.items():
        if DATE_FIELD.search(str(key)):
            parsed = parse_date(value)
            if parsed and WINDOW_START <= parsed <= NOW.date():
                applied, date_field = parsed, str(key)
                break
    if applied is None:
        return None, "NO_DATE_IN_WINDOW"
    address = ""
    for key, value in row.items():
        if ADDRESS_FIELD.search(str(key)) and value:
            address = str(value)[:300]
            break
    record_id = ""
    for key in RECORD_ID_KEYS:
        if row.get(key) not in (None, ""):
            record_id = str(row[key])[:120]
            break
    return {
        "source_id": source["source_id"],
        "state_code": source.get("state_code"),
        "record_id": record_id or "UNRESOLVED",
        "applied_on": applied.isoformat(),
        "date_field": date_field,
        "address": address or "UNRESOLVED",
        "planned_use": scope[:400] or "UNCONFIRMED_STOREFRONT_CANDIDATE",
        "qualification": "CANDIDATE_STOREFRONT_UNCONFIRMED",
        "identity_status": "UNKNOWN",
    }, "CANDIDATE"


def main() -> None:
    sources = load_sources()
    with_endpoints = [s for s in sources if s.get("api_endpoint")]
    results: list[dict] = []
    candidates: list[dict] = []
    for index, source in enumerate(with_endpoints):
        endpoint = source["api_endpoint"]
        platform = source.get("provider_platform", "")
        entry: dict = {
            "source_id": source["source_id"],
            "jurisdiction": source["jurisdiction_name"],
            "category": source["category"],
            "publication_stage": source["publication_stage"],
            "endpoint": endpoint,
        }
        try:
            probe_raw = fetch(
                with_params(endpoint, probe_params(endpoint, platform)),
                f"task150v2-probe-{source['source_id']}-{index:03d}.response",
            )
            probe_rows = rows_from(json.loads(probe_raw.decode("utf-8", errors="replace")))
            key_options = date_keys(probe_rows)
            key = key_options[0] if key_options else None
            query_url = with_params(endpoint, bounded_params(endpoint, platform, key))
            raw = fetch(query_url, f"task150v2-{source['source_id']}-{index:03d}.response")
            payload = json.loads(raw.decode("utf-8", errors="replace"))
            rows = rows_from(payload)
            recent = 0
            for row in rows:
                for k, v in row.items():
                    if DATE_FIELD.search(str(k)):
                        parsed = parse_date(v)
                        if parsed and WINDOW_START <= parsed <= NOW.date():
                            recent += 1
                            break
            entry.update({
                "outcome": "READABLE",
                "date_field": key,
                "row_count": len(rows),
                "recent_row_count": recent,
                "raw_sha256": "sha256:" + hashlib.sha256(raw).hexdigest(),
            })
            record_expr = record(
                source["source_id"],
                f"task150v2:{source['source_id']}:{index:03d}",
                query_url,
                raw,
                payload_format="task150-bounded-api-response-v1",
            )
            reasons: dict[str, int] = {}
            for row in rows:
                found, reason = candidate(row, source)
                reasons[reason] = reasons.get(reason, 0) + 1
                if found:
                    found["record_expr"] = record_expr
                    candidates.append(found)
            entry["candidate_count"] = reasons.get("CANDIDATE", 0)
            entry["rejection_reasons"] = reasons
        except Exception as exc:
            entry.update({"outcome": type(exc).__name__, "error": str(exc)[:300]})
        results.append(entry)

    # Reuse the canonical Muse channel catalogue from build-discovery-archive.py.
    channels = build["CHANNELS"]
    lead_keys: list[str] = []
    for item in candidates:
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
            "qualification_version": "task150-registered-source-v2",
        }, {
            "region_id": build["region_id"]("US:" + item["state_code"]),
            "renovation_record_id": item["record_expr"],
        })
        lead_keys.append(lead_key)
    for channel, kind, _channel_url, _channel_note in channels:
        for lead_key in lead_keys:
            insert("contact_searches", {
                "search_key": f"task150:{lead_key}:catalog:{channel}",
                "outcome": "NOT_RUN",
                "notes": f"{kind} path registered from canonical Muse channel catalogue; merchant-specific evidence not yet reviewed",
            }, {
                "lead_id": "(select id from private.discovery_leads where lead_key=" + build["literal"](lead_key) + ")",
                "source_id": build["source_id"]("contact:" + channel),
            })

    SQL.append("commit;")
    sql_path = PRIVATE / "task150-scan-v2.local.sql"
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
            "Only sources with a registered record-level endpoint were queried; 97 catalog/search-portal sources have no bounded batch API.",
            "Candidates are flagged, not confirmed storefront opportunities.",
            "All registered contact paths are NOT_RUN; no contact is published without the Muse-style evidence chain.",
            "No cloud writes, Project creation, outreach or paid query was performed.",
        ],
    }
    out = WORK / "task150-run-v2-20261206.json"
    out.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n")
    print(json.dumps({
        "states": report["scope"]["states"],
        "sources": report["scope"]["registered_sources"],
        "attempted": len(with_endpoints),
        "candidates": len(candidates),
        "report": str(out),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
