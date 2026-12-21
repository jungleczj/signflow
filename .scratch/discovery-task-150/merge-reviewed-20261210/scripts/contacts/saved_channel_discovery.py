"""Derive channel proposals from captured pages, not a hard-coded shop list.

No HTTP requests and no contact certification. Only actual anchor links from
permitted immutable source bytes can be proposed; dynamic_source_registry owns
candidate/version/permission gates. AI discoveries use that same registry port.
"""
from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path
import re
from urllib.parse import urljoin, urlsplit

from dynamic_source_registry import canonical_url, _positive_id, _snapshot


_VOID_TAGS = frozenset(('area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
                        'link', 'meta', 'param', 'source', 'track', 'wbr'))
_INERT_TAGS = frozenset(('script', 'style', 'template', 'noscript'))
_HIDDEN_STYLE = re.compile(r'(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse))\s*(?:!important)?\s*(?:;|$)', re.I)


class PublishedAnchors(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.hrefs = []
        self.stack = []

    def _start(self, tag, attrs):
        attrs = dict(attrs)
        hidden = (bool(self.stack and self.stack[-1][1]) or 'hidden' in attrs
                  or 'inert' in attrs or str(attrs.get('aria-hidden', '')).lower() == 'true'
                  or tag in _INERT_TAGS or bool(_HIDDEN_STYLE.search(attrs.get('style') or '')))
        if tag == 'a' and not hidden and 'download' not in attrs and attrs.get('href'):
            if len(self.hrefs) >= 2000:
                raise ValueError('SAVED_PAGE_ANCHOR_LIMIT')
            self.hrefs.append(attrs['href'])
        if tag not in _VOID_TAGS:
            if len(self.stack) >= 512:
                raise ValueError('SAVED_PAGE_NESTING_LIMIT')
            self.stack.append((tag, hidden))

    def handle_starttag(self, tag, attrs):
        self._start(tag, attrs)

    def handle_startendtag(self, tag, attrs):
        # In HTML the slash does not close a non-void container. Treating
        # <template/> or <div hidden/> as closed would expose hidden anchors.
        self._start(tag, attrs)

    def handle_endtag(self, tag):
        # Unknown closers must never pop a hidden parent. A malformed outer
        # closer cannot escape a template/script boundary either.
        for index in range(len(self.stack) - 1, -1, -1):
            current = self.stack[index][0]
            if current == tag:
                del self.stack[index:]
                return
            if current in _INERT_TAGS:
                return


def discoveries_from_saved_pages(registry, pages):
    """Exact archived bytes + exact search evidence -> candidate proposals.

    Each manifest page requires sourceKey/sourceVersion/recordId/rawPath. A
    source-only search is insufficient; its evidenceRecordId must equal the
    exact immutable record, source version and existing lead/region. No network
    request, source activation, contact certification or guessed URL occurs.
    """
    registry = _snapshot(registry)
    if not isinstance(pages, list) or len(pages) > 100:
        raise ValueError('SAVED_PAGE_BATCH_LIMIT')
    latest = {}
    versions = {}
    for source in registry['sources']:
        versions[(source['key'], source['version'])] = source
        if source['key'] not in latest or source['version'] > latest[source['key']]['version']:
            latest[source['key']] = source
    records = {row['id']: row for row in registry.get('records', [])}
    leads = {row['id']: row for row in registry.get('leads', [])}
    regions = {row['id']: row for row in registry['regions']}
    result, seen = [], set()
    for page in pages:
        if not isinstance(page, dict) or not all(page.get(key) for key in ('sourceKey', 'sourceVersion', 'recordId', 'rawPath')):
            raise ValueError('SAVED_PAGE_MANIFEST_INVALID')
        source = versions.get((page['sourceKey'], _positive_id(page['sourceVersion'])))
        current = latest.get(page['sourceKey'])
        if (not source or source.get('permission') not in ('PUBLIC_READ', 'APPROVED')
                or source.get('status') in ('PAUSED', 'REJECTED')):
            raise ValueError('SAVED_PAGE_SOURCE_NOT_PERMITTED')
        if not current or current.get('permission') not in ('PUBLIC_READ', 'APPROVED') or current.get('status') in ('PAUSED', 'REJECTED'):
            raise ValueError('SAVED_PAGE_SOURCE_RESTRICTED')
        record = records.get(_positive_id(page['recordId']))
        if not record or record['sourceId'] != source['id']:
            raise ValueError('SAVED_PAGE_RECORD_SOURCE_MISMATCH')
        if record.get('permission') not in ('PUBLIC_READ', 'APPROVED'):
            raise ValueError('SAVED_PAGE_RECORD_PERMISSION_REQUIRED')
        with Path(page['rawPath']).open('rb') as stream:
            raw = stream.read(1_000_001)
        if len(raw) > 1_000_000:
            raise ValueError('SAVED_PAGE_SIZE_LIMIT')
        digest = 'sha256:' + sha256(raw).hexdigest()
        if digest != record['rawHash']:
            raise ValueError('SAVED_PAGE_RAW_HASH_MISMATCH')
        base_url = canonical_url(record['url'])
        contexts = [search for search in registry.get('searches', [])
                    if search.get('sourceId') == source['id']
                    and search.get('evidenceRecordId') == record['id']
                    and search.get('leadId') in leads
                    and leads[search['leadId']].get('regionId') in regions
                    and search.get('outcome') in ('FOUND', 'AMBIGUOUS', 'NOT_FOUND')]
        parser = PublishedAnchors()
        parser.feed(raw.decode('utf-8', errors='replace'))
        parser.close()
        for href in parser.hrefs:
            try:
                url = canonical_url(urljoin(base_url, href))
            except ValueError:
                continue
            host = urlsplit(url).hostname
            # Platform roots come from the evolving DB catalogue. A recognized
            # host is only a pending-research link, possibly a post or another
            # branch. It establishes no local profile, contact or person claim.
            parents = [candidate for candidate in latest.values()
                       if candidate.get('channelKey') and candidate['kind'] == 'CONTACT'
                       and urlsplit(candidate['url']).hostname == host and candidate['key'] != source['key']
                       and candidate.get('permission') != 'NOT_ALLOWED'
                       and candidate.get('status') not in ('PAUSED', 'REJECTED')]
            if not parents:
                continue
            parent = sorted(parents, key=lambda candidate: candidate['key'])[0]
            for context in contexts:
                lead = leads[context['leadId']]
                region = regions[lead['regionId']]
                key = (url, lead['id'], parent['key'], record['id'])
                if key in seen:
                    continue
                seen.add(key)
                result.append({'entryUrl': url, 'channelKey': parent['channelKey'], 'sourceKind': 'CONTACT',
                               'providerPlatform': parent['platform'], 'regionKey': region['key'], 'leadId': lead['id'],
                               'parentSourceKey': parent['key'], 'scope': 'MERCHANT_EVIDENCE', 'discoveredBy': 'SAVED_SOURCE',
                               'discoveryRecordId': record['id'], 'rawHash': digest,
                               'accessMethod': 'PUBLISHED_LINK_PENDING_REVIEW', 'originalPublisherSourceKey': source['key']})
                if len(result) > 100:
                    raise ValueError('DISCOVERED_CHANNEL_BATCH_LIMIT')
    return result
