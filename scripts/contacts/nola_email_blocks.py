"""Read labeled contact panels on a previously bound, immutable One Stop drawing."""
import re
from subprocess import run
from xml.etree import ElementTree

EMAIL = re.compile(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}')
PHONE = re.compile(r'(?:\+?1[ .-]?)?\(?[2-9][0-9]{2}\)?[ .-]?[0-9]{3}[ .-]?[0-9]{4}')


def drawing_lines(pdf):
    """Extract actual line positions. Layout text may merge different columns."""
    raw = run(['pdftotext', '-bbox-layout', str(pdf), '-'],
              check=True, capture_output=True, timeout=45).stdout
    # Poppler can retain drawing controls forbidden in XML. Keep a separator
    # so removing them never joins tokens into a new phone or email.
    xml = ElementTree.fromstring(re.sub(rb'[\x00-\x08\x0b\x0c\x0e-\x1f]', b' ', raw))
    return [[(int(float(line.get('xMin'))), int(float(line.get('yMin'))),
              ' '.join(word.text or '' for word in line).strip())
             for line in page.iterfind('.//{*}line')]
            for page in xml.iterfind('.//{*}page')]


def drawing_fields(pages, civil_phone):
    """Keep literal P/E labels separate from adjacent professions and the buyer."""
    found = {}

    def add(role, channel, value, x, y, page):
        key = (role, channel)
        field = found.setdefault(key, dict(role=role, channel=channel, contactValue=value,
            selector=f'pdf:page={page}#x={x}:y={y}', method='PRIMARY_APPLICATION_RECORD', pages=[]))
        if field['contactValue'] != value or page in field['pages']:
            raise ValueError('NOLA_DRAWING_CONFLICT')
        field['pages'].append(page)

    for page, lines in enumerate(pages, 1):
        for x, y, text in lines:
            if not EMAIL.search(text):
                continue
            if text.startswith('(E) ') and EMAIL.fullmatch(text[4:]):
                paired = [(a, b, s[4:]) for a, b, s in lines
                          if abs(a-x) <= 2 and 10 <= y-b <= 30
                          and s.startswith('(P) ') and PHONE.fullmatch(s[4:])]
                if len(paired) == 1:
                    a, b, value = paired[0]
                    add('TITLE BLOCK (P)', 'PHONE', value, a, b, page)
                    add('TITLE BLOCK (E)', 'EMAIL', text[4:], x, y, page)
                    continue
            if EMAIL.fullmatch(text):
                nearby = [(y-b, s) for a, b, s in lines if abs(a-x) <= 35 and 0 < y-b <= 115]
                phones = [s for dy, s in nearby if 40 <= dy <= 75 and PHONE.fullmatch(s)]
                if (len(phones) == 1 and PHONE.fullmatch(civil_phone)
                        and re.sub(r'\D', '', phones[0])[-10:] == re.sub(r'\D', '', civil_phone)[-10:]
                        and any(80 <= dy <= 115 and re.search(r'\bCONSULTANTS\b', s, re.I) for dy, s in nearby)
                        and any(8 <= dy <= 20 and 'PROFESSIONAL' in s.upper().split() for dy, s in nearby)):
                    add('CIVIL/STRUCTURAL', 'EMAIL', text, x, y, page)
                    continue
            raise ValueError('NOLA_DRAWING_UNBOUND_EMAIL')
    return list(found.values())
