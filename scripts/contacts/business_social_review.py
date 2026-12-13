"""Offline review of a verified public business line's official website.

The caller supplies an approved business candidate, its identity and phone
evidence hashes, and that merchant's immutable first-party pages. This is
evidence review only. It does not query phone numbers, open profiles, authorize
contact, or promote any channel. Results contain no contact values or URLs.
"""
from datetime import datetime, timedelta
from hashlib import sha256
import json
import re
from urllib.parse import parse_qs, urlsplit

from dynamic_source_registry import _latest_sources, _snapshot
from saved_channel_discovery import PublishedAnchors


class _Page(PublishedAnchors):
    def __init__(self):
        super().__init__()
        self.text = []

    def handle_data(self, value):
        if not self.stack or not self.stack[-1][1]:
            self.text.append(value)


def _line(value):
    digits = re.sub(r'[ ()+.\-]', '', str(value))
    if re.fullmatch(r'1?[2-9][0-9]{2}[2-9][0-9]{6}', digits):
        return '1' + digits[-10:]
    return None


def _published(page, phone):
    body = page['raw'].decode('utf-8')
    parser = _Page()
    if page['kind'] == 'locator':
        rows = [row for row in json.loads(body) if _line(row.get('phone')) == phone]
        if len(rows) != 1:
            raise ValueError('LOCATOR_PHONE_AMBIGUOUS')
        # Inspect only the bound row, never the other stores in the response.
        row = rows[0]
        parser.feed(str(row.get('description') or ''))
        parser.hrefs.extend(str(row.get(key) or '') for key in ('url', 'whatsapp', 'linkedin'))
    elif page['kind'] == 'html':
        parser.feed(body)
    else:
        raise ValueError('UNSUPPORTED_MERCHANT_PAGE')
    parser.close()
    text = ' '.join(parser.text)
    numbers = {_line(value) for value in re.findall(
        r'\bWhatsApp(?: Business)?\s*[:\-]?\s*((?:\+?1[ .-]?)?\(?[0-9]{3}\)?[ .-]?[0-9]{3}[ .-]?[0-9]{4})(?![0-9])',
        text, re.I)}
    companies = set()
    for href in parser.hrefs:
        if re.search(r'[\x00-\x20\\]', href):
            continue
        url = urlsplit(href)
        if url.scheme != 'https' or url.username is not None or url.port not in (None, 443):
            continue
        if url.hostname == 'wa.me' and re.fullmatch(r'/[0-9]+/?', url.path):
            digits = url.path.strip('/')
            numbers.add(_line(digits) if len(digits) == 11 else None)
        elif url.hostname == 'wa.me' and re.fullmatch(r'/message/[A-Za-z0-9_-]+/?', url.path):
            numbers.add(None)
        elif url.hostname == 'api.whatsapp.com' and url.path.rstrip('/') == '/send':
            values = parse_qs(url.query, keep_blank_values=True).get('phone', [])
            digits = values[0].strip().removeprefix('+') if len(values) == 1 else ''
            numbers.add(_line(digits) if re.fullmatch(r'1[0-9]{10}', digits) else None)
        elif url.hostname in ('linkedin.com', 'www.linkedin.com') and re.fullmatch(
                r'/(?:company|showcase)/[a-zA-Z0-9_-]+/?', url.path):
            companies.add(url.path.rstrip('/').casefold())
    return numbers, companies


def review_business_pages(registry, business, pages):
    """Return a redacted receipt. NOT_PUBLISHED applies only to checked bytes."""
    latest = _latest_sources(_snapshot(registry))
    source = latest.get(business.get('sourceKey'))
    result = dict(rule='business-social-review-v1', status='NOT_RUN', whatsapp='NOT_RUN',
                  linkedinCompany='NOT_RUN', linkedinPersonRole='UNKNOWN',
                  phoneOwnershipByIndividual='UNKNOWN', reachability='UNKNOWN',
                  buyerAuthority='UNKNOWN', directPlatformCheck='NOT_RUN', platformRequests=0,
                  reviewedPages=0)
    if (not source or source.get('permission') not in ('PUBLIC_READ', 'APPROVED')
            or source.get('status') not in ('DISCOVERED', 'VERIFIED', 'ACTIVE')
            or source.get('sampleReadable') is not True or source.get('kind') != 'CONTACT'
            or (source.get('channelKey') or '').lower().replace('_', '-') != 'merchant-website'):
        return dict(result, status='NOT_ALLOWED')
    phone = _line(business.get('phone'))
    if (not phone or not business.get('leadKey') or business.get('candidateKind') != 'BUSINESS_CHANNEL'
            or business.get('channel') != 'PHONE' or business.get('identityStatus') != 'VERIFIED'
            or business.get('permission') != 'PUBLIC_BUSINESS' or business.get('suppression') != 'CLEAR'
            or business.get('sourceVersion') != source['version'] or not 0 < len(pages) <= 100):
        return result
    hashes, records, numbers, companies = set(), set(), set(), set()
    try:
        for page in pages:
            url = urlsplit(page['url'])
            observed = datetime.fromisoformat(page['observedAt'].replace('Z', '+00:00'))
            if (not page['recordId'] or page['recordId'] in records
                    or any(page[k] != business[k] for k in ('sourceKey', 'sourceVersion', 'leadKey'))
                    or page['permission'] not in ('PUBLIC_READ', 'APPROVED')
                    or observed.utcoffset() != timedelta(0)
                    or url.scheme != 'https' or not url.hostname or url.username is not None
                    or url.port not in (None, 443) or url.hostname != urlsplit(source['url']).hostname
                    or not 0 < len(page['raw']) <= 8_000_000
                    or page['rawHash'] != 'sha256:' + sha256(page['raw']).hexdigest()):
                return dict(result, status='UNAVAILABLE')
            records.add(page['recordId'])
            hashes.add(page['rawHash'])
        if not {business['identityHash'], business['phoneHash']} <= hashes:
            return result
        for page in pages:
            published, links = _published(page, phone)
            numbers.update(published)
            companies.update(links)
    except (ValueError, KeyError, TypeError, AttributeError, RecursionError):
        return dict(result, status='UNAVAILABLE')

    whatsapp = 'NOT_PUBLISHED_IN_SOURCE'
    if len(numbers) > 1:
        whatsapp = 'CONFLICT'
    elif None in numbers:
        whatsapp = 'PUBLISHED_NUMBER_UNASSESSED'
    elif numbers:
        whatsapp = 'PUBLISHED_SAME_NUMBER' if phone in numbers else 'PUBLISHED_DIFFERENT_NUMBER'
    linkedin = 'NOT_PUBLISHED_IN_SOURCE'
    if companies:
        linkedin = 'PUBLISHED_COMPANY_LINK' if len(companies) == 1 else 'CONFLICT'
    return dict(result, status='REVIEWED', reviewedPages=len(records), whatsapp=whatsapp,
                linkedinCompany=linkedin)
