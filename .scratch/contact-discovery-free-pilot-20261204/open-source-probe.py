"""Readonly, bounded public-place probes. Raw records are returned in memory only.

Do not print or JSON-serialize returned records. summarize() is safe for reports.
AllThePlaces data: CC0; underlying spider software: MIT.
Overture places: source-specific CDLA-Permissive-2.0 / Apache-2.0 / CC0.
"""
import concurrent.futures
import datetime
import gzip
import hashlib
import importlib.util
import json
import pathlib
import urllib.error
import urllib.parse
import urllib.request

AUSTIN = (-97.95, 30.1, -97.6, 30.5)
ATP_ROOT = "https://alltheplaces-data.openaddresses.io/runs/"
STAC = "https://stac.overturemaps.org/catalog.json"
MAX_BYTES = 10_000_000
OVERTURE_EXTENSION_DIRECTORY = "/private/tmp/signflow-contact-evaluation-20261204/extensions"


def fetch(url, cap=MAX_BYTES, timeout=20):
    """Read at most cap bytes; no retry or record logging."""
    with urllib.request.urlopen(url, timeout=timeout) as response:
        declared = response.headers.get("Content-Length")
        if declared and int(declared) > cap:
            raise ValueError("declared_size_exceeds_cap")
        body = response.read(cap + 1)
        if len(body) > cap:
            raise ValueError("response_exceeds_cap")
        return body, {
            "url": url, "http_status": response.status, "bytes": len(body),
            "sha256": hashlib.sha256(body).hexdigest(),
        }


def error_meta(error):
    # Exception strings can contain response data or URL params: never log them.
    return {"error_type": type(error).__name__,
            "http_status": getattr(error, "code", None)}


def within(feature, bounds):
    geometry = feature.get("geometry") or {}
    if geometry.get("type") != "Point":
        return False
    point = geometry.get("coordinates") or []
    return len(point) >= 2 and bounds[0] <= point[0] <= bounds[2] and bounds[1] <= point[1] <= bounds[3]


def summarize(features):
    keys = {
        "name_or_brand": ("name", "brand", "names"), "website": ("website", "websites"),
        "phone": ("phone", "phones"), "email": ("email", "emails"),
        "social": ("socials", "contact:facebook", "contact:instagram", "contact:twitter", "contact:linkedin"),
        "address": ("addr:street", "addr:street_address", "addresses"), "source_uri": ("@source_uri", "sources"),
    }
    return {"records": len(features), "field_present_counts": {
        name: sum(any((f.get("properties") or {}).get(k) for k in names) for f in features)
        for name, names in keys.items()
    }, "person_or_purchasing_authority_verified": 0}


def load_places(bounds=AUSTIN, spiders=("tacodeli_us", "torchys_tacos_us")):
    """Return (Austin-bounded GeoJSON features, PII-free report), <=2 brands.

    Brand samples are source-feasibility probes, not representative opportunity
    matches. Caller must match each record to its original sample in memory.
    """
    if len(spiders) > 2:
        raise ValueError("at_most_two_spiders_per_probe")
    report = {"source": "AllThePlaces", "license": "CC0-1.0", "bounds": bounds,
              "license_url": "https://www.alltheplaces.xyz/", "requests": [],
              "source_role": "first_party_store_locator_aggregate_not_person_database"}
    try:
        body, meta = fetch(ATP_ROOT + "latest.json", cap=100_000)
        report["requests"].append(meta)
        latest = json.loads(body)
        report["release"] = latest["run_id"]
        base = urllib.parse.urljoin(latest["output_url"], "output/")
    except Exception as error:
        report.update(error_meta(error)); report["availability"] = "metadata_unavailable"
        return [], report

    def one(spider):
        # No arbitrary URL interpolation; spider identifiers only.
        if not spider or any(c not in "abcdefghijklmnopqrstuvwxyz0123456789_" for c in spider):
            return [], {"spider": "invalid", "error_type": "invalid_spider_identifier"}
        url = base + spider + ".geojson"
        try:
            data, meta = fetch(url)
            if data[:2] == b"\x1f\x8b":
                data = gzip.decompress(data)
                if len(data) > MAX_BYTES:
                    raise ValueError("decompressed_size_exceeds_cap")
            parsed = json.loads(data)
            features = parsed.get("features", []) if isinstance(parsed, dict) else parsed
            retained = [f for f in features if within(f, bounds)]
            meta.update({"spider": spider, "downloaded_records": len(features),
                         "bounds_summary": summarize(retained)})
            return retained, meta
        except Exception as error:
            return [], {"spider": spider, "url": url, **error_meta(error)}

    features = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        for retained, meta in pool.map(one, spiders):
            features.extend(retained); report["requests"].append(meta)
    report["summary"] = summarize(features)
    report["availability"] = "records_read" if features else "no_bounded_records_observed"
    report["usable_for_sample_matching"] = bool(features)
    report["limitations"] = ["selected_brand_only_not_citywide_coverage",
                              "phone_can_be_store_routing_not_named_decision_maker",
                              "no_opportunity_match_or_current_tenant_verified_here"]
    return features, report


def _query_overture_places(bounds=AUSTIN, timeout=60, ids=None):
    """Optional approved temporary DuckDB: return (in-memory features, safe report).

    No installation performed here; caller provides already-approved dependency.
    On bounded deadline interrupt query. Never write records or DuckDB database.
    """
    identity_only = ids is None
    report = {"source": "Overture", "metadata_url": STAC, "bounds": bounds,
              "projection": "identity_only" if identity_only else "contacts_only",
              "contact_fields_status": "not_requested" if identity_only else "requested_for_matched_ids",
              "license": "source_specific_CDLA-Permissive-2.0_Apache-2.0_CC0",
              "license_url": "https://docs.overturemaps.org/attribution/",
              "query_limits": {"memory_mb": 256, "threads": 2, "files": 12,
                               "timeout_seconds": min(timeout, 60)}}
    connection = None
    timer = None
    stage = "validate_bounds"
    try:
        if len(bounds) != 4 or not all(isinstance(x, (int, float)) for x in bounds):
            raise ValueError("invalid_bounds")
        xmin, ymin, xmax, ymax = bounds
        if not (-180 <= xmin < xmax <= 180 and -90 <= ymin < ymax <= 90) or not 0 < timeout <= 60:
            raise ValueError("invalid_bounds_or_deadline")
        if not identity_only:
            if not isinstance(ids, list) or len(ids) > 120 or any(not isinstance(i, str) or not i or len(i) > 256 for i in ids):
                report["availability"] = "invalid_or_over_budget_matched_ids"
                report["usable_for_sample_matching"] = False
                return [], report
            ids = list(dict.fromkeys(ids))
            report["requested_id_count"] = len(ids)
            if not ids:
                report["availability"] = "no_matched_ids_not_queried"
                report["usable_for_sample_matching"] = False
                return [], report
        stage = "metadata_fetch"
        body, meta = fetch(STAC, cap=200_000)
        report["request"] = meta
        version = json.loads(body)["latest"]
        report["release"] = version
        if importlib.util.find_spec("duckdb") is None:
            report["availability"] = "blocked_missing_approved_parquet_query_engine"
            report["usable_for_sample_matching"] = False
            return [], report
        import duckdb
        import threading
        stage = "query_engine_connect"
        connection = duckdb.connect(":memory:", config={
            "extension_directory": OVERTURE_EXTENSION_DIRECTORY,
            "autoinstall_known_extensions": "false",
            "autoload_known_extensions": "false",
        })
        connection.execute("SET memory_limit='256MB'")
        connection.execute("SET threads=2")
        connection.execute("SET temp_directory='' ")
        # Existing extension only: no implicit network installation.
        stage = "httpfs_load"
        connection.execute("LOAD httpfs")
        # urllib uses macOS system proxy settings; native httpfs does not.
        # Keep the proxy URI/credentials in memory and out of reports/errors.
        proxy = urllib.request.getproxies().get("https") or urllib.request.getproxies().get("http")
        if proxy:
            connection.execute("SET http_proxy=?", [proxy])
        report["system_proxy_configured"] = bool(proxy)
        connection.execute("SET enable_progress_bar=false")
        connection.execute("SET auto_fallback_to_full_download=false")
        connection.execute("SET http_timeout=15")
        connection.execute("SET http_retries=0")
        stage = "manifest_fetch"
        manifest_url = "https://stac.overturemaps.org/" + version + "/manifest.geojson"
        manifest_bytes, manifest_meta = fetch(manifest_url)
        report["manifest_request"] = manifest_meta
        stage = "manifest_parse"
        manifest = json.loads(manifest_bytes)
        files = []
        for feature in manifest.get("features", []):
            prop = feature.get("properties") or {}
            box = feature.get("bbox") or []
            if prop.get("ovt_type") == "place" and len(box) == 4 and xmin < box[2] and xmax > box[0] and ymin < box[3] and ymax > box[1]:
                relative_path = prop["rel_path"]
                if not isinstance(relative_path, str) or ":" in relative_path or ".." in relative_path:
                    raise ValueError("unexpected_manifest_path")
                files.append("https://overturemaps-us-west-2.s3.amazonaws.com/" + relative_path.lstrip("/"))
        files = sorted(set(files))
        report["intersecting_place_files"] = len(files)
        if not files:
            report["availability"] = "no_manifest_files_intersect_bounds"
            report["usable_for_sample_matching"] = False
            return [], report
        if len(files) > 12:
            report["availability"] = "intersecting_file_budget_exceeded"
            report["usable_for_sample_matching"] = False
            return [], report
        stage = "bounded_parquet_query"
        timer = threading.Timer(timeout, connection.interrupt)
        timer.start()
        # Places are points: only xmin/ymin columns are needed for the region.
        # Match identities in memory before requesting wider contact columns.
        if identity_only:
            projection = "id, names.primary AS name, addresses, bbox.xmin AS lon, bbox.ymin AS lat"
        else:
            projection = "id, websites, socials, emails, phones, sources"
        query = ("SELECT to_json(t) FROM (SELECT " + projection + " FROM read_parquet(?) "
                 "WHERE bbox.xmin BETWEEN ? AND ? AND bbox.ymin BETWEEN ? AND ?")
        parameters = [files, xmin, xmax, ymin, ymax]
        if not identity_only:
            query += " AND id IN (SELECT unnest(?::VARCHAR[]))"
            parameters.append(ids)
        query += ") t"
        rows = connection.execute(query, parameters).fetchall()
        stage = "record_decode"
        features = []
        for row in rows:
            properties = json.loads(row[0])
            geometry = None
            if identity_only:
                properties["names"] = {"primary": properties.pop("name")}
                lon, lat = properties.pop("lon"), properties.pop("lat")
                geometry = {"type": "Point", "coordinates": [lon, lat]}
                properties["bbox"] = {"xmin": lon, "xmax": lon, "ymin": lat, "ymax": lat}
            features.append({"type": "Feature", "id": properties["id"],
                "geometry": geometry, "properties": properties})
        present = summarize(features)["field_present_counts"]
        if identity_only:
            present["name_or_brand"] = sum(bool(f["properties"]["names"].get("primary")) for f in features)
        requested_fields = ("name_or_brand", "address") if identity_only else ("website", "phone", "email", "social", "source_uri")
        report["summary"] = {"records": len(features), "field_present_counts": {
            key: present[key] for key in requested_fields}, "person_or_purchasing_authority_verified": 0}
        report["availability"] = "records_read" if features else "query_succeeded_no_records_in_bounds"
        report["usable_for_sample_matching"] = bool(features)
        return features, report
    except Exception as error:
        report.update(error_meta(error))
        if stage == "httpfs_load" and "not found" in str(error).lower():
            state = "blocked_missing_httpfs_extension"
        elif type(error).__name__ == "InterruptException":
            state = "query_deadline_exceeded"
        elif type(error).__name__ == "OutOfMemoryException":
            state = "query_memory_budget_exceeded"
        else:
            state = stage + "_failed"
        report["availability"] = state
        report["usable_for_sample_matching"] = False
        return [], report
    finally:
        if timer is not None:
            timer.cancel()
        if connection is not None:
            connection.close()


def _run_overture_worker(bounds=AUSTIN, timeout=60, ids=None):
    """Private pipe worker: hard deadline also bounds native HTTP body reads."""
    import subprocess
    import sys
    outer_deadline = min(timeout + 45, 105)
    failure_report = {"source": "Overture", "projection": "identity_only" if ids is None else "contacts_only",
                      "contact_fields_status": "not_requested" if ids is None else "requested_for_matched_ids",
                      "usable_for_sample_matching": False}
    try:
        completed = subprocess.run(
            [sys.executable, str(pathlib.Path(__file__).resolve()), "--overture-private-worker"],
            input=json.dumps({"bounds":bounds,"timeout":timeout,"ids":ids}),
            capture_output=True, text=True, timeout=outer_deadline,
        )
        if completed.returncode != 0:
            return [], {**failure_report,"availability":"query_worker_failed","exit_code":completed.returncode}
        payload = json.loads(completed.stdout)
        return payload["features"], payload["report"]
    except subprocess.TimeoutExpired:
        return [], {**failure_report,"availability":"process_wall_deadline_exceeded","timeout_seconds":outer_deadline}
    except Exception as error:
        return [], {**failure_report,"availability":"query_worker_response_invalid",**error_meta(error)}


def load_overture_places(bounds=AUSTIN, timeout=60):
    """Read lightweight identities only; contact fields are not requested."""
    return _run_overture_worker(bounds, timeout)


def load_overture_contacts(bounds, ids, timeout=60):
    """Read contact columns for <=120 matched IDs, same bbox, memory only."""
    if not isinstance(ids, (list, tuple)) or len(ids) > 120:
        return [], {"source": "Overture", "projection": "contacts_only",
                    "availability": "invalid_or_over_budget_matched_ids",
                    "usable_for_sample_matching": False}
    return _run_overture_worker(bounds, timeout, list(ids))


def main():
    _, atp = load_places()
    _, overture = load_overture_places()
    report = {"observed_at_utc": datetime.datetime.now(datetime.timezone.utc).isoformat(),
              "scope": "free_readonly_source_feasibility_not_opportunity_contact_hit_rate",
              "sources": [atp, overture],
              "earlier_path_failures": [{"host": "data.alltheplaces.xyz", "http_status": 403,
                 "paths": ["runs/latest/info.json", "runs/latest/info_embed.html", "runs/latest.json", "runs/history.json"],
                 "resolution": "official_legacy_public_host_accessible"}]}
    destination = pathlib.Path(__file__).with_suffix(".json")
    destination.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n")
    print(json.dumps(report, ensure_ascii=False))


if __name__ == "__main__":
    import sys
    if sys.argv[1:] == ["--overture-private-worker"]:
        # Only parent calls this with stdout captured in memory, never a log.
        command = json.loads(sys.stdin.read())
        features, report = _query_overture_places(command["bounds"], command["timeout"], command.get("ids"))
        sys.stdout.write(json.dumps({"features":features,"report":report}))
    else:
        main()
