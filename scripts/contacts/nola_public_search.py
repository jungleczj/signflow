"""Budgeted anonymous NOLA permit search through observed public form/links.

Injected transport keeps cookies/form state in memory, disables redirects and
enforces TLS/public DNS. Only actual observed read-only Search POST is allowed.
capture receives storedBody with hidden state redacted, originalResponseHash
and storedBodyHash separately. Redacted captures are never PRIMARY_ARCHIVE
proof. No IO, credentials, guessed refs, retries, external search or publication.
"""
from datetime import datetime, timezone
from hashlib import sha256
import re
from urllib.parse import parse_qs, urljoin, urlsplit
from urllib.robotparser import RobotFileParser

from accela_public_search import _redact
from primary_application_fields import Document, Node, clean, extract_application_fields

ORIGIN = 'https://onestopapp.nola.gov'
USER_AGENT = 'SignFlowSourceResearch/1.0'


class _Stop(Exception):
    pass


def _norm(value):
    return re.sub(r'[^a-z0-9]', '', value.lower())


def _safe_url(url):
    p = urlsplit(url)
    return (p.scheme == 'https' and p.netloc == 'onestopapp.nola.gov' and not p.username
            and not p.password and not p.fragment and not p.port
            and not re.search(r'login|signin|captcha|apply|payment|delete|logout|advanced', p.path, re.I))


def _challenge(body):
    root = Document(body).root
    for node in root.walk():
        if node.tag == 'input' and node.attrs.get('type', '').lower() == 'password':
            raise _Stop('LOGIN_REQUIRED')
        if re.search(r'(?:g-recaptcha|h-captcha|cf-turnstile)', node.attrs.get('class', ''), re.I):
            raise _Stop('CAPTCHA_OBSERVED')
    if re.search(r'verify (?:you are |that you are )?(?:a )?human|access denied', root.text(), re.I):
        raise _Stop('ACCESS_CHALLENGE_OBSERVED')
    return root


def _form(body):
    root = _challenge(body)
    forms = [n for n in root.walk() if n.tag == 'form'
             and any(c.tag == 'input' and c.attrs.get('name') == 'ctl00$tbSearch' for c in n.walk())]
    if len(forms) != 1 or forms[0].attrs.get('method', '').lower() != 'post':
        raise _Stop('PUBLIC_SEARCH_FORM_NOT_OBSERVED')
    form = forms[0]
    action = urljoin(ORIGIN+'/', form.attrs.get('action', ''))
    if action != ORIGIN+'/' or not re.search(rb"__doPostBack\(['\"]ctl00\$btnSearch['\"],['\"]['\"]\)", body):
        raise _Stop('PUBLIC_SEARCH_ACTION_CHANGED')
    values = {}
    for node in form.walk():
        if node.tag == 'input' and node.attrs.get('type', '').lower() == 'hidden' and node.attrs.get('name'):
            name, value = node.attrs['name'], node.attrs.get('value', '')
            if name in values and values[name] != value:
                raise _Stop('PUBLIC_SEARCH_FORM_CONFLICT')
            values[name] = value
    return action, values


def _published_result(body, target):
    root = _challenge(body)
    links = set()
    for node in root.walk():
        if node.tag not in ('div', 'tr'):
            continue
        classes = node.attrs.get('class', '').split()
        if node.tag == 'div' and not ('os-list-card' in classes or 'card' in classes):
            continue
        if _norm(target['address']) not in _norm(node.text()):
            continue
        for link in node.walk():
            if link.tag != 'a' or 'hp-link' in link.attrs.get('class', '').split():
                continue
            url = urljoin(ORIGIN+'/Search.aspx', link.attrs.get('href', ''))
            parsed = urlsplit(url); query = parse_qs(parsed.query, keep_blank_values=True)
            if (_safe_url(url) and parsed.path == '/Redirect.aspx'
                    and query.get('ItemID') == [target['recordId']]
                    and query.get('module') == ['permits'] and query.get('view') == ['true']):
                links.add(url)
    return next(iter(links)) if len(links) == 1 else None


def _sections(root, labels):
    return [n for n in root.walk() if n.tag in ('section', 'div') and any(
        isinstance(c, Node) and c.tag in ('h3', 'h4', 'h5', 'h6') and c.text().rstrip(':').lower() in labels
        for c in n.children)]


def _role(value):
    return {'owner': 'PROPERTY_OWNER', 'property owner': 'PROPERTY_OWNER', 'tenant': 'TENANT',
            'applicant': 'APPLICANT', 'contractor': 'CONTRACTOR', 'general contractor': 'CONTRACTOR',
            'architect': 'ARCHITECT', 'designer': 'DESIGNER', 'engineer': 'ENGINEER',
            'agent': 'FILING_REPRESENTATIVE'}.get((value or '').lower(), 'PERMIT_CONTACT')


def _structured(root, body):
    subjects = []
    for section_index, section in enumerate(_sections(root, ('contacts', 'contact information', 'contractors'))):
        contractor_group = any(isinstance(n, Node) and n.tag in ('h3', 'h4', 'h5', 'h6')
                               and n.text().lower() == 'contractors' for n in section.children)
        for table_index, table in enumerate(n for n in section.walk() if n.tag == 'table'):
            headers = None
            for row_index, row in enumerate(n for n in table.walk() if n.tag == 'tr'):
                cells = [n for n in row.children if isinstance(n, Node) and n.tag in ('td', 'th')]
                if any(n.tag == 'th' for n in cells):
                    headers = [n.text().rstrip(':').lower() for n in cells]
                    continue
                if not headers or len(headers) != len(cells) or 'name' not in headers:
                    continue
                values = {key: clean(cell.text()) for key, cell in zip(headers, cells)}
                label = values.get('contact type') or values.get('role') or ('Contractors' if contractor_group else None)
                item = {'role': 'CONTRACTOR' if contractor_group else _role(label), 'sourceRoleLabel': label, 'name': values.get('name'),
                        'phone': None, 'email': None, 'buyerAuthority': 'UNKNOWN', 'reachability': 'UNKNOWN',
                        'fieldSelectors': {}, 'fieldOffsets': {}}
                for field in ('name', 'phone', 'email'):
                    value = values.get(field)
                    if not value:
                        continue
                    if field == 'phone' and not re.fullmatch(r'[+()0-9 .xX#-]{7,40}', value):
                        continue
                    if field == 'email' and not re.fullmatch(r'[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+', value):
                        continue
                    item[field] = value
                    item['fieldSelectors'][field] = f'section:Contacts[{section_index}]/table[{table_index}]/tr[{row_index}]/td[{headers.index(field)}]'
                    item['fieldOffsets'][field] = [{'start': m.start(), 'end': m.end()} for m in re.finditer(re.escape(value.encode()), body)][:8]
                if any(item.get(f) for f in ('name', 'phone', 'email')):
                    subjects.append(item)
    return subjects


def extract_nola_detail(body, *, page_url, target):
    """Original labels only; table Contacts supplement the existing extractor.

    Offsets refer to exact response bytes by originalResponseHash; selectors
    retain DOM provenance when HTML entity/whitespace projection has no literal
    byte occurrence. Neither implies saved original proof after state redaction.
    """
    root = Document(body).root
    parsed = extract_application_fields(body, page_url=page_url, kind='NOLA_PERMIT')
    subjects = parsed['subjects'] + _structured(root, body)
    surfaces, actions = [], []
    for surface, headings in (('CONTACTS', ('contacts', 'contact information')),
                              ('ATTACHMENTS', ('attachments', 'documents', 'existing documents', 'files'))):
        for section in _sections(root, headings):
            for node in section.walk():
                if surface == 'ATTACHMENTS' and node.tag == 'a' and node.attrs.get('onclick'):
                    actions.append({'surface': surface, 'actionKind': 'PUBLISHED_JAVASCRIPT_CONTROL',
                                    'fieldSelector': 'section:Existing Documents/a[onclick]', 'outcome': 'NOT_RUN'})
                if node.tag != 'a' or 'hp-link' in node.attrs.get('class', '').split():
                    continue
                href = node.attrs.get('href', '')
                url = urljoin(page_url, href)
                if href and not href.startswith(('#', 'javascript:')) and _safe_url(url):
                    entry = {'surface': surface, 'url': url, 'outcome': 'NOT_RUN'}
                    if entry not in surfaces:
                        surfaces.append(entry)
    contact_sections = _sections(root, ('contacts', 'contact information', 'contractors'))
    return {**parsed, 'subjects': subjects, 'surfaceLinks': surfaces, 'surfaceActions': actions,
            'fieldOffsetsBasis': 'ORIGINAL_RESPONSE_BYTES',
            'contactsStatus': 'READ' if contact_sections else 'NO_VISIBLE_LINKS',
            'attachmentsStatus': ('NOT_RUN' if any(x['surface'] == 'ATTACHMENTS' for x in surfaces)
                                  else 'NOT_RUN_VISIBLE_CONTROL' if actions else 'NO_VISIBLE_LINKS'),
            'needsExternalLookup': False, 'confidenceCalculated': False}


def document_script_url(body):
    """Return only the actual published public script, without executing it."""
    def nodes(node):
        yield node
        for child in node.children:
            if isinstance(child, Node):
                yield from nodes(child)
    urls = {urljoin(ORIGIN+'/', n.attrs['src']) for n in nodes(Document(body).root)
            if n.tag == 'script' and n.attrs.get('src')
            and urlsplit(urljoin(ORIGIN+'/', n.attrs['src'])).path == '/bundles/onestop'
            and _safe_url(urljoin(ORIGIN+'/', n.attrs['src']))}
    return next(iter(urls)) if len(urls) == 1 else None


def published_document_urls(body, *, script_body):
    """Resolve an observed DocRedirect control only under its published mapping.

    vDir must be explicitly '/' in the current in-memory page. A redacted or
    unknown value never selects a guessed download path. Hidden state is not
    returned or persisted; this function produces public document links only.
    """
    root = Document(body).root
    if not any(n.tag == 'input' and n.attrs.get('id') == 'vDir' and n.attrs.get('value') == '/'
               for n in root.walk()):
        return []
    try:
        script = script_body.decode('utf-8')
    except (AttributeError, UnicodeError):
        return []
    definition = re.search(r'function\s+DocRedirect\(n\)\{([^{}]{1,2000})\}', script)
    if (not definition or 'document.getElementById("vDir").value' not in definition[1]
            or 't==="/"?window.open(window.location.protocol+"//"+window.location.host+"/GetDocument.aspx?DocID="+n' not in definition[1]):
        return []
    urls = []
    for section in _sections(root, ('existing documents', 'documents', 'attachments')):
        for node in section.walk():
            match = re.fullmatch(r'DocRedirect\(([0-9]{1,12})\);?', node.attrs.get('onclick', '')) if node.tag == 'a' else None
            if match:
                url = ORIGIN+'/GetDocument.aspx?DocID='+match[1]
                if url not in urls:
                    urls.append(url)
    return urls


def read_nola_permits(targets, *, transport, capture, request_limit=24, readonly_post_authorized=False,
                      published_results=None):
    base = {'outcome': 'NOT_RUN', 'requests': 0, 'targets': [], 'archiveCommitted': False,
            'sourceActivated': False, 'checkpointsAdvanced': 0, 'needsExternalLookup': False}
    if readonly_post_authorized is not True:
        return {**base, 'reason': 'EXPLICIT_READONLY_SEARCH_AUTHORIZATION_REQUIRED'}
    if type(request_limit) is not int or not 1 <= request_limit <= 24:
        raise ValueError('NOLA_REQUEST_BUDGET_INVALID')
    if not isinstance(targets, list) or not 1 <= len(targets) <= 3:
        raise ValueError('NOLA_TARGETS_INVALID')
    for t in targets:
        if (not isinstance(t, dict) or not isinstance(t.get('recordId'), str) or not re.fullmatch(r'[0-9]{1,12}', t['recordId'])
                or not isinstance(t.get('permitNumber'), str) or not re.fullmatch(r'[A-Za-z0-9-]{4,50}', t['permitNumber'])
                or not isinstance(t.get('address'), str) or not _norm(t['address'])):
            raise ValueError('NOLA_TARGET_BINDING_INVALID')
    if published_results is not None:
        if not isinstance(published_results, list) or len(published_results) != len(targets):
            raise ValueError('NOLA_SAVED_SEARCH_CAPTURE_INVALID')
        for target, saved in zip(targets, published_results):
            if (not isinstance(saved, dict) or saved.get('recordId') != target['recordId']
                    or not isinstance(saved.get('body'), bytes) or len(saved['body']) > 4_000_000
                    or saved.get('storedBodyHash') != 'sha256:'+sha256(saved['body']).hexdigest()
                    or not isinstance(saved.get('originalResponseHash'), str)
                    or not re.fullmatch(r'sha256:[a-f0-9]{64}', saved['originalResponseHash'])
                    or saved.get('url') != ORIGIN+'/Search.aspx' or type(saved.get('status')) is not int
                    or saved['status'] != 200):
                raise ValueError('NOLA_SAVED_SEARCH_CAPTURE_INVALID')
    results = [{**t, 'outcome': 'NOT_RUN', 'detailsStatus': 'NOT_RUN', 'contactsStatus': 'NOT_RUN',
                'attachmentsStatus': 'NOT_RUN'} for t in targets]
    count = 0; robots = None

    def read(method, url, *, form=None, kind='PAGE'):
        nonlocal count, robots
        if count >= request_limit:
            raise _Stop('REQUEST_BUDGET')
        if not _safe_url(url):
            raise _Stop('PUBLIC_URL_BOUNDARY')
        if kind != 'ROBOTS' and (robots is None or not robots.can_fetch(USER_AGENT, url)):
            raise _Stop('ROBOTS_DISALLOWED')
        count += 1
        try:
            response = transport(method, url, form=form, follow_redirects=False, timeout_seconds=25, max_bytes=4_000_000)
        except OSError as error:
            raise _Stop('TRANSPORT_'+type(error).__name__) from None
        body = response.get('body'); status = response.get('status'); observed = response.get('observedAt')
        if not isinstance(body, bytes) or len(body) > 4_000_000 or type(status) is not int or response.get('url') != url:
            raise ValueError('NOLA_RESPONSE_INVALID')
        try:
            moment = datetime.fromisoformat(observed.replace('Z', '+00:00'))
            if moment.tzinfo is None or moment.utcoffset().total_seconds() != 0 or moment > datetime.now(timezone.utc):
                raise ValueError()
        except (AttributeError, TypeError, ValueError):
            raise ValueError('NOLA_RESPONSE_UTC_INVALID') from None
        stored = _redact(body) if b'<input' in body.lower() else body
        envelope = {'url': url, 'method': method, 'kind': kind, 'status': status, 'observedAt': observed,
                    'storedBody': stored, 'storedBodyHash': 'sha256:'+sha256(stored).hexdigest(),
                    'originalResponseHash': 'sha256:'+sha256(body).hexdigest(),
                    'redactedHash': 'sha256:'+sha256(stored).hexdigest(),
                    'originalBytesPersisted': stored == body, 'rawProofReady': kind == 'DETAIL' and status == 200 and stored == body}
        receipt = capture(envelope)
        if not isinstance(receipt, dict) or receipt.get('captureCommitted') is not True or receipt.get('storedBodyHash') != envelope['storedBodyHash']:
            raise ValueError('NOLA_CAPTURE_UNCONFIRMED')
        if kind == 'ROBOTS':
            if status not in (200, 404):
                raise _Stop('ROBOTS_HTTP_'+str(status))
            robots = RobotFileParser(); robots.parse(body.decode('utf-8', 'replace').splitlines() if status == 200 else ['User-agent: *', 'Disallow:'])
        elif status not in (200, 301, 302, 303):
            raise _Stop('HTTP_'+str(status))
        if status == 200 and not body.startswith(b'%PDF') and kind != 'ROBOTS':
            _challenge(body)
        return response, envelope

    def redirect(response, path):
        location = next((v for k, v in response.get('headers', {}).items() if k.lower() == 'location'), '')
        target = urljoin(response['url'], location)
        if response['status'] not in (301, 302, 303) or not _safe_url(target) or urlsplit(target).path != path:
            raise _Stop('PUBLIC_REDIRECT_BOUNDARY')
        return target

    try:
        read('GET', ORIGIN+'/robots.txt', kind='ROBOTS')
        for target_index, (target, result) in enumerate(zip(targets, results)):
            if published_results is None:
                home, _ = read('GET', ORIGIN+'/')
                action, form = _form(home['body'])
                form.update({'__EVENTTARGET': 'ctl00$btnSearch', '__EVENTARGUMENT': '', 'ctl00$tbSearch': target['permitNumber']})
                search, _ = read('POST', action, form=form)
                search_url = redirect(search, '/Search.aspx')
                result_page, result_proof = read('GET', search_url)
            else:
                result_page = published_results[target_index]
                result_proof = result_page
            link = _published_result(result_page['body'], target)
            if not link:
                result['outcome'] = 'RECORD_BINDING_NOT_PROVEN'
                continue
            hop, _ = read('GET', link)
            detail_url = redirect(hop, '/PrmtView.aspx')
            detail, proof = read('GET', detail_url, kind='DETAIL')
            root = Document(detail['body']).root
            reference = parse_qs(urlsplit(detail_url).query).get('ref', [])
            if (len(reference) != 1 or not any(n.tag in ('h3', 'h4', 'h5') and n.text() == reference[0] for n in root.walk())
                    or _norm(target['address']) not in _norm(root.text())
                    or target.get('unit') and _norm(target['unit']) not in _norm(root.text())):
                result['outcome'] = 'DETAIL_BINDING_NOT_PROVEN'
                continue
            parsed = extract_nola_detail(detail['body'], page_url=detail_url, target=target)
            parsed.update(rawProofReady=proof['rawProofReady'], originalResponseHash=proof['originalResponseHash'],
                          storedBodyHash=proof['storedBodyHash'], pageUrl=detail_url, observedAt=proof['observedAt'])
            result.update(outcome='DETAIL_READ', detailsStatus='READ', contactsStatus=parsed['contactsStatus'],
                          attachmentsStatus=parsed['attachmentsStatus'], primaryExtraction=parsed,
                          binding={'searchInputPermitExact': True, 'publishedItemIdExact': True,
                                   'resultSiteExact': True, 'detailPublishedRefExact': True, 'detailSiteExact': True,
                                   'searchResultStoredHash': result_proof['storedBodyHash']})
        # Finish base details first. Supplemental reads cannot consume another
        # target's search budget. Only actual same-origin, section-scoped links.
        for result in results:
            for link in result.get('primaryExtraction', {}).get('surfaceLinks', []):
                answer, proof = read('GET', link['url'], kind=link['surface'])
                if answer['status'] != 200:
                    raise _Stop('SURFACE_REDIRECT_NOT_FOLLOWED')
                link.update(outcome='READ', originalResponseHash=proof['originalResponseHash'], rawProofReady=False)
                if answer['body'].startswith(b'%PDF'):
                    result['attachmentsStatus'] = 'READ_UNPARSED_DOCUMENT'
                else:
                    extra = _structured(Document(answer['body']).root, answer['body'])
                    result['primaryExtraction']['subjects'].extend(extra)
                    result['contactsStatus' if link['surface'] == 'CONTACTS' else 'attachmentsStatus'] = 'READ'
        complete = all(r['outcome'] == 'DETAIL_READ' for r in results)
        return {**base, 'outcome': 'DETAIL_BATCH_READ' if complete else 'DETAIL_BATCH_INCOMPLETE',
                'requests': count, 'targets': results}
    except _Stop as error:
        return {**base, 'outcome': 'STOPPED', 'reason': str(error), 'requests': count, 'targets': results}
