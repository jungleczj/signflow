"""Bounded review of Raleigh's separate sign feed, not contact harvesting.

Twelve new requests total for this distinct typed-sign review. Reuses old
robots observations without retrying their 403. UNKNOWN remains UNKNOWN;
no permission/publication approval is inferred from API access. No cloud write.
"""
from pathlib import Path
import datetime as dt
import hashlib
import json
import os
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import certifi

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'private/discovery-contact-review-20261205/task150-raleigh-sign-review'
OUT.mkdir(mode=0o700, exist_ok=True)
MAN = OUT / 'requests.json'
BASE = 'https://services.arcgis.com/v400IkDOw1ad7Yad/ArcGIS/rest/services/'
SERVICE = BASE + 'Permits_Other_Than_Buildings/FeatureServer'
ITEMS = 'https://www.arcgis.com/sharing/rest/'
CTX = ssl.create_default_context(cafile=certifi.where())

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def fetch(name, url):
    rows = json.loads(MAN.read_text()) if MAN.exists() else []
    old = next((r for r in rows if r['name'] == name), None)
    if old:
        raw = (OUT / (name + '.response')).read_bytes() if old.get('bytes') else b''
        assert hashlib.sha256(raw).hexdigest() == old['sha256']
        return raw if old.get('status') == 200 and not old.get('tooLarge') else None
    assert len(rows) < 12, 'Typed-sign review request budget exhausted'
    assert url.startswith(SERVICE + '/') or url.startswith(ITEMS + 'content/items/')
    if any(r.get('status') in (401, 403, 429) for r in rows):
        raise RuntimeError('Stop after access/rate response; no alternate path')
    entry = {'name': name, 'url': url, 'observedAt': dt.datetime.now(dt.timezone.utc).isoformat(),
             'permission': 'REVIEW_REQUIRED', 'robots': 'REUSED_UNKNOWN_403_NOT_RETRIED'}
    time.sleep(1.2)
    raw = b''
    try:
        request = urllib.request.Request(url, headers={'User-Agent': 'SignFlow-public-source-review/1.0', 'Accept': 'application/json'})
        opener = urllib.request.build_opener(NoRedirect(), urllib.request.HTTPSHandler(context=CTX))
        with opener.open(request, timeout=25) as response:
            entry['status'] = response.status
            raw = response.read(2_000_001)
    except urllib.error.HTTPError as error:
        entry['status'] = error.code
        raw = error.read(100_001)
    except Exception as error:
        entry['errorType'] = type(error).__name__
    entry.update(bytes=len(raw), sha256=hashlib.sha256(raw).hexdigest(), tooLarge=len(raw) > 2_000_000)
    if raw:
        with os.fdopen(os.open(OUT / (name + '.response'), os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as f:
            f.write(raw)
    rows.append(entry)
    if not MAN.exists():
        os.close(os.open(MAN, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600))
    MAN.write_text(json.dumps(rows, indent=2) + '\n')
    print(json.dumps({k: entry.get(k) for k in ('name', 'status', 'bytes', 'errorType', 'tooLarge')}), flush=True)
    return raw if entry.get('status') == 200 and not entry['tooLarge'] else None

if __name__ == '__main__':
    layer = fetch('sign-layer', SERVICE + '/0?f=pjson')
    if layer:
        item = json.loads(layer).get('serviceItemId')
        if isinstance(item, str) and len(item) == 32 and item.isalnum():
            fetch('sign-official-item', ITEMS + 'content/items/' + item + '?f=pjson')
    if len(sys.argv) > 1 and sys.argv[1] == 'type-stats':
        params = {'f': 'json', 'where': '1=1', 'groupByFieldsForStatistics': 'permittypemapped',
                  'outStatistics': json.dumps([{'statisticType': 'count', 'onStatisticField': 'OBJECTID', 'outStatisticFieldName': 'record_count'}]),
                  'returnGeometry': 'false', 'resultRecordCount': '100'}
        fetch('typed-feed-types', SERVICE + '/0/query?' + urllib.parse.urlencode(params))
    if len(sys.argv) > 1 and sys.argv[1] == 'sign-stats':
        typed = "(upper(permittype) LIKE '%SIGN%' OR upper(workclass) LIKE '%SIGN%')"
        params = {'f': 'json', 'where': typed,
                  'groupByFieldsForStatistics': 'permittype,workclass,statuscurrentmapped',
                  'outStatistics': json.dumps([{'statisticType': 'count', 'onStatisticField': 'OBJECTID', 'outStatisticFieldName': 'record_count'}]),
                  'returnGeometry': 'false', 'resultRecordCount': '100'}
        fetch('typed-sign-classes', SERVICE + '/0/query?' + urllib.parse.urlencode(params))
        for name, where in [('typed-sign-unissued-count', typed + ' AND issueddate IS NULL'),
                            ('two-parcel-sign-count', typed + " AND pin IN ('1725264453','1716345505')")]:
            params = {'f': 'json', 'where': where, 'returnCountOnly': 'true'}
            fetch(name, SERVICE + '/0/query?' + urllib.parse.urlencode(params))
    if len(sys.argv) > 1 and sys.argv[1] == 'two-parcel-records':
        count_raw = fetch('two-parcel-sign-count', SERVICE + '/0/query?' + urllib.parse.urlencode({
            'f': 'json', 'where': "(upper(permittype) LIKE '%SIGN%' OR upper(workclass) LIKE '%SIGN%') AND pin IN ('1725264453','1716345505')", 'returnCountOnly': 'true'}))
        assert count_raw and 0 <= json.loads(count_raw)['count'] < 100
        params = {'f': 'json',
                  'where': "(upper(permittype) LIKE '%SIGN%' OR upper(workclass) LIKE '%SIGN%') AND pin IN ('1725264453','1716345505')",
                  'outFields': 'OBJECTID,permitnum,permittype,workclass,statuscurrent,statuscurrentmapped,issueddate,description,proposedworkdescription,originaladdress1,originaladdress2,originalcity,originalzip,pin,recordupdatedate',
                  'returnGeometry': 'false', 'resultRecordCount': '100', 'orderByFields': 'OBJECTID'}
        fetch('two-parcel-sign-records', SERVICE + '/0/query?' + urllib.parse.urlencode(params))
