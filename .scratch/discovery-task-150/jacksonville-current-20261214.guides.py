"""Read current official submission semantics; no business/record/contact query."""
from pathlib import Path
from datetime import datetime,timezone
from urllib.parse import urlsplit
import sys,os,json,re
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _hash
DIR=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212/jacksonville-current-20261214/guides'
URLS=['https://www.jacksonville.gov/departments/public-works/building-inspection-division/online-permit-submission',
 'https://www.jacksonville.gov/departments/public-works/building-inspection-division/inspections']
def main():
 os.umask(0o077);t=PublicReadTransport(DIR,request_limit=3);facts=[]
 try:
  t.prepare(URLS[0])
  if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
   raise ScanError('POLICY_RATE_REVIEW')
  for url in URLS:
   r=t.read_html(url);t.capture(dict(r,url=url,kind='OFFICIAL_PROCESS_GUIDE'))
   if r['status']!=200:raise ScanError('HTTP_STOP')
   text=' '.join(re.sub('<[^>]+>',' ',r['body'].decode(errors='replace')).split())
   facts.append(dict(url=url,rawHash=_hash(r['body']),
    hasEPICSOfficialLink='jaxepics.coj.net' in text.lower(),
    distinguishesNotSubmitted='Not Submitted' in text and 'has not submitted' in text,
    documentsTab='Documents tab' in text,contactsTab='Contacts and Specs' in text,
    generalPublicInquiry='Anyone can inquire on permits' in text))
  report=dict(status='GUIDE_FACTS_ONLY',facts=facts)
 except Exception as e:
  report=dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,facts=facts)
 report.update(requests=t.requests,endedAt=datetime.now(timezone.utc).isoformat(),
  http=[dict(kind=r['kind'],status=r['status'],bytes=r['bytes']) for r in t.manifest],
  recordsRead=False,contactValuesRead=False,cloudWrites=0)
 print(json.dumps(report,indent=2))
 if report['status']=='STOPPED':raise SystemExit(1)
if __name__=='__main__':main()
