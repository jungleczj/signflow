"""Recheck Wichita source identity and captured readonly form/detail path without network."""
from pathlib import Path
from datetime import datetime
import json
import re
import sys

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parents[1]/'scripts/contacts'))
from discovery_archive_packet import _hash,_private_file
from dynamicportal_lookup import application_search,application_detail,parse_application_detail
from primary_application_fields import Document

PRIVATE=HERE.parents[1]/'private/discovery-contact-review-20261205/wichita-20261222'

def load(name,key='result'):
    return json.loads(_private_file(PRIVATE,f'catalog-{name}.private.json').read_bytes())['rows'][0][key]

def main():
    directories=('entry','portal-entry','permit-form','building-detail')
    count=0
    for name in directories:
        directory=PRIVATE/name
        assert directory.stat().st_mode&0o077==0
        entries=json.loads(_private_file(directory,'manifest.json').read_bytes())
        assert entries[0]['kind']=='ROBOTS' and entries[0]['status']==404
        for item in entries:
            body=_private_file(directory,item['rawFile']).read_bytes()
            assert _hash(body)==item.get('storedHash',item.get('rawHash'))
            assert item['status'] in (200,404)
            assert datetime.fromisoformat(item['observedAt']).utcoffset().total_seconds()==0
            if 'originalBytesPersisted' in item:
                assert item['originalBytesPersisted'] is False
            count+=1
    follow=json.loads(_private_file(PRIVATE,'follow-manifest.json').read_bytes())
    for item in follow:
        body=_private_file(PRIVATE,item['rawFile']).read_bytes()
        assert item['status']==200 and _hash(body)==item['storedHash']
        count+=1
    search,=[row for row in follow if row['kind']=='SEARCH']
    root=Document(_private_file(PRIVATE,search['rawFile']).read_bytes()).root
    header,=[n.text() for n in root.walk() if n.tag=='label' and n.attrs.get('for')=='StartDate']
    assert header=='Issued between'
    rows=[]
    for node in root.walk():
        if node.tag=='tr':
            cells=[n.text().strip() for n in node.children if hasattr(n,'tag') and n.tag=='td']
            if len(cells)==9:rows.append(cells)
    assert len(rows)==10 and all(not row[7] for row in rows)
    original,=[row for row in rows if re.fullmatch(r'BLD\d{4}-\d{5}',row[0])]
    directory=PRIVATE/'building-detail'
    robots,form,search,detail=json.loads(_private_file(directory,'manifest.json').read_bytes())
    values=[_private_file(directory,item['rawFile']).read_bytes() for item in (form,search,detail)]
    assert all(item['applicationHash']==_hash(original[0].encode()) for item in (form,search,detail))
    assert application_search(values[0],form['url'],original[0],profile='WICHITA')['url']==search['url']
    assert application_detail(values[1],search['url'],original[0],profile='WICHITA')['url']==detail['url']
    parsed=parse_application_detail(values[2],detail['url'],original[0],profile='WICHITA')
    assert parsed['applicationNumber']==original[0] and parsed['applicationDate'] is None
    assert parsed['contactsTab']==parsed['attachments']=='NOT_RUN'
    result=json.loads((HERE/'wichita-20261222.building-detail.json').read_bytes())
    assert result['reason'] is None and result['result']['applicationNumberMatches']
    assert result['candidateCount'] is None and result['contactsFound'] is None
    before,after,repeated=(load(name) for name in ('before','after','repeat-after'))
    written,replay=(load(name,'receipt') for name in ('apply','repeat'))
    assert written['changed']==6 and replay['changed']==0 and after['existing']==repeated['existing']
    assert before['parent']==after['parent']==repeated['parent']
    assert before['totalLeads']==after['totalLeads']==repeated['totalLeads']==55
    assert not before['existing'] and len(after['existing'])==1
    catalog,=after['existing'];source=catalog['source'];cfg=source['configuration']
    assert source['source_kind']=='CONTACT' and source['source_version']==1
    assert source['status']=='DISCOVERED' and source['permission_status']=='REVIEW_REQUIRED'
    assert source['sample_readable'] and not source['early_lead_ready']
    assert catalog['routes']==1 and catalog['mappings']==4
    assert cfg['profile']=='WICHITA' and not cfg['autoRefresh'] and not cfg['automaticDiscovery']
    assert not cfg['contactPublication'] and not cfg['fullAddressVerified'] and not cfg['applicationDateVerified']
    print(json.dumps(dict(sourceId=catalog['id'],sourceVersion=1,sourceStatus=source['status'],permission=source['permission_status'],
        ordinaryHttpRequests=count,sampleReportRows=len(rows),sampleReportReceivedDates=0,exactHistoricalNumberReplayed=True,
        originalContactSurfaces='NOT_RUN',stateLevelCoverage=False,activeDiscovery=False,
        sourceDelta=1,contactRouteDelta=1,mappingDelta=4,contactDelta=0,leadDelta=0,totalLeads=55,
        repeatDelta=0,originalBytesNotClaimedForRedactedPages=True),sort_keys=True))

if __name__=='__main__':
    main()
