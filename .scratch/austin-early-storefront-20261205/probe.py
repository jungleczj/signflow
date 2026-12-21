"""Bounded, read-only Austin storefront application and sign-record check.

Only public commercial project facts are persisted. No contact columns are read.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from collections import Counter
import hashlib
import json
import re

ROOT = Path(__file__).resolve().parent
SINCE = "2026-11-05T00:00:00"
UNTIL = "2026-12-05T23:59:59"
EVENTS = []
BP_FIELDS = "project_id,masterpermitnum,permit_number,permittype,permit_class,work_class,description,applieddate,issue_date,status_current,completed_date,original_address1,original_city,original_zip"
SB_FIELDS = "permit_id,permit_parent_id,permit_number,permit_location_name,permit_description,permit_in_date,permit_status,city,zip_code"
SHOP = re.compile(r"\b(?:restaurant|retail|coffee|caf[eé]|salon|barber|bakery|boutique|nail|storefront|grocery|convenience store|boba|pizzeria|ice cream shop)\b", re.I)
NOT_SHOP = re.compile(r"\b(?:apartments?|multi.?family|warehouse|factory|manufacturing|office(?:s|\s+(?:building|suite|tower|space))?|schools?|church|fraternity|cell tower|antenna|retaining wall|hospital|clinic|x-ray|exam rm|procedure rm)\b", re.I)
REPAIR = re.compile(r"\b(?:re-?roof|roof replacement|foundation repair|steel piles|pilings|solar|equipment exchange|tpo roof)\b", re.I)
TEMP = re.compile(r"\b(?:pop-up|temporary|demolition|not for occupancy|shell retail|restaurant shell)\b", re.I)


def digest(data):
    return "sha256:" + hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()


def fetch(dataset, query=None, metadata=False):
    path = f"api/views/{dataset}.json" if metadata else f"resource/{dataset}.json"
    url = "https://data.austintexas.gov/" + path
    if query:
        url += "?" + urlencode(query)
    event = {"dataset": dataset, "url": url, "checked_at": datetime.now(timezone.utc).isoformat()}
    try:
        with urlopen(Request(url, headers={"User-Agent": "SignFlowReadOnlyValidation/1.0", "Accept": "application/json"}), timeout=35) as response:
            raw = response.read(2_000_001)
            if len(raw) > 2_000_000:
                raise ValueError("SOURCE_SIZE_LIMIT")
            data = json.loads(raw)
            event.update(status=response.status, response_hash=digest(data), rows=len(data) if isinstance(data, list) else None)
            EVENTS.append(event)
            return data, url
    except Exception as error:
        event.update(error=type(error).__name__, status=getattr(error, "code", None))
        EVENTS.append(event)
        raise RuntimeError("PUBLIC_SOURCE_READ_FAILED") from None


def exclude(row):
    description = row.get("description", "")
    if row.get("completed_date") or row.get("status_current", "").lower() in {"final", "closed", "expired", "withdrawn", "void", "cancelled", "canceled"}:
        return "TERMINAL_OR_COMPLETED"
    if TEMP.search(description) or row.get("work_class", "").lower() in {"demolition", "shell"}:
        return "TEMPORARY_DEMOLITION_OR_SHELL"
    if REPAIR.search(description):
        return "REPAIR_WITHOUT_NEW_STOREFRONT"
    if NOT_SHOP.search(description):
        return "NON_SHOP_OR_NON_STOREFRONT"
    if not SHOP.search(description):
        return "STOREFRONT_USE_UNPROVEN"
    if row.get("work_class") != "Remodel":
        return "NOT_RENOVATION"
    return None


def norm(value):
    value = re.sub(r"[^A-Z0-9#]+", " ", str(value).upper()).strip()
    for a, b in {"STREET": "ST", "ROAD": "RD", "BOULEVARD": "BLVD", "DRIVE": "DR", "LANE": "LN", "SUITE": "UNIT", "STE": "UNIT", "BUILDING": "BLDG"}.items():
        value = re.sub(r"\b" + a + r"\b", b, value)
    return re.sub(r"\s+", " ", value)


def unit(value):
    found = re.search(r"(?:\bUNIT\s*|#\s*)([A-Z0-9]+(?:[ -][A-Z0-9]+)?)$", norm(value))
    return re.sub(r"[^A-Z0-9]", "", found.group(1)) if found else None


def street_identity(value):
    # Broad house-number retrieval followed by local street checks tolerates
    # William/WM, ordinal, direction and street-type spelling differences.
    base = re.split(r"\b(?:UNIT|SUITE|STE|BLDG|BUILDING)\b|#|,", str(value).upper())[0]
    base = norm(base)
    base = re.sub(r"\bWM\b", "WILLIAM", base)
    base = re.sub(r"\b(\d+)(?:ST|ND|RD|TH)\b", r"\1", base)
    base = re.sub(r"\b(?:NORTH|SOUTH|EAST|WEST|N|S|E|W|ST|RD|BLVD|DR|LN|WAY|AVE|AVENUE|PKWY|PARKWAY)\b", " ", base)
    return re.sub(r"\s+", " ", base).strip()


def safe_project(row):
    # Selected columns contain no applicant/owner/contractor/contact fields.
    return {**row, "source_hash": digest(row), "source_url": "https://data.austintexas.gov/resource/3syk-w9eu.json?" + urlencode({"project_id": row["project_id"], "$select": BP_FIELDS})}


def check_signs(row, include_history=False):
    address = row["original_address1"]
    house = re.match(r"\d+", norm(address))
    if not house:
        raise ValueError("COMMERCIAL_STREET_NUMBER_REQUIRED")
    pattern = "%" + house.group() + "%"
    sb_query = {"$select": SB_FIELDS, "$where": f"upper(permit_location_name) like '{pattern}'", "$limit": "500", "$order": "permit_in_date DESC,permit_id DESC"}
    ep_query = {"$select": BP_FIELDS, "$where": f"permit_class='Sign Permit' AND upper(original_address1) like '{pattern}'", "$limit": "500", "$order": "applieddate DESC,project_id DESC"}
    data, sb_url = fetch("8wgz-z8nv", sb_query)
    ep, ep_url = fetch("3syk-w9eu", ep_query)
    same_unit = []
    unclear = []
    previous = 0
    for sign in data + ep:
        sign_date = sign.get("permit_in_date") or sign.get("applieddate") or sign.get("issue_date") or ""
        if sign_date < row["applieddate"]:
            previous += 1
            if not include_history:
                continue
        sign_address = sign.get("permit_location_name") or sign.get("original_address1") or ""
        left_number = re.match(r"\d+", norm(address))
        right_number = re.match(r"\d+", norm(sign_address))
        if left_number and right_number and left_number.group() != right_number.group():
            continue
        if street_identity(address) != street_identity(sign_address):
            continue
        summary = {"permit_number": sign.get("permit_number"), "date": sign_date, "address": sign_address, "status": sign.get("permit_status") or sign.get("status_current")}
        if unit(address) == unit(sign_address):
            same_unit.append(summary)
        elif not unit(sign_address) or not unit(address):
            unclear.append(summary)
    status = "MATCHED_SIGN_RECORD" if same_unit else "ADDRESS_UNIT_UNCERTAIN" if unclear else "NO_MATCH_IN_QUERIED_PUBLIC_DATA"
    if len(data) >= 500 or len(ep) >= 500:
        status = "QUERY_TRUNCATED"
    return {"project_id": row["project_id"], "status": status, "sb_rows": len(data), "sign_construction_rows": len(ep), "prior_records": previous, "same_unit_records": same_unit, "uncertain_unit_records": unclear, "sb_query_url": sb_url, "sign_construction_query_url": ep_url}


def main():
    begun = datetime.now(timezone.utc).isoformat()
    metas = {}
    for dataset in ["3syk-w9eu", "8wgz-z8nv"]:
        value, url = fetch(dataset, metadata=True)
        metas[dataset] = {"name": value["name"], "metadata_url": url, "rows_updated_at": datetime.fromtimestamp(value["rowsUpdatedAt"], timezone.utc).isoformat(), "license": value.get("licenseId"), "description_hash": digest(value.get("description", ""))}
    query = {"$select": BP_FIELDS, "$where": f"permit_class_mapped='Commercial' AND permittype='BP' AND original_city='AUSTIN' AND applieddate >= '{SINCE}' AND applieddate <= '{UNTIL}'", "$order": "applieddate DESC,project_id DESC", "$limit": "500"}
    rows, source_url = fetch("3syk-w9eu", query)
    if len(rows) >= 500:
        raise RuntimeError("APPLICATION_QUERY_TRUNCATED")
    reasons = Counter()
    candidates = []
    for row in rows:
        reason = exclude(row)
        if reason:
            reasons[reason] += 1
        else:
            candidates.append(row)
    with ThreadPoolExecutor(max_workers=3) as pool:
        checks = list(pool.map(check_signs, candidates))
    accepted_ids = {item["project_id"] for item in checks if item["status"] == "NO_MATCH_IN_QUERIED_PUBLIC_DATA"}
    # A transparent comparison set: recently issued stores with older application
    # dates are never inserted into the requested recent-application list.
    old_ids = ["13811115", "13811335", "13806635", "13804800", "13797706"]
    old, _ = fetch("3syk-w9eu", {"$select": BP_FIELDS, "$where": "project_id in (" + ",".join("'" + value + "'" for value in old_ids) + ")", "$limit": "10"})
    with ThreadPoolExecutor(max_workers=3) as pool:
        old_checks = list(pool.map(check_signs, old))
    result = {"started_at": begun, "finished_at": datetime.now(timezone.utc).isoformat(), "window": {"since": SINCE, "until": UNTIL, "source_timezone": "not declared in floating timestamp"}, "metadata": metas, "application_query_url": source_url, "issued_dataset_rows_with_recent_application": len(rows), "excluded_reasons": dict(reasons), "storefront_candidates": [safe_project(item) for item in candidates], "sign_checks": checks, "qualified_public_data_candidates": [safe_project(item) for item in candidates if item["project_id"] in accepted_ids], "older_application_comparison_only": [safe_project(item) for item in old], "older_application_sign_checks": old_checks, "events": EVENTS, "coverage": "Issued BP dataset only; full pending PR applications not yet available", "limitations": ["No match does not establish absolute absence of submitted signs or supplier selection.", "Sign source updates weekly; not a real-time complete register.", "Unissued plan-review applications are not represented in the issued construction source."], "cloud_writes": 0, "outreach": 0, "paid_requests": 0}
    (ROOT / "results.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({"rows_with_recent_application": len(rows), "excluded": dict(reasons), "storefront_candidates": len(candidates), "qualified_public_data_candidates": len(accepted_ids), "comparison_checks": [{"project_id": x["project_id"], "status": x["status"], "sb_rows": x["sb_rows"], "sign_construction_rows": x["sign_construction_rows"]} for x in old_checks], "artifact": str(ROOT / "results.json")}, ensure_ascii=False))


if __name__ == "__main__":
    main()
