"""Recheck a bounded list of actual store-use PR applications against public signs."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
import json
import probe

ROOT = Path(__file__).resolve().parent
# Independent manual scope review of public applications; no personal fields.
REVIEWED = {
    "2026-156125 PR": "Office converted to restaurant",
    "2026-154777 PR": "Financial services converted to retail vape shop",
    "2026-154352 PR": "Mercantile retail build-out",
    "2026-153856 PR": "Vacant whitebox converted to coffee shop",
    "2026-156191 PR": "Existing restaurant interior renovation",
    "2026-153966 PR": "Barber shop converted to restaurant",
    "2026-147857 PR": "Former planned office space converted to coffee shop",
    "2026-150664 PR": "Vacant retail converted to children's arcade",
    "2026-146753 PR": "Retail renovation with merchandise racks, fitting rooms and checkout",
    "2026-153486 PR": "Retail sales-floor alteration for bedding and adult retail",
    "2026-153271 PR": "First restaurant finish-out of shell space",
    "2026-152196 PR": "Existing retail suite interior remodel",
    "2026-152185 PR": "Existing retail store interior walls and demolition",
    "2026-150596 PR": "Retail space converted to children's indoor playground with modular setup",
    "2026-146928 PR": "Retail converted to restaurant with interior remodel",
}


def main():
    source = json.loads((ROOT / "plan-review-source.json").read_text())
    rows = [row for row in source["rows"] if row["permit_number"] in REVIEWED]
    assert len(rows) == len(REVIEWED)
    assert all(probe.SINCE <= row["applied_date"] <= probe.UNTIL for row in rows)
    assert all(row["status_current"] not in {"VOID", "Withdrawn", "Expired", "Cancelled"} for row in rows)

    def check(row):
        query_row = {"project_id": row["folderrsn"], "original_address1": row["project_name"], "applieddate": row["applied_date"]}
        signs = probe.check_signs(query_row, include_history=True)
        return {
            "permit_number": row["permit_number"],
            "project_id": row["folderrsn"],
            "address": row["project_name"],
            "applied_date": row["applied_date"],
            "status": row["status_current"],
            "issued_date": row.get("issued_date"),
            "scope": row["folder_description"],
            "store_use_review": REVIEWED[row["permit_number"]],
            "business_name": None,
            "source_hash": probe.digest(row),
            "source_url": "https://data.austintexas.gov/resource/n8ck-xkda.json?" + urlencode({"folderrsn": row["folderrsn"], "$select": "permit_number,folderrsn,project_name,folder_description,applied_date,issued_date,status_current"}),
            "official_portal_url": row.get("web_link", {}).get("url"),
            "sign_check": signs,
        }

    with ThreadPoolExecutor(max_workers=3) as pool:
        checked = list(pool.map(check, rows))
    result = {
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "window": {"since": probe.SINCE, "until": probe.UNTIL},
        "raw_pr_rows": source["count"],
        "pr_query_url": source["query_url"],
        "reviewed_store_uses": len(checked),
        "sign_query_policy": "All returned sign history at the street address, including application history predating renovation; same-unit history or unknown-unit history excludes a clean negative candidate.",
        "candidates": [row for row in checked if row["sign_check"]["status"] == "NO_MATCH_IN_QUERIED_PUBLIC_DATA"],
        "excluded_or_uncertain": [row for row in checked if row["sign_check"]["status"] != "NO_MATCH_IN_QUERIED_PUBLIC_DATA"],
        "events": probe.EVENTS,
        "scope": "First bounded verified cohort; not all store-use PR applications in the city",
        "supplier_selection": "UNCONFIRMED",
        "negative_match_claim": "No matching sign record in the queried public datasets; not a guarantee of no submitted application",
    }
    (ROOT / "pr-sign-results.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({"reviewed": len(checked), "candidate_count": len(result["candidates"]), "rows": [{"permit_number": row["permit_number"], "sign_status": row["sign_check"]["status"], "sb_rows": row["sign_check"]["sb_rows"], "ep_rows": row["sign_check"]["sign_construction_rows"]} for row in checked]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
