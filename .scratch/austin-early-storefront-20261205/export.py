"""Export observed candidates after an explicit address ambiguity review."""
import csv
import json
from datetime import datetime, timezone
from pathlib import Path
from collections import Counter

ROOT = Path(__file__).resolve().parent
raw = json.loads((ROOT / "pr-sign-results.json").read_text())
# OBSERVED: a recent SB exists at a nearby half-number address. Property and
# building equivalence have not been resolved, so do not publish a clean absence.
holds = {
    "2026-153271 PR": {
        "reason": "NEARBY_FRACTIONAL_ADDRESS_UNRESOLVED",
        "nearby_sign_permit": "2026-130556 SB",
        "nearby_sign_record_id": "13783581",
        "source_url": "https://data.austintexas.gov/resource/8wgz-z8nv.json?permit_id=13783581&%24select=permit_id,permit_number,permit_location_name,permit_in_date,permit_status",
        "explanation": "A recent sign at 78-1/2 Rainey must be checked against the PR property's building identity; do not equate a different normalized address with a confirmed separate store.",
    }
}
clean = [row for row in raw["candidates"] if row["permit_number"] not in holds]
assert len(clean) == 2
assert {row["permit_number"] for row in clean} == {"2026-156125 PR", "2026-147857 PR"}
assert all(raw["window"]["since"] <= row["applied_date"] <= raw["window"]["until"] for row in clean)
assert all(row["sign_check"]["status"] == "NO_MATCH_IN_QUERIED_PUBLIC_DATA" for row in clean)
assert all(event.get("status") == 200 for event in raw["events"])
summary = {
    "exported_at": datetime.now(timezone.utc).isoformat(),
    "checked_at": raw["checked_at"],
    "window": raw["window"],
    "raw_pr_rows": raw["raw_pr_rows"],
    "reviewed_store_uses": raw["reviewed_store_uses"],
    "machine_negative_candidates": len(raw["candidates"]),
    "manual_address_holds": holds,
    "candidates": clean,
    "scope": raw["scope"],
    "supplier_selection": "UNCONFIRMED",
    "claim": "No matching sign record in the queried public datasets, subject to publication lag and missing addresses; not confirmed absence of application.",
}
(ROOT / "verified-candidates.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n")
fields = ["permit_number", "address", "business_type", "business_name", "applied_date", "review_status", "sign_check", "supplier_selection", "checked_at_utc", "renovation_source", "sign_application_query", "sign_construction_query"]
with (ROOT / "verified-candidates.csv").open("w", encoding="utf-8-sig", newline="") as output:
    writer = csv.DictWriter(output, fieldnames=fields)
    writer.writeheader()
    for row in clean:
        writer.writerow({
            "permit_number": row["permit_number"], "address": row["address"],
            "business_type": row["store_use_review"], "business_name": "Not published in selected permit fields",
            "applied_date": row["applied_date"][:10], "review_status": row["status"],
            "sign_check": "No matching record found in queried public sources",
            "supplier_selection": "UNCONFIRMED", "checked_at_utc": raw["checked_at"],
            "renovation_source": row["source_url"],
            "sign_application_query": row["sign_check"]["sb_query_url"],
            "sign_construction_query": row["sign_check"]["sign_construction_query_url"],
        })
with (ROOT / "verified-candidates.csv").open(encoding="utf-8-sig", newline="") as input_file:
    readback = list(csv.DictReader(input_file))
assert len(readback) == len(clean)
assert all(not value.startswith(("=", "+", "-", "@")) for row in readback for value in row.values())
counts = Counter(row["sign_check"]["status"] for row in raw["excluded_or_uncertain"])
print(json.dumps({"pr_rows": raw["raw_pr_rows"], "storefronts_checked": raw["reviewed_store_uses"], "machine_negative": len(raw["candidates"]), "address_held": len(holds), "exported": len(clean), "other_statuses": dict(counts), "csv_readback_rows": len(readback)}, ensure_ascii=False))
