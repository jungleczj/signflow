"""Official fixed report index; do not guess unpublished monthly PDFs."""
from pathlib import Path
from urllib.parse import urljoin,urlsplit
import os,sys,json,re
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _hash
from run_discovery import PublicReadTransport,ScanError
from primary_application_fields import Document
url='https://www.muni.org/departments/public_works_infrastructure/development_services/permits_inspections/permit_activity_reports.php'
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
os.umask(0o077);t=PublicReadTransport(D/'anchorage-report-index',request_limit=2)
try:
 t.prepare(url)
 if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
  raise ScanError('POLICY_RATE_REVIEW')
 r=t.read_html(url);t.capture(dict(r,url=url,kind='OFFICIAL_REPORT_INDEX'))
 if r['status']!=200:raise ScanError('HTTP_STOP')
 root=Document(r['body']).root
 base=next((urljoin(url,n.attrs['href']) for n in root.walk() if n.tag=='base' and n.attrs.get('href')),url)
 links=[dict(label=n.text(),url=urljoin(base,n.attrs['href'])) for n in root.walk() if n.tag=='a' and '.pdf' in n.attrs.get('href','').lower()]
 current=[x for x in links if re.search(r'2026|26(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)',urlsplit(x['url']).path,re.I)]
 print(json.dumps(dict(status='INDEX_READ',requests=t.requests,rawHash=_hash(r['body']),currentReportLinks=current,
  totalPDFLinks=len(links),businessRecordsRead=False,contactsRead=False,cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests)))
 raise SystemExit(1) from None
