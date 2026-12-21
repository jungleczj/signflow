"""Verify the original visible document link without retaining hidden portal form state."""
import argparse
import json
import os
from pathlib import Path
import re
import sys
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from accela_public_search import _redact
from discovery_archive_packet import _hash, _private_file
from nola_public_search import _challenge, _norm, document_script_url, published_document_urls
from run_discovery import PublicReadTransport, ScanError

OLD = ROOT/'private/discovery-contact-review-20261205/task150-nola-primary-three-20261210'
AGENT = 'SignFlow-public-source-review'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,required=True)
    args = parser.parse_args()
    old = json.loads(_private_file(OLD,'result.private.json').read_bytes())
    source, = [r for r in old['targets'] if r['recordId']=='1125686']
    url = source['primaryExtraction']['pageUrl']
    document, = source['documents']
    parts = urlsplit(url)
    reference, = parse_qs(parts.query).get('ref',[])
    if (parts.scheme!='https' or parts.netloc!='onestopapp.nola.gov'
            or parts.path!='/PrmtView.aspx' or parts.fragment
            or parts.query!='ref='+reference or not re.fullmatch('[A-Za-z0-9]+',reference)
            or not all(source['binding'].get(k) is True
                for k in ('publishedItemIdExact','resultSiteExact','detailPublishedRefExact','detailSiteExact'))):
        raise SystemExit('NOLA_PDF_ORIGINAL_DETAIL_SCOPE')
    os.umask(0o077)
    transport = PublicReadTransport(args.output,request_limit=3)
    try:
        transport.prepare(url)
        robots, = transport.manifest
        if (transport.robots.request_rate(AGENT) or (transport.robots.crawl_delay(AGENT) or 0)>1
                or robots['status']==200 and not re.search(rb'(?im)^\s*user-agent\s*:',
                    _private_file(args.output,robots['rawFile']).read_bytes())):
            raise ScanError('NOLA_PDF_DETAIL_POLICY')
        response = transport.read_html(url)
        body = response['body']
        transport.capture(dict(response, url=url,kind='DETAIL_REDACTED',body=_redact(body),
            originalResponseHash=_hash(body),originalBytesPersisted=False))
        if response['status']!=200:
            raise ScanError(f'NOLA_PDF_DETAIL_HTTP_{response["status"]}')
        root = _challenge(body)
        script_url = document_script_url(body)
        if (not any(n.tag in ('h3','h4','h5') and n.text()==reference for n in root.walk())
                or _norm(source['address']) not in _norm(root.text()) or source['unit'] is not None or not script_url):
            raise ScanError('NOLA_PDF_DETAIL_PUBLISHED_LINK_CHANGED')
        script = transport.read(script_url)
        transport.capture(dict(script,url=script_url,kind='PUBLIC_SCRIPT'))
        if script['status']!=200 or published_document_urls(body,script_body=script['body'])!=[document['url']]:
            raise ScanError('NOLA_PDF_DOCUMENT_CONTROL_CHANGED')
        detail = transport.manifest[1]
        proof = dict(applicationRecordId=source['recordId'],detailUrl=url,
            sourceRecordAndSiteMatch=True,attachmentUrl=document['url'],
            observedAt=response['observedAt'],detailOriginalHash=_hash(body),
            detailRedactedHash=detail['rawHash'],scriptHash=transport.manifest[-1]['rawHash'],
            manifestHash=_hash((args.output/'manifest.json').read_bytes()))
        with os.fdopen(os.open(args.output/'binding.private.json',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:
            handle.write(json.dumps(proof,sort_keys=True).encode())
        print(json.dumps(dict(exactPublishedLink=True,explicitDisplayAddress=True,privateRedaction=True,
                              requests=transport.requests,manifestHash=proof['manifestHash']),sort_keys=True))
        return 0
    except Exception as error:
        reason = str(error) if isinstance(error,ScanError) else type(error).__name__
        print(json.dumps(dict(exactPublishedLink=False,reason=reason,requests=transport.requests,
            statuses=[item['status'] for item in transport.manifest]),sort_keys=True))
        return 2


if __name__=='__main__':
    raise SystemExit(main())
