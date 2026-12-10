"""Bounded, repeatable reads using a versioned catalogue scanRecipe.

No HTTP implementation, source activation, database write or checkpoint commit.
The transport owns current robots/permission/DNS checks and refuses redirects;
capture must durably save exact private bytes before this reader parses them.
"""
from datetime import date, datetime, timedelta, timezone
from copy import deepcopy
from hashlib import sha256
import ipaddress
import json
import re
from urllib.parse import urlencode, urlsplit

from incremental_search import Scope


class ScanError(ValueError):
    pass


def registered_source(registry, *, region_key, source_key):
    """Read the latest version only through its explicit saved region route.

    Missing mappings/configuration stop the read; never guess another city's
    source or silently fall back to an older version after a new one appears.
    """
    if not isinstance(registry, dict) or any(not isinstance(registry.get(key), list) for key in ('regions', 'sources', 'routes', 'fieldMappings')):
        raise ScanError('SOURCE_REGISTRY_INVALID')
    regions = [row for row in registry['regions'] if row.get('key') == region_key]
    versions = [row for row in registry['sources'] if row.get('key') == source_key]
    if len(regions) != 1 or not versions or any(type(row.get('version')) is not int or row['version'] < 1 for row in versions):
        raise ScanError('SOURCE_REGISTRY_SCOPE_NOT_FOUND')
    latest = max(row['version'] for row in versions)
    selected = [row for row in versions if row['version'] == latest]
    if len(selected) != 1 or selected[0].get('kind') != 'APPLICATION':
        raise ScanError('SOURCE_REGISTRY_APPLICATION_REQUIRED')
    source = selected[0]
    if not any(route.get('regionId') == regions[0]['id'] and route.get('sourceId') == source['id'] and route.get('purpose') == 'DISCOVER' for route in registry['routes']):
        raise ScanError('SOURCE_REGISTRY_LATEST_ROUTE_REQUIRED')
    recipe = source.get('configuration', {}).get('scanRecipe')
    if not isinstance(recipe, dict):
        raise ScanError('SCAN_RECIPE_REQUIRED')
    mapped = {row.get('sourceField') for row in registry['fieldMappings'] if row.get('sourceId') == source['id']}
    if not {recipe.get('idField'), recipe.get('dateField')} <= mapped:
        raise ScanError('SOURCE_REGISTRY_CURSOR_MAPPING_REQUIRED')
    return deepcopy(source)


def _field(value):
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]{0,100}", value):
        raise ScanError('SCAN_RECIPE_FIELD_INVALID')
    return value


def _recipe(source, mode):
    if mode not in ('ACTIVE', 'REVIEW'):
        raise ScanError('SCAN_MODE_INVALID')
    if source.get('status') not in (('ACTIVE',) if mode == 'ACTIVE' else ('VERIFIED', 'ACTIVE')):
        raise ScanError('SOURCE_NOT_ACTIVE')
    if source.get('permission') not in ('PUBLIC_READ', 'APPROVED'):
        raise ScanError('SOURCE_PERMISSION_REQUIRED')
    recipe = source.get('configuration', {}).get('scanRecipe')
    if not isinstance(recipe, dict) or recipe.get('version') != 1:
        raise ScanError('SCAN_RECIPE_REQUIRED')
    if recipe.get('stream') != 'APPLICATIONS':
        raise ScanError('SIGN_SCOPE_REQUIRES_SEPARATE_PLAN')
    platform = recipe.get('platform')
    if platform not in ('SOCRATA', 'ARCGIS','HTML_TABLE') or recipe.get('dateMode') not in ('NOMINAL_ISO', 'UTC_EPOCH_MS','US_DATE_ONLY') or recipe.get('idMode') not in ('TEXT', 'INTEGER'):
        raise ScanError('SCAN_RECIPE_UNSUPPORTED')
    if 'dateSliceDays' in recipe and (type(recipe['dateSliceDays']) is not int or recipe['dateSliceDays'] != 1 or platform != 'SOCRATA' or recipe['dateMode'] != 'NOMINAL_ISO'):
        raise ScanError('SCAN_DATE_SLICE_INVALID')
    if (platform=='HTML_TABLE') != (recipe['dateMode']=='US_DATE_ONLY'):
        raise ScanError('SCAN_RECIPE_DATE_PLATFORM_MISMATCH')
    if platform=='HTML_TABLE' and (recipe.get('reportScope')!='CURRENT_OPEN_APPLICATIONS' or type(recipe.get('tableIndex')) is not int or not 0<=recipe['tableIndex']<=10):raise ScanError('SCAN_REPORT_SCOPE_REQUIRED')
    _field(recipe.get('idField')); _field(recipe.get('dateField'))
    selected = recipe.get('select')
    if not isinstance(selected, list) or not 2 <= len(selected) <= 100:
        raise ScanError('SCAN_RECIPE_SELECT_REQUIRED')
    for value in selected:
        _field(value)
    if recipe['idField'] not in selected or recipe['dateField'] not in selected:
        raise ScanError('SCAN_RECIPE_CURSOR_NOT_SELECTED')
    where = recipe.get('baseWhere', '1=1')
    # This predicate is reviewed catalogue configuration, never caller input.
    if not isinstance(where, str) or not where or len(where) > 4000 or re.search(r';|--|/\*|\*/|[\r\n]', where):
        raise ScanError('SCAN_RECIPE_PREDICATE_INVALID')
    endpoint = source.get('endpoint')
    if not isinstance(endpoint, str):
        raise ScanError('SOURCE_ENDPOINT_INVALID')
    parsed = urlsplit(endpoint)
    host = parsed.hostname or ''
    if parsed.scheme != 'https' or parsed.username or parsed.password or (parsed.query and platform!='HTML_TABLE') or parsed.fragment or parsed.port not in (None, 443) or '.' not in host or host.endswith(('.local', '.localhost', '.internal')):
        raise ScanError('SOURCE_ENDPOINT_INVALID')
    try:
        ipaddress.ip_address(host)
    except ValueError:
        pass
    else:
        raise ScanError('SOURCE_ENDPOINT_INVALID')
    if (platform == 'SOCRATA' and not re.fullmatch(r'/resource/[a-z0-9]{4}-[a-z0-9]{4}\.json', parsed.path)) or (platform == 'ARCGIS' and not re.search(r'/FeatureServer/\d+/query$', parsed.path, re.I)):
        raise ScanError('SOURCE_ENDPOINT_PLATFORM_MISMATCH')
    return recipe


def _cursor(row, recipe):
    try:
        identity = row[recipe['idField']]
        if recipe['idMode'] == 'INTEGER':
            if recipe['platform'] == 'SOCRATA' and isinstance(identity, str) and re.fullmatch(r'(?:0|[1-9][0-9]{0,18})', identity):
                identity = int(identity)
            if type(identity) is not int or not 0 <= identity <= 2**63-1:
                raise ValueError()
        elif not isinstance(identity, str) or not re.fullmatch(r'[A-Za-z0-9_.:/ -]{1,128}', identity):
            raise ValueError()
        value = row[recipe['dateField']]
        if recipe['dateMode'] == 'UTC_EPOCH_MS':
            if type(value) is not int:
                raise ValueError()
            moment = datetime.fromtimestamp(value/1000, timezone.utc).replace(tzinfo=None)
        elif recipe['dateMode']=='US_DATE_ONLY':
            if not isinstance(value,str) or not re.fullmatch(r'\d{2}/\d{2}/\d{2}',value):raise ValueError()
            month,day,year=map(int,value.split('/'));moment=datetime(2000+year,month,day)
        else:
            if not isinstance(value, str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?', value):
                raise ValueError()
            moment = datetime.fromisoformat(value)
        return moment, identity
    except (KeyError, TypeError, ValueError, OverflowError, OSError):
        raise ScanError('SOURCE_SCHEMA_DRIFT') from None


def _query(recipe, since, through, cursor, page_size):
    date_field, id_field = recipe['dateField'], recipe['idField']
    def literal(moment):
        text = moment.isoformat(timespec='milliseconds').replace('T', ' ' if recipe['platform'] == 'ARCGIS' else 'T')
        return ("TIMESTAMP " if recipe['platform'] == 'ARCGIS' else '') + "'" + text + "'"
    lower = literal(datetime.combine(since, datetime.min.time()))
    upper = literal(datetime.combine(through, datetime.min.time()))
    where = f"({recipe.get('baseWhere', '1=1')}) AND {date_field} >= {lower} AND {date_field} < {upper}"
    if cursor:
        moment, identity = cursor
        identity = str(identity) if recipe['idMode'] == 'INTEGER' else "'" + identity + "'"
        where += f" AND ({date_field} > {literal(moment)} OR ({date_field} = {literal(moment)} AND {id_field} > {identity}))"
    order = f'{date_field} asc,{id_field} asc'
    if recipe['platform'] == 'SOCRATA':
        return urlencode({'$select': ','.join(recipe['select']), '$where': where, '$order': order, '$limit': page_size})
    return urlencode({'where': where, 'outFields': ','.join(recipe['select']), 'orderByFields': order, 'resultRecordCount': page_size, 'returnGeometry': 'false', 'f': 'json'})


def scan_source(source, *, region_key, since, through, read, capture, mode='ACTIVE', page_size=100, max_pages=20):
    recipe = _recipe(source, mode)
    if type(page_size) is not int or not 1 <= page_size <= 1000 or type(max_pages) is not int or not 1 <= max_pages <= 1000 or type(since) is not date or type(through) is not date or not since < through:
        raise ScanError('SCAN_BOUNDS_INVALID')
    scope = Scope(source.get('key'), source.get('version'), region_key, 'APPLICATIONS')
    scope_key = scope.key()
    if recipe['platform']=='HTML_TABLE':
        from html_report_scan import parse_report
        url=source['endpoint'];response=read(url)
        body,status,observed=response.get('body'),response.get('status'),response.get('observedAt')
        if not isinstance(body,bytes) or len(body)>8_000_000 or not isinstance(observed,str):raise ScanError('SOURCE_RESPONSE_INVALID')
        try:
            if datetime.fromisoformat(observed.replace('Z','+00:00')).tzinfo is None:raise ValueError()
        except ValueError:raise ScanError('SOURCE_OBSERVED_TIME_INVALID') from None
        capture({'sourceKey':source['key'],'sourceVersion':source['version'],'regionKey':region_key,'scopeKey':scope_key,'since':since.isoformat(),'through':through.isoformat(),'url':url,'page':1,'observedAt':observed,'status':status,'rawHash':'sha256:'+sha256(body).hexdigest(),'body':body})
        if status!=200:raise ScanError(f'SOURCE_HTTP_{status}')
        all_rows=parse_report(body,recipe['select'],table_index=recipe['tableIndex'])
        dated=[(_cursor(row,recipe),row) for row in all_rows]
        rows=[row for cursor,row in dated if since<=cursor[0].date()<through]
        return {'scopeKey':scope_key,'recordCount':len(rows),'reportRecordCount':len(all_rows),'recordIds':[row[recipe['idField']] for row in rows],'records':rows,'allPagesComplete':True,'outcome':'COMPLETE','archiveCommitted':False,'coverageScope':recipe['reportScope']}
    rows, cursor, complete = [], None, False
    seen_ids = set()
    sliced = recipe.get('dateSliceDays') == 1
    slice_since = since
    slice_through = min(since + timedelta(days=1), through) if sliced else through
    for page in range(max_pages):
        url = source['endpoint'] + '?' + _query(recipe, slice_since, slice_through, cursor, page_size)
        response = read(url)
        body, status, observed = response.get('body'), response.get('status'), response.get('observedAt')
        if not isinstance(body, bytes) or len(body) > 8_000_000 or not isinstance(observed, str):
            raise ScanError('SOURCE_RESPONSE_INVALID')
        try:
            moment = datetime.fromisoformat(observed.replace('Z', '+00:00'))
            if moment.tzinfo is None:
                raise ValueError()
        except ValueError:
            raise ScanError('SOURCE_OBSERVED_TIME_INVALID') from None
        capture({'sourceKey': source['key'], 'sourceVersion': source['version'], 'regionKey': region_key,
                 'scopeKey': scope_key, 'since': since.isoformat(), 'through': through.isoformat(),
                 **({'sliceSince': slice_since.isoformat(), 'sliceThrough': slice_through.isoformat()} if sliced else {}),
                 'url': url, 'page': page + 1, 'observedAt': observed, 'status': status,
                 'rawHash': 'sha256:' + sha256(body).hexdigest(), 'body': body})
        if status != 200:
            raise ScanError(f'SOURCE_HTTP_{status}')
        try:
            payload = json.loads(body)
            limited = False
            if recipe['platform'] == 'SOCRATA':
                batch = payload
            else:
                if not isinstance(payload, dict) or 'error' in payload or not isinstance(payload.get('features'), list):
                    raise ValueError()
                batch = [feature['attributes'] for feature in payload['features']]
                limited = payload.get('exceededTransferLimit', False)
                if type(limited) is not bool:
                    raise ValueError()
            if not isinstance(batch, list) or len(batch) > page_size or any(not isinstance(row, dict) for row in batch) or (limited and not batch):
                raise ValueError()
        except (ValueError, KeyError, TypeError):
            raise ScanError('SOURCE_SCHEMA_DRIFT') from None
        for row in batch:
            next_cursor = _cursor(row, recipe)
            if not slice_since <= next_cursor[0].date() < slice_through:
                raise ScanError('SOURCE_WINDOW_MISMATCH')
            if cursor is not None and next_cursor <= cursor:
                raise ScanError('SOURCE_ORDER_DID_NOT_ADVANCE')
            if next_cursor[1] in seen_ids:
                raise ScanError('SOURCE_DUPLICATE_RECORD_ID')
            seen_ids.add(next_cursor[1])
            cursor = next_cursor
            rows.append(row)
        if len(batch) < page_size and not limited:
            if slice_through == through:
                complete = True
                break
            # A terminal page completes only this day. The page budget remains
            # global; later days must still finish before the scope is COMPLETE.
            slice_since = slice_through
            slice_through = min(slice_since + timedelta(days=1), through)
            cursor = None
    return {'scopeKey': scope_key, 'recordCount': len(rows), 'recordIds': [row[recipe['idField']] for row in rows],
            'records': rows, 'allPagesComplete': complete, 'outcome': 'COMPLETE' if complete else 'PARTIAL_BUDGET',
            'archiveCommitted': False}
