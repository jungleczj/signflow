"""Read the permit-number form linked by the captured MABCD public entry."""
import json
from pathlib import Path
import os
import re
import sys
from urllib.parse import urljoin, urlsplit

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parents[1]/'scripts/contacts'))
from accela_public_search import _redact
from discovery_archive_packet import _hash,_private_file
from primary_application_fields import Document
from run_discovery import PublicReadTransport

def main():
    private=HERE.parents[1]/'private/discovery-contact-review-20261205/wichita-20261222'
    base=private/'portal-entry'
    manifest=_private_file(base,'manifest.json').read_bytes()
    assert _hash(manifest)=='sha256:a1b46028ae07624e9960925956abffe873c41d1ff748f28caefbd73131ea5635'
    robots,page=json.loads(manifest)
    body=_private_file(base,page['rawFile']).read_bytes()
    assert page['status']==200 and _hash(body)==page['storedHash']
    links=[n.attrs['href'] for n in Document(body).root.walk() if n.tag=='a'
        and n.text().strip()=='Permit Number' and urlsplit(n.attrs.get('href','')).path=='GeneralLookUp.aspx']
    assert len(links)==1
    url=urljoin(page['url'],links[0])
    parts=urlsplit(url)
    assert parts.scheme=='https' and parts.netloc=='mabcdportal.sedgwickcounty.org' and parts.path=='/Views/CDR/GeneralLookUp.aspx'
    os.umask(0o077)
    transport=PublicReadTransport(private/'permit-form',request_limit=2)
    transport.prepare(url)
    robot,=transport.manifest
    assert robot['status']==404 or re.search(rb'(?im)^\s*user-agent\s*:',_private_file(transport.directory,robot['rawFile']).read_bytes())
    response=transport.read_html(url)
    raw=response['body']
    transport.capture(dict(response,body=_redact(raw),kind='PUBLIC_PERMIT_NUMBER_FORM',url=url,
        originalResponseHash=_hash(raw),originalBytesPersisted=False))
    assert response['status']==200
    print(json.dumps(dict(sourceId=38,sourceVersion=1,requests=2,httpStatuses=[r['status'] for r in transport.manifest],
        manifestHash=_hash(_private_file(transport.directory,'manifest.json').read_bytes()),
        formInputs=[dict(name=n.attrs.get('name'),type=n.attrs.get('type')) for n in Document(raw).root.walk()
            if n.tag=='input' and n.attrs.get('type') not in ('hidden','submit')],
        hiddenStatesPersisted=False,recordRead=False,cloudWrites=0),sort_keys=True))

if __name__=='__main__':
    main()
