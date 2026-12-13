"""Role-preserving primary document extraction. No IO, scoring or publication.

Only explicit published fields are extracted. The caller must bind document
identity/address/unit to the application and archive the exact bytes first.
"""
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit
import re

RULE = 'primary-application-fields-v1'
EMPTY = {'', '-', 'none', 'null', 'n/a', 'na', 'unknown', 'not provided', 'tbd'}
VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'}


class Node:
    def __init__(self, tag, attrs=()):
        self.tag, self.attrs, self.children = tag, dict(attrs), []

    def visible(self):
        return (self.tag not in ('script', 'style', 'template', 'noscript')
                and 'hidden' not in self.attrs and self.attrs.get('aria-hidden') != 'true'
                and not re.search(r'display\s*:\s*none|visibility\s*:\s*hidden', self.attrs.get('style', ''), re.I))

    def text(self):
        if not self.visible():
            return ''
        return ' '.join(' '.join(c if isinstance(c, str) else c.text() for c in self.children).split())

    def walk(self):
        if self.visible():
            yield self
            for child in self.children:
                if isinstance(child, Node):
                    yield from child.walk()


class Document(HTMLParser):
    def __init__(self, body):
        super().__init__(convert_charrefs=True)
        if not isinstance(body, bytes) or len(body) > 4_000_000:
            raise ValueError('PRIMARY_BODY_LIMIT')
        self.root = Node('root'); self.stack = [self.root]; self.count = 0
        try:
            self.feed(body.decode('utf-8-sig')); self.close()
        except UnicodeError:
            raise ValueError('PRIMARY_ENCODING_INVALID') from None

    def handle_starttag(self, tag, attrs):
        self.count += 1
        if self.count > 50000 or len(self.stack) > 100:
            raise ValueError('PRIMARY_STRUCTURE_LIMIT')
        node = Node(tag, attrs); self.stack[-1].children.append(node)
        if tag not in VOID:
            self.stack.append(node)

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                self.stack = self.stack[:i]; break

    def handle_data(self, data):
        self.stack[-1].children.append(data)


def clean(value):
    value = ' '.join(value.split()).strip()
    return None if value.lower() in EMPTY else value


def fields(node):
    result = {}

    def put(label, value):
        label = label.rstrip(':').strip().lower(); value = clean(value)
        if label in result and result[label] != value:
            raise ValueError('PRIMARY_FIELD_CONFLICT')
        result[label] = value

    flat = list(node.walk())
    for i, current in enumerate(flat):
        if current.tag == 'dt':
            following = next((n for n in flat[i+1:] if n.tag in ('dt', 'dd')), None)
            if following is not None and following.tag == 'dd':
                put(current.text(), following.text())
        if current.tag == 'tr':
            cells = [n for n in current.children if isinstance(n, Node) and n.tag in ('td', 'th') and n.visible()]
            if len(cells) == 2:
                put(cells[0].text(), cells[1].text())
    return result


def subject(values, role, prefix, mapping):
    result = {'role': role, 'name': None, 'phone': None, 'email': None,
              'buyerAuthority': 'UNKNOWN', 'reachability': 'UNKNOWN', 'fieldSelectors': {}}
    for output, label in mapping.items():
        value = values.get(label.lower())
        if value is None:
            continue
        if output == 'phone' and (not re.fullmatch(r'[+()0-9 .xX#-]{7,40}', value) or not 7 <= len(re.sub(r'\D', '', value)) <= 18):
            continue
        if output == 'email' and not re.fullmatch(r'[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+', value):
            continue
        result[output] = value; result['fieldSelectors'][output] = prefix + label
    return result if any(result[k] for k in ('name', 'phone', 'email')) else None


def attachment_links(root, page_url):
    result = []
    for node in root.walk():
        if node.tag != 'a':
            continue
        href = node.attrs.get('href', ''); label = node.text()
        target = urljoin(page_url, href); parts = urlsplit(target)
        if (parts.scheme != 'https' or parts.netloc != urlsplit(page_url).netloc or parts.username or parts.password
                or re.search(r'login|signin|apply|payment|delete|logout', parts.path, re.I)
                or not re.search(r'attachment|document|\.pdf(?:$|\?)', label + ' ' + target, re.I)):
            continue
        item = {'url': target, 'label': label}
        if item not in result:
            result.append(item)
    return result[:40]


def fargo_detail_link(body, project_id):
    if not isinstance(project_id, str) or not re.fullmatch(r'\d{4}-\d{4}-[A-Z]+', project_id):
        raise ValueError('PRIMARY_APPLICATION_ID_INVALID')
    urls = set()
    for node in Document(body).root.walk():
        if node.tag != 'a' or node.text().strip() != project_id:
            continue
        target = urljoin('https://permits.fargond.gov/', node.attrs.get('href', ''))
        parsed = urlsplit(target)
        if parsed.scheme == 'https' and parsed.netloc == 'permits.fargond.gov' and parsed.path == '/PrmtView.aspx' and re.fullmatch(r'ref=[A-Za-z0-9]+',parsed.query):
            urls.add(target)
    if len(urls) != 1:
        raise ValueError('PRIMARY_PUBLISHED_LINK_NOT_UNIQUE')
    return urls.pop()


def extract_application_fields(body, *, page_url, kind):
    url = urlsplit(page_url)
    valid = {
        'TDLR_TABS': url.netloc == 'www.tdlr.texas.gov' and bool(re.fullmatch(r'/TABS/Projects/TABS\d{10}', url.path)),
        'FARGO_PERMIT': url.netloc == 'permits.fargond.gov' and url.path == '/PrmtView.aspx',
        'NOLA_PERMIT': url.netloc == 'onestopapp.nola.gov' and url.path == '/PrmtView.aspx',
        'NOLA_LICENSE': url.netloc == 'onestopapp.nola.gov' and url.path == '/LicView.aspx',
    }
    if url.scheme != 'https' or url.username or url.password or url.port or not valid.get(kind):
        raise ValueError('PRIMARY_SOURCE_URL_INVALID')
    root = Document(body).root; subjects = []
    if kind == 'TDLR_TABS':
        groups = [('tenant', 'TENANT', {'name':'Tenant Name','phone':'Tenant Phone','email':'Tenant Email'}),
                  ('owner', 'PROPERTY_OWNER', {'name':'Owner Name','phone':'Owner Phone','email':'Owner Email'}),
                  ('contact', 'APPLICANT', {'name':'Contact Name','phone':'Contact Phone','email':'Contact Email'}),
                  ('ras', 'RAS', {'name':'RAS Name','phone':'RAS Phone','email':'RAS Email'}),
                  ('designer', 'DESIGNER', {'name':'Design Firm Name','phone':'Design Firm Phone','email':'Design Firm Email'})]
        for suffix, role, mapping in groups:
            for node in root.walk():
                if 'project-details-' + suffix in node.attrs.get('class', '').split():
                    found = subject(fields(node), role, 'div.project-details-' + suffix + ' dt:', mapping)
                    if found and found not in subjects:
                        subjects.append(found)
    else:
        tables = [n for n in root.walk() if n.tag == 'table']
        values = fields(tables[0]) if tables else fields(root)
        if kind == 'FARGO_PERMIT':
            label = (values.get('contact type') or '').lower()
            role = {'gc':'CONTRACTOR','contractor':'CONTRACTOR','owner':'PROPERTY_OWNER','tenant':'TENANT',
                    'applicant':'APPLICANT','architect':'ARCHITECT'}.get(label, 'OTHER')
            found = subject(values, role, 'table[0] td:', {'name':'Contact Name','businessName':'Business Associated With',
                                                        'phone':'Contact Phone Number','email':'Contact Email'})
            if found:
                found['sourceRoleLabel'] = values.get('contact type'); subjects.append(found)
        elif kind == 'NOLA_LICENSE':
            found = subject(values, 'BUSINESS_SUBJECT', 'table[0] td:', {'name':'Legal Entity','businessName':'Business Trade Name'})
            if found:
                subjects.append(found)
        else:
            description = values.get('description') or ''
            location = 'table[0] td:Description/'
            for node in root.walk():
                if node.tag == 'section' and any(n.tag in ('h4','h5','h6') and n.text().lower() == 'description' for n in node.walk()):
                    paragraphs = [n.text() for n in node.walk() if n.tag == 'p']
                    if paragraphs:
                        description = ' '.join(paragraphs); location = 'section:Description/'
            for label, role in [('Applicant/tenant', 'TENANT'), ('Property owner', 'PROPERTY_OWNER')]:
                pattern = re.escape(label) + (r'(?: of record)?' if role == 'PROPERTY_OWNER' else '')
                match = re.search(pattern + r'\s*:\s*(.{1,400}?)(?=\.\s|;|\s*(?:Property owner|Applicant/tenant|Point of contact|Scope of work)\s*:|$)', description, re.I)
                if match:
                    value = clean(match[1].rstrip(' .;'))
                    if value:
                        subjects.append({'role':role,'name':value,'phone':None,'email':None,'buyerAuthority':'UNKNOWN','reachability':'UNKNOWN',
                                         'fieldSelectors':{'name':location+label}})
    attachments = attachment_links(root, page_url)
    return {'ruleVersion': RULE, 'subjects': subjects, 'attachments': attachments,
            'contactState': 'FOUND' if any(v.get('phone') or v.get('email') for v in subjects) else 'NO_CONTACT_FIELDS',
            'attachmentState': 'LINKS_FOUND_NOT_READ' if attachments else 'NO_VISIBLE_LINKS'}
