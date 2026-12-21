"""Read-only contact-source evaluation. Raw contacts and pages stay in memory."""
from __future__ import annotations

import hashlib
import importlib.util
import ipaddress
import json
import math
import re
import socket
import subprocess
import threading
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode, urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener, urlopen
from urllib.robotparser import RobotFileParser

ROOT = Path(__file__).resolve().parent
UA = "SignFlowContactSourceEvaluation/1.0"
BOUNDS = (-97.95, 30.10, -97.60, 30.50)
WINDOW_START = "2026-11-04T00:00:00"
WINDOW_END = "2026-12-04T23:59:59"
MAX_BYTES = 1_048_576
EVENTS = []


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True).encode()).hexdigest()


def module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    loaded = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(loaded)
    return loaded


def get_json(url, body=None):
    headers = {"User-Agent": UA, "Accept": "application/json"}
    if body is not None:
        headers.update({"Content-Type": "application/json", "Origin": "http://localhost:3000"})
    try:
        with urlopen(Request(url, data=json.dumps(body).encode() if body is not None else None, headers=headers), timeout=60) as response:
            data = response.read(8_388_609)
            if len(data) > 8_388_608:
                raise ValueError("SOURCE_SIZE_LIMIT")
            EVENTS.append({"host": urlsplit(url).hostname, "status": response.status, "bytes": len(data)})
            return json.loads(data)
    except Exception as error:
        EVENTS.append({"host": urlsplit(url).hostname, "status": getattr(error, "code", None), "error": type(error).__name__})
        return None


def norm(value):
    return re.sub(r"[^a-z0-9]+", " ", str(value).lower()).strip()


def street(value):
    value = norm(value)
    for old, new in {"street": "st", "road": "rd", "avenue": "ave", "boulevard": "blvd", "drive": "dr", "north": "n", "south": "s", "east": "e", "west": "w"}.items():
        value = re.sub(r"\b" + old + r"\b", new, value)
    return re.split(r"\b(?:suite|ste|unit)\b|#", value)[0].strip()


def address_unit(value):
    found = re.search(r"(?:\b(?:suite|ste|unit)\s*|#\s*)([a-z0-9-]+)", str(value), re.I)
    return norm(found.group(1)) if found else ""


def merge_place_matches(matches):
    entities = {}
    for place in matches:
        key = (norm(place["name"]), street(place["address"]), address_unit(place["address"]))
        if key not in entities:
            entities[key] = {**place, "source_record_hashes": [], "websites": [], "phones": [], "emails": [], "socials": []}
        target = entities[key]
        target["source_record_hashes"].append(digest(place["raw"]))
        for field in ["websites", "phones", "emails", "socials"]:
            for value in place[field]:
                if value not in target[field]:
                    target[field].append(value)
    return list(entities.values())


def rehydrate(items):
    definitions = [
        ("austin.sign_banner_permits", "https://data.austintexas.gov", "8wgz-z8nv", "permit_in_date", "permit_id,permit_location_name,permit_description,city,state,zip_code,latitude,longitude", "permit_id"),
        ("austin.construction_permits.commercial", "https://data.austintexas.gov", "3syk-w9eu", "issue_date", "project_id,permit_location,description,original_address1,original_city,original_state,original_zip,latitude,longitude", "project_id"),
        ("austin.certificates_of_occupancy", "https://data.austintexas.gov", "f9mz-m6dy", "issue_date", "project_id,permit_location,description,original_address1,original_city,original_state,original_zip", "project_id"),
        ("texas.sales_tax_locations.austin", "https://data.texas.gov", "3kx8-uryv", "first_sale_date", "tp_number,loc_number,loc_name,address_number,address_text,loc_city,loc_state,loc_zip", "tax_location"),
    ]
    records = {}
    for source, origin, dataset, date_field, fields, id_field in definitions:
        if not any(any(e.get("sourceKey") == source for e in item.get("evidence", [])) for item in items):
            continue
        ids = sorted({str(e["recordId"]) for item in items for e in item.get("evidence", []) if e.get("sourceKey") == source and re.fullmatch(r"[A-Za-z0-9:_-]+", str(e.get("recordId", "")))})
        if id_field == "tax_location":
            terms = []
            for rid in ids:
                parts = rid.split(":")
                if len(parts) == 2:
                    terms.append(f"(tp_number='{parts[0]}' AND loc_number='{parts[1]}')")
            where = "(" + " OR ".join(terms) + ") AND loc_city='AUSTIN'"
        else:
            where = id_field + " in (" + ",".join("'" + rid + "'" for rid in ids) + ")"
        query = {"$select": fields, "$where": where, "$limit": str(len(ids))}
        rows = get_json(f"{origin}/resource/{dataset}.json?" + urlencode(query))
        for row in rows or []:
            key = f"{row.get('tp_number')}:{row.get('loc_number')}" if id_field == "tax_location" else str(row.get(id_field))
            records[(source, key)] = row
    for item in items:
        item["source_rows"] = [records[(e["sourceKey"], str(e["recordId"]))] for e in item.get("evidence", []) if (e.get("sourceKey"), str(e.get("recordId"))) in records]
        hints = [str(item.get("businessName", ""))]
        for row in item["source_rows"]:
            hints.extend(str(row.get(k, "")) for k in ["permit_description", "description", "loc_name", "permit_location"])
        item["prepared_hints"] = [" " + norm(h) + " " for h in hints if not re.search(r"\b(former|formerly|previous|adjacent|neighboring)\b", h, re.I)]


def place_view(place):
    # Accept Overture and GeoJSON records without exposing raw values to logs.
    prop = place.get("properties", place)
    names = prop.get("names") or {}
    name = names.get("primary", "") if isinstance(names, dict) else ""
    name = name or prop.get("name", "") or prop.get("brand", "")
    addresses = prop.get("addresses") or []
    address = addresses[0] if addresses and isinstance(addresses[0], dict) else {}
    addr = address.get("freeform", "") or prop.get("addr:street_address") or " ".join(str(prop.get(k, "")) for k in ["addr:housenumber", "addr:street"])
    websites = prop.get("websites") or [prop.get("website") or prop.get("@source_uri")]
    if isinstance(websites, str):
        websites = [websites]
    coordinates = (place.get("geometry") or {}).get("coordinates") or []
    return {"name": str(name), "normalized_name": norm(name), "address": str(addr), "city": address.get("locality") or prop.get("addr:city", "Austin"), "postal_code": address.get("postcode") or prop.get("addr:postcode", ""), "websites": [x for x in websites if isinstance(x, str) and x.startswith("https://")], "phones": prop.get("phones") or ([prop["phone"]] if prop.get("phone") else []), "emails": prop.get("emails") or ([prop["email"]] if prop.get("email") else []), "socials": prop.get("socials") or [], "coordinates": coordinates, "raw": place}


def matched(item, place):
    name = place.get("normalized_name") or norm(place["name"])
    if len(name) < 4:
        return False
    rows = item.get("source_rows", [])
    hints = [str(item.get("businessName", ""))]
    for row in rows:
        hints.extend(str(row.get(k, "")) for k in ["permit_description", "description", "loc_name", "permit_location"])
    prepared = item.get("prepared_hints")
    name_match = any((" " + name + " ") in hint for hint in prepared) if prepared is not None else any((" " + name + " ") in (" " + norm(hint) + " ") and not re.search(r"\b(former|formerly|previous|adjacent|neighboring)\b", hint, re.I) for hint in hints)
    if not name_match:
        return False
    addresses = [str(item.get("address", ""))]
    for row in rows:
        addresses.extend([str(row.get("permit_location_name", "")), str(row.get("original_address1", "")), " ".join(str(row.get(k, "")) for k in ["address_number", "address_text"])])
    target = street(place["address"])
    for addr in addresses:
        normalized = street(addr)
        unit, target_unit = address_unit(addr), address_unit(place["address"])
        if unit and target_unit and unit != target_unit:
            continue
        if len(target) > 6 and re.match(r"\d+ ", target) and len(normalized) > 6 and (normalized == target or normalized.startswith(target + " ") or target.startswith(normalized + " ")):
            return True
    return False








def baseline(items):
    counts, requests, websites = Counter(), [], []
    contacts = Counter()
    for offset in range(0, min(20, len(items)), 10):
        batch = [{k: item[k] for k in ["id", "organizationId", "businessName", "address", "evidence"]} for item in items[offset:offset + 10]]
        for item in batch:
            item["evidence"] = [{k: e[k] for k in ["sourceKey", "recordId"]} for e in item["evidence"]]
        data = get_json("http://localhost:3000/api/merchant-contacts", {"opportunities": batch})
        if not isinstance(data, dict) or "results" not in data:
            requests.append({"state": "BASELINE_UNAVAILABLE"})
            continue
        for row in data["results"]:
            counts[row.get("state", "UNKNOWN")] += 1
            if row.get("website"):
                websites.append((row["opportunityId"], row["website"]))
            for contact in row.get("contacts", []):
                contacts["phone"] += bool(contact.get("phone"))
                contacts["email"] += bool(contact.get("email"))
                contacts["person"] += contact.get("contactKind") == "PERSON"
        requests.append({"state": "RETURNED", "records": len(data["results"])})
    return {"sample_size": min(20, len(items)), "states": dict(counts), "contacts": dict(contacts), "requests": requests}, websites


def main():
    start = datetime.now(timezone.utc).isoformat()
    catalog = get_json("http://127.0.0.1:3000/api/public-opportunities?scope=catalog")
    if not isinstance(catalog, dict) or not isinstance(catalog.get("items"), list) or not catalog["items"]:
        raise SystemExit("CATALOG_UNAVAILABLE")
    prior_path = ROOT / "results.json"
    prior = json.loads(prior_path.read_text()) if prior_path.exists() else {}
    prior_keys = {r["sample_key"] for r in prior.get("rows", [])}
    if prior_keys:
        items = [x for x in catalog["items"] if digest(x["id"]) in prior_keys]
        if len(items) != len(prior_keys):
            raise SystemExit("FIXED_SAMPLE_RESTORE_INCOMPLETE")
    else:
        items = sorted([x for x in catalog["items"] if WINDOW_START[:10] <= str(x.get("signalDate", ""))[:10] <= WINDOW_END[:10]], key=lambda x: (x.get("signalDate", ""), x["id"]), reverse=True)[:100]
    rehydrate(items)
    print(json.dumps({"event": "sample_fixed", "catalog_count": len(catalog["items"]), "sample_count": len(items), "rehydrated": sum(bool(x.get("source_rows")) for x in items), "source_counts": dict(Counter(e.get("sourceKey") for x in items for e in x.get("evidence", [])))}), flush=True)
    baseline_summary, baseline_sites = baseline(items)
    print(json.dumps({"event": "baseline_finished", "summary": baseline_summary}), flush=True)
    sources = module("open_contact_sources", ROOT / "open-source-probe.py")
    social = module("contact_social_probe", ROOT / "social-source-probe.py")
    places, atp_summary = sources.load_places(BOUNDS)
    overture_places, overture_summary = sources.load_overture_places(BOUNDS)
    source_summary = [atp_summary, overture_summary]
    overture_views = [place_view(place) for place in overture_places]
    matching_ids = sorted({str(place["raw"].get("id") or place["raw"].get("properties",{}).get("id")) for place in overture_views if any(matched(item,place) for item in items)})
    if matching_ids:
        contacts, contacts_report = sources.load_overture_contacts(BOUNDS, matching_ids)
        source_summary.append(contacts_report)
        contact_map = {str(p.get("id") or p.get("properties",{}).get("id")):p.get("properties",p) for p in contacts}
        for place in overture_places:
            key = str(place.get("id") or place.get("properties",{}).get("id"))
            if key in contact_map:
                # Derived join only; keep identity and contact snapshots' hashes.
                place["identity_source_hash"] = digest(place)
                place["contact_source_hash"] = digest(contact_map[key])
                place["properties"].update(contact_map[key])
    print(json.dumps({"event":"overture_identity_finished","identities":len(overture_places),"matched_ids_for_contact_lookup":len(matching_ids),"availability":overture_summary.get("availability")}), flush=True)
    places.extend(overture_places)
    # Choose at most two additional brand files using the frozen sample only.
    latest = get_json("https://alltheplaces-data.openaddresses.io/runs/latest.json")
    stats = get_json(latest["stats_url"]) if isinstance(latest, dict) and str(latest.get("stats_url", "")).startswith("https://alltheplaces-data.openaddresses.io/") else None
    hint_texts = [re.sub(r"[^a-z0-9]", "", norm(" ".join([str(x.get("businessName", ""))] + [str(v) for r in x.get("source_rows", []) for k,v in r.items() if k in {"permit_description", "description", "loc_name", "permit_location"}]))) for x in items]
    scored = []
    for stat in (stats or {}).get("results", []):
        spider = stat.get("spider", "")
        key = re.sub(r"_(?:us|usa|worldwide|global|international)$", "", spider)
        key = re.sub(r"[^a-z0-9]", "", key.lower())
        generic = {"office", "restaurant", "commercial", "retail", "medical", "clinic", "warehouse", "fitness", "apartment", "apartments", "pharmacy", "school", "coffee", "bakery"}
        score = sum(key in hint for hint in hint_texts) if len(key) >= 6 and key not in generic else 0
        if score and int(stat.get("features") or 0) <= 8000:
            scored.append((score, spider))
    selected_spiders = [s for _,s in sorted(scored, key=lambda x:(-x[0],x[1]))[:2]]
    if selected_spiders:
        selected_places, selected_report = sources.load_places(BOUNDS, spiders=tuple(selected_spiders))
        selected_report["selection_policy"] = "spider_name_in_frozen_sample_business_narrative_cap_two_small_files"
        selected_report["candidate_spiders"] = len(scored)
        source_summary.append(selected_report)
        places.extend(selected_places)
    print(json.dumps({"event":"sources_loaded","place_records":len(places),"sample_relevant_spider_candidates":len(scored),"selected_spiders":selected_spiders}), flush=True)
    place_rows = [place_view(x) for x in places]
    rows, jobs = [], {}
    for item in items:
        raw_matches = [place for place in place_rows if matched(item, place)]
        matches = merge_place_matches(raw_matches)
        row = {"sample_key": digest(item["id"]), "signal_date": item.get("signalDate"), "raw_source_hashes": sorted({e.get("rawHash") for e in item.get("evidence", []) if e.get("rawHash")}), "rehydrated": bool(item.get("source_rows")), "matched_directory_records": len(raw_matches), "matches": len(matches), "identity_state": "MATCH_CANDIDATE" if len(matches) == 1 else "AMBIGUOUS" if matches else "NO_MATCH", "directory_phone": False, "directory_email": False, "directory_social": {}, "social": {}, "social_scope": "BRAND_OR_LOCATION_UNKNOWN", "website_state": "NOT_DISCOVERED", "named_related_person": False, "person_direct_channel": False, "purchasing_authority": "UNCONFIRMED", "franchise_ownership": "UNKNOWN"}
        if len(matches) == 1:
            place = matches[0]
            row["directory_record_hashes"] = sorted(place["source_record_hashes"])
            row["directory_phone"] = bool(place["phones"])
            row["directory_email"] = bool(place["emails"])
            directory_links = []
            for value in place["socials"]:
                link = social.classify_social_url(value, "https://example.invalid/") if isinstance(value, str) else None
                if link:
                    link.update({"evidence_source":"directory.socials", "evidence_state":"DIRECTORY_PUBLISHED_LINK", "contact_state":"DIRECTORY_ACCOUNT_ROUTE_NOT_PLATFORM_VERIFIED"})
                    directory_links.append(link)
            row["directory_social"] = social.summarize_social_links(directory_links, row["sample_key"])
            if place["websites"]:
                website = place["websites"][0]
                expected = {"merchantName": place["name"], "streetAddress": place["address"], "city": place["city"], "postalCode": place["postal_code"]}
                jobs.setdefault(website, []).append((row, expected))
        for oid, website in baseline_sites:
            if oid == item["id"] and not any(any(target is row for target, _ in group) for group in jobs.values()):
                expected = {"merchantName": item.get("businessName", ""), "streetAddress": item.get("address", ""), "city": "Austin", "postalCode": ""}
                jobs.setdefault(website, []).append((row, expected))
        rows.append(row)

    # Source controls are explicitly separate from recent opportunities.
    controls, brand_counts = [], Counter()
    for place in place_rows:
        if not place["websites"] or brand_counts[place["name"]] >= 3 or len(controls) >= 6:
            continue
        brand_counts[place["name"]] += 1
        url = place["websites"][0]
        row = {"sample_key": digest(place["raw"]), "scope": "SOURCE_CONTROL_EXISTING_STORE_NOT_RECENT_OPPORTUNITY", "website_state": "NOT_REQUESTED", "social": {}, "named_related_person": False, "person_direct_channel": False}
        expected = {"merchantName": place["name"], "streetAddress": place["address"], "city": place["city"], "postalCode": place["postal_code"]}
        jobs.setdefault(url, []).append((row, expected))
        controls.append(row)
    selected_urls = list(jobs)[:20]
    targets = [(url, row, expected) for url in selected_urls for row,expected in jobs[url]]
    payload = [{"url": url, "expected": expected} for url,row,expected in targets]
    process = subprocess.run(["node", str(ROOT / "read-websites.mjs")], input=json.dumps(payload), capture_output=True, text=True, timeout=260)
    if process.returncode:
        results = [{"state": "READER_PROCESS_FAILED"} for _ in payload]
    else:
        results = json.loads(process.stdout)
    for (url,row,expected), result in zip(targets, results):
            row["website_state"] = result["state"]
            if result["state"] == "READY":
                records = social.discover_social_links(result["html"], result["url"])
                row["social"] = social.summarize_social_links(records, row["sample_key"])
                evidence = result.get("evidence") or {}
                row["website_identity_matches"] = bool(evidence.get("identityMatches"))
                row["first_party_phone"] = bool(evidence.get("identityMatches") and evidence.get("phone"))
                row["first_party_email"] = bool(evidence.get("identityMatches") and evidence.get("email"))
                people = evidence.get("people") or []
                row["named_related_person"] = bool(evidence.get("identityMatches") and people)
                row["person_direct_channel"] = bool(evidence.get("identityMatches") and any(p.get("phone") or p.get("email") for p in people))
    summary = {"sample_size": len(rows), "matched_candidates": sum(x["identity_state"] == "MATCH_CANDIDATE" for x in rows), "ambiguous_candidates":sum(x["identity_state"]=="AMBIGUOUS" for x in rows), "directory_phone_records": sum(x["directory_phone"] for x in rows), "directory_email_records": sum(x["directory_email"] for x in rows), "directory_social_merchant_records":sum(bool(x["directory_social"].get("candidate_count",0)) for x in rows), "website_jobs_including_controls": len(jobs), "unique_websites_read_including_controls": len(selected_urls), "identity_evaluations_including_controls":len(results), "website_states": dict(Counter(x["website_state"] for x in rows)), "named_related_people": sum(x["named_related_person"] for x in rows), "person_direct_channels": sum(x["person_direct_channel"] for x in rows), "website_social_candidate_records": sum(bool(x["social"].get("candidate_count", 0)) for x in rows), "first_party_matched_social_records":sum(bool(x["social"].get("candidate_count",0)) and x.get("website_identity_matches",False) for x in rows), "franchise_ownership_not_verified": len(rows)}
    control_summary = {"records": len(controls), "website_states": dict(Counter(x["website_state"] for x in controls)), "website_with_social": sum(bool(x["social"].get("candidate_count", 0)) for x in controls), "social_candidates": sum(x["social"].get("candidate_count", 0) for x in controls), "unique_social_link_hashes": len({h for x in controls for h in x["social"].get("link_hashes", [])}), "platform_counts": dict(sum((Counter(x["social"].get("platform_counts", {})) for x in controls), Counter())), "named_related_people": sum(x["named_related_person"] for x in controls), "person_direct_channels": sum(x["person_direct_channel"] for x in controls)}
    output = {"started_at": start, "finished_at": datetime.now(timezone.utc).isoformat(), "catalog_count": len(catalog["items"]), "catalog_completed_sources":catalog.get("completedSources"), "catalog_degraded_sources":catalog.get("degradedSources"), "catalog_snapshot_at": catalog.get("snapshotAt"), "sample_policy": "restore_prior_sample_by_hash_when_present_otherwise_latest_event_then_id_desc_first_100", "window_start": WINDOW_START, "window_end": WINDOW_END, "baseline": baseline_summary, "source_summary": source_summary, "summary": summary, "source_controls": control_summary, "control_rows": controls, "rows": rows, "http_events": EVENTS, "raw_records_saved": False, "personal_fields_printed": False, "cloud_writes": 0, "outreach": 0, "api_cost_usd": 0, "limitations": ["Match candidates require human evidence review; no purchasing authority confirmation.", "Existing structured website parser was exercised; ordinary body-text role extraction was not implemented. Phone reachability was not tested.", "Social candidates published by a website do not prove platform ownership or a named buyer.", "No authenticated social API or personal inbox accessed.", "Only baseline first20 shares its denominator; full-sample new-source results are not an apples-to-apples improvement claim."]}
    (ROOT / "results.json").write_text(json.dumps(output, indent=2) + "\n")
    print(json.dumps({"event": "finished", "summary": summary, "source_controls": control_summary, "source_summary": source_summary, "personal_fields_printed": False}), flush=True)


if __name__ == "__main__":
    main()
