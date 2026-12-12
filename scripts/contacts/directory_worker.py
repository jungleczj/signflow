"""Private JSONL directory worker. Run with the configured Python interpreter.

Required ENV: SIGNFLOW_CONTACT_EXTENSION_DIR (already installed signed httpfs).
Optional ENV: SIGNFLOW_CONTACT_HTTP_PROXY (otherwise current system HTTPS proxy),
SIGNFLOW_CONTACT_CACHE_TTL_SECONDS (default 21600; 300..86400).
stdout is exclusively the parent-owned private JSONL pipe, never a terminal log.
Public records and tenant requests stay in memory; no database or outreach calls.
"""
import datetime
import gzip
import hashlib
import json
import math
import os
import pathlib
import re
import subprocess
import sys
import threading
import time
import unicodedata
import urllib.parse
import urllib.request

AUSTIN = (-97.95, 30.1, -97.6, 30.5)
STAC = "https://stac.overturemaps.org/catalog.json"
ATP = "https://alltheplaces-data.openaddresses.io/runs/"
MAX_BYTES = 10_000_000
PLATFORMS = {"facebook.com": "FACEBOOK", "instagram.com": "INSTAGRAM",
    "linkedin.com": "LINKEDIN", "wa.me": "WHATSAPP", "whatsapp.com": "WHATSAPP",
    "youtube.com": "YOUTUBE", "youtu.be": "YOUTUBE", "tiktok.com": "TIKTOK",
    "x.com": "X", "twitter.com": "X"}


class SourceError(Exception):
    def __init__(self, code):
        self.code = code


def utc_now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def raw_hash(value):
    return "sha256:" + hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()).hexdigest()


def fetch_json(url, cap=MAX_BYTES):
    # Every caller supplies a fixed official host/path, never a tenant URL.
    request = urllib.request.Request(url, headers={"User-Agent": "SignFlow-PublicDirectory/1.0"})
    with urllib.request.urlopen(request, timeout=20) as response:
        declared = response.headers.get("Content-Length")
        if declared and int(declared) > cap:
            raise SourceError("SOURCE_SIZE_LIMIT")
        data = response.read(cap + 1)
    if len(data) > cap:
        raise SourceError("SOURCE_SIZE_LIMIT")
    if data.startswith(b"\x1f\x8b"):
        # Bound decompression before allocating an entire inflated dataset.
        import io
        with gzip.GzipFile(fileobj=io.BytesIO(data)) as stream:
            data = stream.read(cap + 1)
        if len(data) > cap:
            raise SourceError("SOURCE_SIZE_LIMIT")
    return json.loads(data)


def norm(value):
    value = unicodedata.normalize("NFKD", str(value or "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", value).strip()


def address_parts(value):
    unit = re.search(r"(?:\b(?:suite|ste|unit|apt)\.?\s*|#\s*)([a-z0-9-]+)\s*$", value, re.I)
    base = value[:unit.start()] if unit else value
    match = re.match(r"^\s*(\d+[a-z]?(?:-\d+[a-z]?)?)\s+(.+?)\s*,?\s*$", base, re.I)
    if not match:
        return None
    return match[1], match[2], unit[1] if unit else ""


def address_key(value):
    parsed = address_parts(str(value or ""))
    if not parsed:
        return None
    abbreviations = {"street": "st", "road": "rd", "avenue": "ave", "boulevard": "blvd", "drive": "dr",
        "lane": "ln", "court": "ct", "highway": "hwy", "parkway": "pkwy", "circle": "cir", "trail": "trl",
        "place": "pl", "terrace": "ter", "expressway": "expy", "north": "n", "south": "s", "east": "e", "west": "w"}
    return norm(parsed[0]) + " " + " ".join(abbreviations.get(x, x) for x in norm(parsed[1]).split())


def social_links(values):
    links = []
    for value in values:
        if not isinstance(value, str) or len(value) > 2048:
            continue
        try:
            url = urllib.parse.urlsplit(value)
            host = (url.hostname or "").lower()
            if url.scheme != "https" or url.username or url.password or url.port:
                continue
            platform = next((platform for domain, platform in PLATFORMS.items() if host == domain or host.endswith("." + domain)), None)
            if platform and {"platform": platform, "url": value} not in links:
                links.append({"platform": platform, "url": value})
        except ValueError:
            continue
    return links


def candidates(feature, metadata, contact_state="NOT_REQUESTED"):
    properties = feature.get("properties") or {}
    operating_status = properties.get('operating_status')
    operating_status = operating_status.upper() if operating_status in ('open','temporarily_closed','permanently_closed') else 'UNKNOWN'
    provider = metadata["provider"]
    record_id = str(feature.get("id") or properties.get("id") or "")
    if not record_id:
        return []
    names = properties.get("names") or {}
    name = names.get("primary") if isinstance(names, dict) else None
    name = name or properties.get("name") or properties.get("brand")
    if not isinstance(name, str) or not name:
        return []
    addresses = properties.get("addresses") or [{"freeform": properties.get("addr:street_address") or " ".join(str(properties.get(k, "")) for k in ["addr:housenumber", "addr:street"]),
        "locality": properties.get("addr:city", ""), "region": properties.get("addr:state", ""), "postcode": properties.get("addr:postcode", "")}]
    phone_values = properties.get("phones") or ([properties["phone"]] if properties.get("phone") else [])
    email_values = properties.get("emails") or ([properties["email"]] if properties.get("email") else [])
    websites = properties.get("websites") or ([properties["website"]] if properties.get("website") else [])
    socials = social_links((properties.get("socials") or []) + [properties[key] for key in properties if key.startswith("contact:") and any(x in key for x in ["facebook", "instagram", "linkedin", "whatsapp", "youtube", "tiktok", "twitter"])])
    source_key = "merchant.overture" if provider == "OVERTURE" else "merchant.alltheplaces"
    url = properties.get("_sourceFile") or metadata["recordUrl"]
    source = {"sourceKey": source_key, "recordId": record_id, "url": url,
        "observedAt": metadata["observedAt"], "rawHash": raw_hash(feature), "license": "APPROVED",
        "licenseUrl": "https://docs.overturemaps.org/attribution/" if provider == "OVERTURE" else "https://creativecommons.org/publicdomain/zero/1.0/",
        "attribution": "Overture Maps Foundation and original providers" if provider == "OVERTURE" else "AllThePlaces contributors"}
    output = []
    for address in addresses:
        if not isinstance(address, dict):
            continue
        parts = address_parts(str(address.get("freeform") or ""))
        if not parts:
            continue
        tags = {"name": name, "addr:housenumber": parts[0], "addr:street": parts[1],
            "addr:unit": parts[2], "addr:city": str(address.get("locality") or ""),
            "addr:state": str(address.get("region") or ""), "addr:postcode": str(address.get("postcode") or "")}
        for key, values in [("website", websites), ("phone", phone_values), ("email", email_values)]:
            if values and isinstance(values[0], str):
                tags[key] = values[0]
        for link in socials:
            tags["contact:" + link["platform"].lower()] = link["url"]
        geometry = feature.get("geometry") or {}
        coords = geometry.get("coordinates") or []
        native = {"type": "node", "id": int(hashlib.sha256((provider + record_id).encode()).hexdigest()[:13], 16),
            "tags": tags, "source": source, "socialLinks": socials}
        if len(coords) >= 2:
            native.update({"lon": coords[0], "lat": coords[1]})
        output.append({"provider": provider, "recordId": record_id, "recordUrl": url,
            "rawHash": source["rawHash"], "observedAt": metadata["observedAt"], "version": metadata["version"],
            "license": metadata.get("license", "source-specific-open-data"), "contactState": contact_state,
            "operatingStatus": operating_status,
            "place": native, "channels": {"websites": websites, "phones": phone_values, "emails": email_values, "socialLinks": socials}})
    return output


def source_bounds(command):
    bounds = command.get("bounds", AUSTIN)
    if (not isinstance(bounds, (list, tuple)) or len(bounds) != 4
            or any(isinstance(x, bool) or not isinstance(x, (int, float)) or not math.isfinite(x) for x in bounds)
            or not (-180 <= bounds[0] < bounds[2] <= 180 and -90 <= bounds[1] < bounds[3] <= 90)
            or (bounds[2]-bounds[0])*(bounds[3]-bounds[1]) > .25):
        raise SourceError("INVALID_SOURCE_BOUNDS")
    return tuple(bounds)


def query_source(command):
    """Only called by the isolated child; never write a record or database."""
    import duckdb
    bounds = source_bounds(command)
    xmin, ymin, xmax, ymax = bounds
    contact_ids = command.get("ids")
    contacts = contact_ids is not None
    if contacts and (not isinstance(contact_ids, list) or not 1 <= len(contact_ids) <= 120):
        raise SourceError("INVALID_CONTACT_IDS")
    extension_dir = os.environ.get("SIGNFLOW_CONTACT_EXTENSION_DIR")
    if not extension_dir or not pathlib.Path(extension_dir).is_dir():
        raise SourceError("HTTPFS_EXTENSION_DIRECTORY_REQUIRED")
    context = command.get("context")
    if context:
        version, files = context["version"], context["files"]
    else:
        version = fetch_json(STAC, 200_000)["latest"]
        manifest = fetch_json("https://stac.overturemaps.org/" + version + "/manifest.geojson")
        files = []
        for feature in manifest["features"]:
            prop = feature["properties"]; box = feature.get("bbox") or []
            if prop.get("ovt_type") == "place" and len(box) == 4 and xmin < box[2] and xmax > box[0] and ymin < box[3] and ymax > box[1]:
                files.append("https://overturemaps-us-west-2.s3.amazonaws.com/" + prop["rel_path"].lstrip("/"))
        files = sorted(set(files))
    if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}\.[0-9]+", version) or not 1 <= len(files) <= 12:
        raise SourceError("INVALID_SOURCE_MANIFEST")
    prefix = "https://overturemaps-us-west-2.s3.amazonaws.com/release/" + version + "/theme=places/type=place/"
    if any(not isinstance(url, str) or not url.startswith(prefix) or not url.endswith(".parquet") or ".." in url for url in files):
        raise SourceError("INVALID_SOURCE_FILE")
    connection = duckdb.connect(":memory:", config={"extension_directory": extension_dir,
        "autoinstall_known_extensions": "false", "autoload_known_extensions": "false"})
    timer = None
    try:
        connection.execute("SET memory_limit='256MB'"); connection.execute("SET threads=2")
        connection.execute("SET temp_directory=''"); connection.execute("LOAD httpfs")
        proxy = os.environ.get("SIGNFLOW_CONTACT_HTTP_PROXY") or urllib.request.getproxies().get("https") or urllib.request.getproxies().get("http")
        if proxy:
            connection.execute("SET http_proxy=?", [proxy])
        connection.execute("SET enable_progress_bar=false")
        connection.execute("SET auto_fallback_to_full_download=false")
        connection.execute("SET enable_server_cert_verification=true")
        connection.execute("SET http_timeout=15"); connection.execute("SET http_retries=0")
        projection = "id,websites,socials,emails,phones,sources,filename AS _sourceFile" if contacts else "id,names.primary AS name,addresses,operating_status,bbox.xmin AS lon,bbox.ymin AS lat,filename AS _sourceFile"
        sql = "SELECT to_json(t) FROM (SELECT " + projection + " FROM read_parquet(?,filename=true) WHERE bbox.xmin BETWEEN ? AND ? AND bbox.ymin BETWEEN ? AND ?"
        params = [files, xmin, xmax, ymin, ymax]
        name = command.get("name")
        if name is not None:
            if not isinstance(name, str) or not 2 <= len(name) <= 120 or re.search(r"[\x00-\x1f]", name):
                raise SourceError("INVALID_SOURCE_NAME")
            sql += " AND lower(names.primary) = lower(?)"; params.append(name)
        if contacts:
            sql += " AND id IN (SELECT unnest(?::VARCHAR[]))"; params.append(contact_ids)
        timer = threading.Timer(60, connection.interrupt); timer.start()
        rows = connection.execute(sql + ") t", params).fetchall()
        if len(rows) > 200_000:
            raise SourceError("IDENTITY_RECORD_BUDGET_EXCEEDED")
        features = []
        for row in rows:
            prop = json.loads(row[0]); original_id = prop["id"]; geometry = None
            if not contacts:
                prop["names"] = {"primary": prop.pop("name")}
                geometry = {"type": "Point", "coordinates": [prop.pop("lon"), prop.pop("lat")]}
            features.append({"type": "Feature", "id": original_id, "geometry": geometry, "properties": prop})
        return features, {"provider": "OVERTURE", "state": "READY", "version": version,
            "recordUrl": files[0], "observedAt": utc_now(), "license": "source-specific CDLA-Permissive-2.0 / Apache-2.0 / CC0",
            "context": {"version": version, "files": files}, "recordCount": len(features)}
    finally:
        if timer:
            timer.cancel()
        connection.close()


class SourceBackend:
    def __init__(self, bounds=AUSTIN):
        self.bounds = source_bounds({"bounds": bounds})
        self.context = None
        self.atp_latest = None
        self.atp_spiders = None
        self.atp_cache = {}

    def _query(self, ids=None):
        try:
            completed = subprocess.run([sys.executable, str(pathlib.Path(__file__).resolve()), "--source-child"],
                input=json.dumps({"ids": ids, "context": self.context, "bounds": self.bounds}), capture_output=True, text=True, timeout=105)
        except subprocess.TimeoutExpired:
            raise SourceError("SOURCE_PROCESS_DEADLINE") from None
        if completed.returncode != 0:
            raise SourceError("SOURCE_PROCESS_FAILED")
        try:
            payload = json.loads(completed.stdout)
        except (ValueError, TypeError):
            raise SourceError("SOURCE_PROTOCOL_INVALID") from None
        if payload.get("errorCode"):
            raise SourceError(payload["errorCode"])
        features, metadata = payload["features"], payload["metadata"]
        self.context = metadata["context"]
        # IDs include the observed release; contacts are pinned to that release.
        version = metadata["version"]
        for feature in features:
            original_id = feature["id"]
            feature["id"] = version + ":" + original_id
            feature["properties"]["id"] = feature["id"]
        return features, metadata

    def load_identities(self):
        return self._query()

    def load_contacts(self, ids):
        if not self.context:
            raise SourceError("IDENTITIES_NOT_READY")
        prefix = self.context["version"] + ":"
        if any(not item.startswith(prefix) for item in ids):
            raise SourceError("CONTACT_RELEASE_MISMATCH")
        return self._query([item[len(prefix):] for item in ids])

    def load_atp(self, sites):
        if self.atp_latest is None:
            self.atp_latest = fetch_json(ATP + "latest.json", 100_000)
            stats_url = self.atp_latest["stats_url"]
            if not stats_url.startswith(ATP) or not stats_url.endswith("/stats/_results.json"):
                raise SourceError("INVALID_ATP_STATS_URL")
            self.atp_spiders = fetch_json(stats_url, 4_000_000)["results"]
        hints = [" " + norm(hint) + " " for site in sites for hint in site.get("hints", [])]
        relevant = []
        for row in self.atp_spiders:
            spider = row.get("spider", "")
            if not re.fullmatch(r"[a-z0-9_]+", spider) or not row.get("features"):
                continue
            brand = re.sub(r"_(?:us|usa|na)$", "", spider)
            words = norm(brand).split()
            if not words or len("".join(words)) < 5 or "".join(words) in {"restaurant", "restaurants", "coffee", "stores", "market", "markets"}:
                continue
            needle = " " + " ".join(words) + " "
            compact = "".join(words)
            if any(needle in hint or compact in re.sub(r"\s", "", hint) for hint in hints):
                relevant.append((len(compact), spider))
        selected = [spider for _, spider in sorted(set(relevant), reverse=True)[:2]]
        base = urllib.parse.urljoin(self.atp_latest["output_url"], "output/")
        if not base.startswith(ATP) or "/output/" not in base:
            raise SourceError("INVALID_ATP_OUTPUT_URL")
        features = []
        version = self.atp_latest["run_id"]
        observed = utc_now()
        for spider in selected:
            if spider not in self.atp_cache:
                data = fetch_json(base + spider + ".geojson")
                bounded = []
                for feature in data.get("features", []):
                    coords = (feature.get("geometry") or {}).get("coordinates") or []
                    if len(coords) < 2 or not self.bounds[0] <= coords[0] <= self.bounds[2] or not self.bounds[1] <= coords[1] <= self.bounds[3]:
                        continue
                    prop = feature.get("properties") or {}
                    identifier = feature.get("id") or prop.get("@id") or raw_hash(feature)
                    feature["id"] = version + ":" + spider + ":" + str(identifier)
                    prop["_sourceFile"] = base + spider + ".geojson"
                    feature["properties"] = prop; bounded.append(feature)
                self.atp_cache[spider] = bounded
            features.extend(self.atp_cache[spider])
        return features, {"provider": "ALLTHEPLACES", "state": "READY" if selected else "NO_RELEVANT_BRAND",
            "version": version, "observedAt": observed, "license": "CC0-1.0", "recordUrl": base,
            "recordCount": len(features), "selectedSpiderCount": len(selected)}


class Directory:
    def __init__(self, backend=None):
        self.backend = backend or SourceBackend()
        self.lock = threading.RLock()
        self.state = "PENDING"; self.started = False; self.expires = 0
        self.records = {}; self.index = {}; self.contact_cache = {}; self.contact_pending = set()
        self.atp_jobs = {}; self.sources = {"OVERTURE": {"provider": "OVERTURE", "state": "NOT_STARTED"}}
        try:
            self.ttl = max(300, min(86400, int(os.environ.get("SIGNFLOW_CONTACT_CACHE_TTL_SECONDS", "21600"))))
        except ValueError:
            self.ttl = 21600

    def _status(self, request_id, pending=False):
        with self.lock:
            return {"id": request_id, "state": "PENDING" if pending else self.state,
                "retryAfterMs": 5000, "results": [], "sources": list(self.sources.values()),
                "cacheTtlSeconds": self.ttl, "cacheExpiresAt": self.expires or None}

    def _add(self, features, meta, state="NOT_REQUESTED"):
        for feature in features:
            record_id = str(feature.get("id") or "")
            if not record_id:
                continue
            rows = candidates(feature, meta, state)
            self.records[record_id] = (feature, meta)
            for row in rows:
                tags = row["place"]["tags"]
                key = address_key(tags["addr:housenumber"] + " " + tags["addr:street"])
                if key:
                    self.index.setdefault(key, set()).add(record_id)

    def _warm(self):
        try:
            features, meta = self.backend.load_identities()
            with self.lock:
                self._add(features, meta)
                self.sources["OVERTURE"] = {"provider": "OVERTURE", "state": "READY", "version": meta["version"], "recordCount": len(features)}
                self.state = "READY"; self.expires = time.time() + self.ttl
        except Exception as error:
            with self.lock:
                self.state = "FAILED"
                self.sources["OVERTURE"] = {"provider": "OVERTURE", "state": "FAILED", "errorCode": error.code if isinstance(error, SourceError) else "IDENTITY_SOURCE_FAILED"}

    def _warm_start(self):
        with self.lock:
            if self.started and not (self.state == "READY" and time.time() >= self.expires):
                return
            self.started = True; self.state = "PENDING"
            self.records.clear(); self.index.clear(); self.contact_cache.clear(); self.atp_jobs.clear()
            self.sources["OVERTURE"] = {"provider": "OVERTURE", "state": "PENDING"}
            threading.Thread(target=self._warm, daemon=True).start()

    def _atp(self, key, sites):
        try:
            features, meta = self.backend.load_atp(sites)
            with self.lock:
                self._add(features, meta, "READY")
                self.sources["ALLTHEPLACES"] = {k: meta[k] for k in ["provider", "state", "version", "recordCount", "selectedSpiderCount"] if k in meta}
                self.atp_jobs[key] = "READY"
        except Exception as error:
            with self.lock:
                self.atp_jobs[key] = "FAILED"
                self.sources["ALLTHEPLACES"] = {"provider": "ALLTHEPLACES", "state": "FAILED", "errorCode": error.code if isinstance(error, SourceError) else "ATP_SOURCE_FAILED"}

    def _contacts(self, ids):
        try:
            features, meta = self.backend.load_contacts(ids)
            observed = {str(f["id"]): (f, meta) for f in features}
            with self.lock:
                for record_id in ids:
                    self.contact_cache[record_id] = observed.get(record_id) or (None, {"state": "FAILED", "errorCode": "MATCHED_CONTACT_RECORD_NOT_RETURNED"})
        except Exception as error:
            with self.lock:
                for record_id in ids:
                    self.contact_cache[record_id] = (None, {"state": "FAILED", "errorCode": error.code if isinstance(error, SourceError) else "CONTACT_SOURCE_FAILED"})
        finally:
            with self.lock:
                self.contact_pending.difference_update(ids)

    def handle(self, command):
        request_id = command.get("id") if isinstance(command, dict) else None
        if not isinstance(command, dict) or command.get("op") not in {"warm", "status", "lookup"}:
            return {"id": request_id, "state": "FAILED", "errorCode": "INVALID_COMMAND", "results": []}
        op = command["op"]
        if op == "warm":
            self._warm_start(); return self._status(request_id)
        if op == "status":
            return self._status(request_id)
        sites = command.get("sites")
        ids = command.get("recordIds")
        if not isinstance(sites, list) or not 1 <= len(sites) <= 40 or any(not isinstance(s, dict) or not isinstance(s.get("opportunityId"), str) or not isinstance(s.get("streetAddress"), str) or len(s["streetAddress"]) > 1000 or not isinstance(s.get("hints", []), list) or len(s.get("hints", [])) > 20 or any(not isinstance(h, str) or len(h) > 4000 for h in s.get("hints", [])) for s in sites) or (ids is not None and (not isinstance(ids, list) or len(ids) > 120 or any(not isinstance(i, str) or len(i) > 512 for i in ids))):
            return {"id": request_id, "state": "FAILED", "errorCode": "INVALID_LOOKUP_INPUT", "results": []}
        self._warm_start()
        with self.lock:
            if self.state != "READY":
                return self._status(request_id)
            possible = set().union(*(self.index.get(address_key(site["streetAddress"]), set()) for site in sites))
            if ids is not None and any(record_id not in possible for record_id in ids):
                return {"id": request_id, "state": "FAILED", "errorCode": "UNKNOWN_RECORD_ID", "results": []}
            atp_key = raw_hash([[s.get("hints", []), s.get("streetAddress")] for s in sites])
            if atp_key not in self.atp_jobs:
                self.atp_jobs[atp_key] = "PENDING"
                threading.Thread(target=self._atp, args=(atp_key, sites), daemon=True).start()
                return self._status(request_id, pending=True)
            if self.atp_jobs[atp_key] == "PENDING":
                return self._status(request_id, pending=True)
            uncached = [i for i in dict.fromkeys(ids or []) if self.records[i][1]["provider"] == "OVERTURE" and i not in self.contact_cache and i not in self.contact_pending]
            if uncached:
                self.contact_pending.update(uncached)
                threading.Thread(target=self._contacts, args=(uncached,), daemon=True).start()
                return self._status(request_id, pending=True)
            if any(i in self.contact_pending for i in ids or []):
                return self._status(request_id, pending=True)
            results = []
            for site in sites:
                output = []
                key = address_key(site["streetAddress"])
                for record_id in sorted(self.index.get(key, set()))[:120]:
                    feature, meta = self.records[record_id]
                    contact_state = "READY" if meta["provider"] == "ALLTHEPLACES" else "NOT_REQUESTED"
                    cached = self.contact_cache.get(record_id)
                    if cached:
                        contact, contact_meta = cached
                        contact_state = contact_meta.get("state", "READY")
                        if contact:
                            feature = {**feature, "properties": {**feature["properties"], **contact["properties"]}}
                            meta = {**meta, "observedAt": contact_meta["observedAt"]}
                    for row in candidates(feature, meta, contact_state):
                        if address_key(row["place"]["tags"]["addr:housenumber"] + " " + row["place"]["tags"]["addr:street"]) == key:
                            if cached and cached[1].get("errorCode"):
                                row["contactErrorCode"] = cached[1]["errorCode"]
                            output.append(row)
                results.append({"opportunityId": site["opportunityId"], "places": output})
            return {**self._status(request_id), "results": results}


class RegionalDirectories:
    """Private protocol router: public source caches never change region in place."""
    def __init__(self, factory=None, max_regions=8):
        self.factory = factory or (lambda bounds: Directory(SourceBackend(bounds=bounds)))
        self.max_regions = max(1, min(8, max_regions))
        self.directories = {}

    def handle(self, command):
        request_id = command.get("id") if isinstance(command, dict) else None
        def failed(code):
            return {"id": request_id, "state": "FAILED", "errorCode": code, "results": []}
        if not isinstance(command, dict) or command.get("op") not in {"warm", "status", "lookup"}:
            return failed("INVALID_COMMAND")
        if "bounds" not in command and command["op"] == "lookup":
            sites = command.get("sites")
            if not isinstance(sites, list) or not sites:
                return failed("INVALID_LOOKUP_INPUT")
            if any(not isinstance(site, dict) or str(site.get("city", "")).strip().upper() != "AUSTIN"
                   or str(site.get("state", "")).strip().upper() != "TX" for site in sites):
                return failed("SOURCE_REGION_REQUIRED")
        try:
            bounds = source_bounds(command)
        except SourceError as error:
            return failed(error.code)
        if command["op"] == "lookup":
            for site in command.get("sites", []) if isinstance(command.get("sites"), list) else []:
                if not isinstance(site, dict): continue
                point = (site.get("longitude"), site.get("latitude"))
                if point == (None, None): continue
                if (any(type(value) not in (int, float) or not math.isfinite(value) for value in point)
                        or not bounds[0] <= point[0] <= bounds[2]
                        or not bounds[1] <= point[1] <= bounds[3]):
                    return failed("SOURCE_SITE_OUTSIDE_REGION")
        if bounds not in self.directories:
            # Only expired completed caches can be discarded. In-flight lookups
            # keep their release/context and selected contact IDs until done.
            for key, directory in list(self.directories.items()):
                if directory.state == "READY" and 0 < directory.expires < time.time():
                    del self.directories[key]
            if len(self.directories) >= self.max_regions:
                return failed("SOURCE_REGION_CAPACITY")
            self.directories[bounds] = self.factory(bounds)
        return self.directories[bounds].handle(command)


def main():
    if sys.argv[1:] == ["--source-child"]:
        try:
            features, metadata = query_source(json.loads(sys.stdin.read(MAX_BYTES)))
            payload = {"features": features, "metadata": metadata}
        except Exception as error:
            kind = type(error).__name__
            code = error.code if isinstance(error, SourceError) else {"InterruptException": "SOURCE_QUERY_DEADLINE", "OutOfMemoryException": "SOURCE_MEMORY_LIMIT"}.get(kind, "SOURCE_QUERY_FAILED")
            payload = {"errorCode": code}
        sys.stdout.write(json.dumps(payload, separators=(",", ":")))
        return
    directory = RegionalDirectories()
    for line in sys.stdin:
        try:
            if len(line) > 500_000:
                raise ValueError("request_limit")
            response = directory.handle(json.loads(line))
        except Exception:
            response = {"id": None, "state": "FAILED", "errorCode": "INVALID_REQUEST", "results": []}
        sys.stdout.write(json.dumps(response, separators=(",", ":")) + "\n"); sys.stdout.flush()


if __name__ == "__main__":
    main()
