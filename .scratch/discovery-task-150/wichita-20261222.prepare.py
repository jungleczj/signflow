"""Register a discovered public original-lookup channel through the existing catalog port."""
import argparse
import json
import os
from pathlib import Path
import sys

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parents[1]/'scripts/contacts'))
from catalog_archive import ACTOR,SCOPE,render
from discovery_archive_packet import _hash,_private_file

KEY='contact:ks-wichita-mabcd-original-lookup'
REGION='US:KS:COUNTY:WICHITA_SEDGWICK_COUNTY_MABCD'
URL='https://mabcdportal.sedgwickcounty.org/Views/CDR/CDRLookUpMain.aspx'

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--private',type=Path,required=True)
    args=parser.parse_args()
    before=json.loads(_private_file(args.private,'catalog-before.private.json').read_bytes())['rows'][0]['result']
    parent=before['parent']
    assert before['projectRef']=='cqgahycxekkmjgowwldo' and before['regionMatches']==1
    assert not before['existing'] and before['laterParentVersions']==0
    assert (parent['id'],parent['key'],parent['version'],parent['status'],parent['permission'])==(
        38,'us-ks-wichita-mabcd-permits',1,'VERIFIED','REVIEW_REQUIRED')
    proofs=[]
    for name,pin in (
        ('portal-entry','sha256:a1b46028ae07624e9960925956abffe873c41d1ff748f28caefbd73131ea5635'),
        ('permit-form','sha256:9eecc98efa96f4d63aec3c89439924bd85152cf96e9147697afe8c25483083e6'),
        ('building-detail','sha256:f6636a446b6f02dad4c8b6087b90cbe2b70d075db04e96af99088e8a9ac5855a')):
        manifest=_private_file(args.private/name,'manifest.json').read_bytes()
        assert _hash(manifest)==pin
        rows=json.loads(manifest)
        assert rows[0]['kind']=='ROBOTS' and rows[0]['status']==404
        for row in rows:
            data=_private_file(args.private/name,row['rawFile']).read_bytes()
            assert _hash(data)==row.get('storedHash',row.get('rawHash')) and row['status'] in (200,404)
        proofs.append(dict(kind=name,manifestHash=pin,httpStatuses=[row['status'] for row in rows],
            lastObservedAt=rows[-1]['observedAt']))
    observation=proofs[-1]['lastObservedAt']
    cfg=dict(rule='pending-original-lookup-registration-v1',observedAt=observation,regionIds=[33],actor=ACTOR,
        organization=SCOPE,parentSourceId=38,parentSourceVersion=1,provider='DYNAMICPORTAL',profile='WICHITA',
        discoveredVia='Official public lookup entry and published Permit Number navigation',
        lookupPath='/Views/CDR/GeneralLookUp.aspx',sampleScope='ONE_HISTORICAL_BUILDING_NUMBER',
        applicationNumberVerified=True,fullAddressVerified=False,applicationDateVerified=False,
        contactSurfaceStatus='NOT_RUN',attachmentSurfaceStatus='NOT_RUN',signStatus='NOT_RUN',
        rawBodiesContainRedactedFormState=True,originalEvidenceRequiresSeparateBinding=True,
        autoRefresh=False,automaticDiscovery=False,contactPublication=False,outreachAuthorized=False,
        independenceKey='sedgwickcounty-mabcd',proofs=proofs,
        idempotencyKey='task150:wichita-original-lookup:'+proofs[-1]['manifestHash'][7:])
    source=dict(source_key=KEY,source_version=1,source_kind='CONTACT',channel_key='official-application',
        provider_platform='DYNAMICPORTAL',name='Wichita MABCD public original application lookup',
        source_url=URL,api_endpoint=None,access_method='Published anonymous application-number form and readonly detail events.',
        publication_stage='PUBLIC_ORIGINAL_LOOKUP_APPLICATION_DATE_AND_CONTACTS_UNVERIFIED',update_frequency='UNKNOWN',
        verification='SAMPLE_READ',status='DISCOVERED',permission_status='REVIEW_REQUIRED',permission_url=URL,
        sample_readable=True,early_lead_ready=False,
        limitations='One historical building record read. Application date, exact full address, contact surfaces and attachments unverified.',
        configuration=cfg,checked_at=observation,actor_key=ACTOR)
    fields=(('LabelApplicationNumber','source_record_id'),('LabelSiteLocation','source.address'),
            ('LabelProjectName','source.project_name'),('LabelDescriptionOfWork','source.description'))
    job=dict(source=source,parents=[parent],records=[],
        routes=[dict(region_id=33,purpose='CONTACT',priority=200,
            coverage_scope='MABCD published original lookup only; no city-wide application-date or contact coverage claim.',actor_key=ACTOR)],
        mappings=[dict(source_field=key,canonical_field=field,data_type='text',
            semantics='Literal published detail field. Exact record/site binding required; no buyer or application-date inference.',actor_key=ACTOR)
            for key,field in fields])
    packet=dict(items=[job],regions=[dict(id=33,key=REGION)],actor=ACTOR,organization=SCOPE)
    sql=render(packet).encode()
    destination=args.private/'catalog-reviewed.sql'
    os.umask(0o077)
    if destination.exists():
        assert _private_file(args.private,destination.name).read_bytes()==sql
    else:
        with os.fdopen(os.open(destination,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as out:
            out.write(sql)
    print(json.dumps(dict(sourceKey=KEY,sourceVersion=1,sourceKind='CONTACT',state='DISCOVERED',permission='REVIEW_REQUIRED',
        sourceRows=1,contactRoutes=1,fieldMappings=4,leadDelta=0,contactDelta=0,rawRecordDelta=0,
        sqlHash=_hash(sql),actor=ACTOR,organization=SCOPE,cloudWrites=0),sort_keys=True))

if __name__=='__main__':
    main()
