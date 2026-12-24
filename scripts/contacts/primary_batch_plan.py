"""DB-owned primary-contact read planning, no network or archive execution.

Input JSON is private: {projectRef, organization, actor, registry, targets}.
Targets are explicit lead/immutable-parent bindings, never search keywords.
Outputs preserve missing proof/recipe/access as pending rather than no contact.
All read/archive/suppression/robots checks remain with the existing runners.
"""
import argparse,base64,binascii,json,os,re
from collections import Counter
from copy import deepcopy
from datetime import datetime,timezone
from hashlib import sha256
from pathlib import Path
from primary_structured_runner import primary_row_request
from primary_source_rows import NYC,SEATTLE,CHICAGO
from primary_application_fields import Document,Node,clean
from primary_backfill import normalize
from fargo_primary_binding import validate_fargo_report_binding

PROJECT_REF='cqgahycxekkmjgowwldo'
ORGANIZATION='NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'
RULE='primary-batch-plan-v1'
STRUCTURED={NYC:'NYC_DOB_NOW',SEATTLE:'SEATTLE_BUILDING',CHICAGO:'CHICAGO_PERMIT'}
ALLOWED_TARGET={'sourceId','sourceVersion','sourceKey','leadId','leadKey','regionKey','renovationRecordId',
 'parentRecord','addressNeedle','unitNeedle','structuredAddress','structuredUnit','recordNeedle','url',
 'fargoReport','publishedDocument','actorKey','originalSiteProof'}

def verify_original_site(registry,binding):
 """Validate an optional private byte proof without mutating the saved parent."""
 evidence=binding.get('originalSiteProof');parent=binding.get('parentRecord',{})
 if evidence is not None or any(k in parent for k in ('sourceId','sourceKey','sourceVersion','rawHash')):
  check('address' in parent and 'unit' in parent,'PARENT_SITE_FIELDS_REQUIRED')
 if evidence is None:
  check(not ('address' in parent and parent['address'] is None and binding.get('addressNeedle') is not None),'PARENT_SITE')
  return None
 from primary_parent_site import verify_parent_site
 check(isinstance(evidence,dict) and set(evidence)=={'parent','proof'},'ORIGINAL_SITE_PROOF')
 original=evidence['parent'];check(isinstance(original,dict),'ORIGINAL_SITE_PROOF')
 fields={'id':'id','sourceId':'source_id','recordId':'source_record_id','rawHash':'raw_hash','address':'address','unit':'unit'}
 check(all(parent.get(k)==original.get(v) for k,v in fields.items()),'ORIGINAL_SITE_PARENT')
 proof=verify_parent_site(evidence['proof'],registry,original)
 check(proof['sourceKey']==parent.get('sourceKey') and proof['sourceVersion']==parent.get('sourceVersion')
  and text(binding.get('addressNeedle')) and normalize(binding['addressNeedle']) in {normalize(v) for v in proof['addressVariants']}
  and binding.get('unitNeedle')==proof['unit'],'ORIGINAL_SITE_BINDING')
 return proof

def check(ok,reason):
 if not ok:raise ValueError('PRIMARY_BATCH_'+reason)
def pid(v):return type(v) is int and v>0
def text(v):return isinstance(v,str) and 0<len(v.strip())<=1000 and not re.search(r'[\x00-\x1f\x7f]',v)
def digest(b):return 'sha256:'+sha256(b).hexdigest()
def serialize(v):return json.dumps(v,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode()
def rawhash(v):return isinstance(v,str) and bool(re.fullmatch('sha256:[a-f0-9]{64}',v))
def utc(v):
 try:
  moment=datetime.fromisoformat(v.replace('Z','+00:00'))
  return moment.tzinfo is not None and moment.utcoffset().total_seconds()==0 and moment<=datetime.now(timezone.utc)
 except (TypeError,ValueError,AttributeError):return False
def word(haystack,needle):return bool(re.search(r'(?<!\w)'+re.escape(normalize(needle))+r'(?!\w)',normalize(haystack)))

def document_identity(body):
 """Return only explicit identity labels; role-field repetitions are unrelated.

 Repeated conflicting Project Number/Location Address values still reject.
 No complete person/contact field map is built or returned by this helper.
 """
 try:root=Document(body).root
 except ValueError:raise ValueError('PRIMARY_BATCH_DOCUMENT_FIELDS') from None
 wanted={'project number','location address'};result={};flat=list(root.walk())
 def put(label,value):
  key=label.rstrip(':').strip().lower()
  if key not in wanted:return
  value=clean(value)
  check(key not in result or result[key]==value,'DOCUMENT_IDENTITY_CONFLICT')
  result[key]=value
 for i,node in enumerate(flat):
  if node.tag=='dt' and node.text().rstrip(':').strip().lower() in wanted:
   following=next((n for n in flat[i+1:] if n.tag in ('dt','dd')),None)
   if following is not None and following.tag=='dd':put(node.text(),following.text())
  elif node.tag=='tr':
   cells=[n for n in node.children if isinstance(n,Node) and n.tag in ('td','th') and n.visible()]
   if len(cells)==2:put(cells[0].text(),cells[1].text())
 return result

def tdlr_location(body,binding,record):
 """Compare only the labeled site, never a role's mailing address or footer."""
 values=document_identity(body)
 address=values.get('location address')
 check(values.get('project number')==record and text(address),'DOCUMENT_SITE')
 unit=binding.get('unitNeedle')
 if unit is None:
  check(normalize(address)==normalize(binding['addressNeedle']),'DOCUMENT_SITE')
 else:
  # Require the complete unit as a distinct suffix on both sides. Keep
  # fractional street numbers, hyphens, building and direction verbatim.
  def site(value):
   match=re.fullmatch(r'(.+?)\s+(?:unit|suite|ste)\s+([a-z0-9-]+)',value.strip(),re.I)
   check(match and match[2].casefold()==unit.casefold(),'DOCUMENT_SITE')
   street=' '.join(match[1].casefold().split())
   return re.sub(r'\bstreet$','st',street)
  check(site(address)==site(binding['addressNeedle']),'DOCUMENT_SITE')
 return address

def document_url(source,binding,doc,by_id):
 """Validate a real DB-captured TDLR record instead of inventing its URL."""
 check(isinstance(doc,dict) and source['key']=='contact:tdlr-tenant'
  and binding['regionKey'].startswith('US:TX:'),'DOCUMENT_SCOPE')
 original_source=by_id.get(doc.get('sourceId'))
 check(original_source and original_source['key']==source['key'] and original_source['version']==doc.get('sourceVersion')
  and original_source.get('permission') in ('PUBLIC_READ','APPROVED')
  and doc.get('permission') in ('PUBLIC_READ','APPROVED') and doc.get('status')==200
  and doc.get('truncated') is not True and doc.get('complete') is not False
  and rawhash(doc.get('rawHash')) and utc(doc.get('observedAt')),'DOCUMENT_PROVENANCE')
 record=doc.get('recordId');url=doc.get('url')
 check(isinstance(record,str) and re.fullmatch(r'TABS\d{10}',record)
  and url=='https://www.tdlr.texas.gov/TABS/Projects/'+record,'DOCUMENT_URL')
 check(isinstance(doc.get('bodyBase64'),str) and len(doc['bodyBase64'])<=5500000,'DOCUMENT_BODY')
 try:body=base64.b64decode(doc['bodyBase64'],validate=True)
 except (ValueError,binascii.Error):raise ValueError('PRIMARY_BATCH_DOCUMENT_BODY') from None
 check(0<len(body)<=4000000 and digest(body)==doc['rawHash'],'DOCUMENT_HASH')
 tdlr_location(body,binding,record)
 return url,record

def plan_primary_batch(registry,targets,*,project_ref,organization,actor):
 """Produce private manifests or truthful per-target pending actions.

 An old immutable parent may use an earlier version of the selected source
 key; its source ID/version/key must exist unchanged in the supplied registry.
 A TDLR document can supplement a Texas renovation parent, using actual saved
 document bytes and exact Project Number/Location Address proof. No source
 dates are filtered here. This function never calls a reader or archive.
 """
 check(project_ref==PROJECT_REF and organization==ORGANIZATION and isinstance(registry,dict)
  and registry.get('projectRef')==PROJECT_REF,'SCOPE')
 check(isinstance(actor,str) and re.fullmatch(r'system:[A-Za-z0-9:._-]{1,150}',actor),'ACTOR')
 check(isinstance(targets,list) and len(targets)<=500 and isinstance(registry.get('sources'),list),'INPUT')
 check(isinstance(registry.get('regions'),list) and isinstance(registry.get('routes'),list),'REGION_REGISTRY')
 regions={};region_ids=set()
 for region in registry['regions']:
  check(isinstance(region,dict) and pid(region.get('id')) and text(region.get('key'))
   and region['id'] not in region_ids and region['key'] not in regions,'REGION_REGISTRY')
  regions[region['key']]=region['id'];region_ids.add(region['id'])
 by_id={};latest={};versions=set()
 for s in registry['sources']:
  check(isinstance(s,dict) and pid(s.get('id')) and pid(s.get('version')) and text(s.get('key')),'SOURCE')
  check(s['id'] not in by_id and (s['key'],s['version']) not in versions,'SOURCE_DUPLICATE')
  by_id[s['id']]=s;versions.add((s['key'],s['version']))
  if s['key'] not in latest or s['version']>latest[s['key']]['version']:latest[s['key']]=s
 routes=set()
 for route in registry['routes']:
  check(isinstance(route,dict) and route.get('sourceId') in by_id and route.get('regionId') in region_ids
   and text(route.get('purpose')),'ROUTE_REGISTRY')
  if route['purpose'] in ('CONTACT','DISCOVER'):routes.add((route['regionId'],route['sourceId']))
 unique={};lead_bindings={};duplicates=0
 for target in targets:
  check(isinstance(target,dict) and set(target)<=ALLOWED_TARGET,'TARGET_FIELDS')
  check(all(pid(target.get(k)) for k in ('sourceId','sourceVersion','leadId','renovationRecordId'))
   and all(text(target.get(k)) for k in ('leadKey','regionKey'))
   and 'addressNeedle' in target and (target['addressNeedle'] is None or text(target['addressNeedle']))
   and (target.get('unitNeedle') is None or text(target['unitNeedle'])),'TARGET')
  check(target.get('actorKey',actor)==actor,'ACTOR_OVERRIDE')
  check(target['regionKey'] in regions,'REGION')
  s=by_id.get(target['sourceId']);parent=target.get('parentRecord')
  check(s and s['version']==target['sourceVersion'] and latest[s['key']]['id']==s['id']
   and target.get('sourceKey',s['key'])==s['key'],'SOURCE_DRIFT')
  check(isinstance(parent,dict) and 'unit' in parent and pid(parent.get('id')) and parent['id']==target['renovationRecordId']
   and text(parent.get('recordId')) and pid(parent.get('sourceId')) and pid(parent.get('sourceVersion'))
   and text(parent.get('sourceKey')) and rawhash(parent.get('rawHash')) and 'address' in parent
   and (parent['address'] is None or text(parent['address'])),'PARENT')
  ps=by_id.get(parent['sourceId'])
  check(ps and ps['key']==parent['sourceKey'] and ps['version']==parent['sourceVersion'],'PARENT_SOURCE')
  check(parent['sourceKey']==s['key'] or s['key']=='contact:tdlr-tenant' and target['regionKey'].startswith('US:TX:'),'PARENT_SOURCE_KEY')
  proof=verify_original_site(registry,target)
  check((proof is not None or target['addressNeedle'] is None and parent['address'] is None
    or text(target['addressNeedle']) and text(parent['address'])
    and normalize(target['addressNeedle'])==normalize(parent['address']))
   and (parent.get('unit') is None and target.get('unitNeedle') is None
    or text(parent.get('unit')) and text(target.get('unitNeedle'))
    and normalize(parent['unit'])==normalize(target['unitNeedle'])),'PARENT_SITE')
  lead_key=(target['leadKey'],target['regionKey'],parent['id'],parent['rawHash'],
   normalize(parent['address']) if parent['address'] is not None else None,parent.get('unit'))
  check(target['leadId'] not in lead_bindings or lead_bindings[target['leadId']]==lead_key,'LEAD_CONFLICT')
  lead_bindings[target['leadId']]=lead_key
  key=(target['leadId'],s['id'],s['version'],parent['id']);encoded=serialize(target)
  if key in unique:
   check(unique[key][0]==encoded,'TARGET_CONFLICT');duplicates+=1
  else:unique[key]=(encoded,deepcopy(target))
 entries=[]
 for key,(_,target) in sorted(unique.items()):
  s=by_id[target['sourceId']];parent=target['parentRecord'];configuration=s.get('configuration',{})
  check(isinstance(configuration,dict),'SOURCE_CONFIGURATION')
  recipe=configuration.get('primaryContactRecipe')
  entry=dict(leadId=target['leadId'],sourceId=s['id'],sourceVersion=s['version'],parentRecordId=parent['id'],
   originalSurfacesComplete=False,contactCount=None,missingFields=[],externalLookupAllowed=False,
   cloudWrites=0,networkRequests=0)
  def pending(action,reason):entry.update(action=action,reason=reason);entries.append(entry)
  if parent['address'] is None and target.get('originalSiteProof') is None:
   pending('REVIEW_PARENT_SITE','MISSING_IMMUTABLE_PARENT_ADDRESS');continue
  if (regions[target['regionKey']],s['id']) not in routes:
   pending('REVIEW_REGION_ROUTE','NO_EXACT_CURRENT_SOURCE_CONTACT_OR_DISCOVER_ROUTE');continue
  if s.get('permission') not in ('PUBLIC_READ','APPROVED') or s.get('status') not in ('VERIFIED','ACTIVE'):
   pending('WAIT_SOURCE_ACCESS','CURRENT_SOURCE_PERMISSION_OR_STATUS');continue
  if not isinstance(recipe,dict) or not text(recipe.get('kind')):
   pending('REVIEW_PRIMARY_RECIPE','MISSING_CURRENT_SOURCE_RECIPE');continue
  kind=recipe['kind']
  if kind not in (*STRUCTURED.values(),'TDLR_TABS','FARGO_PERMIT'):
   pending('REVIEW_PRIMARY_ADAPTER','NO_EXECUTABLE_ADAPTER_FOR_RECIPE');continue
  binding={k:deepcopy(target[k]) for k in ('sourceId','sourceVersion','leadId','leadKey','regionKey',
   'renovationRecordId','parentRecord','addressNeedle','unitNeedle','structuredAddress','structuredUnit','originalSiteProof') if k in target}
  binding['actorKey']=actor;binding['recordNeedle']=parent['recordId']
  try:
   if kind in STRUCTURED.values():
    check(STRUCTURED.get(s['key'])==kind,'RECIPE_KEY')
    url=primary_row_request(s,binding)
   elif kind=='FARGO_PERMIT':
    if not isinstance(target.get('fargoReport'),dict):pending('REVIEW_REPORT_PROOF','MISSING_IMMUTABLE_REPORT_BYTES');continue
    binding['fargoReport']=deepcopy(target['fargoReport'])
    url=validate_fargo_report_binding(s,binding,binding['fargoReport'])['expectedDetailUrl']
   else:
    if not isinstance(target.get('publishedDocument'),dict):pending('REVIEW_PUBLISHED_DOCUMENT','MISSING_EXACT_SAVED_DOCUMENT');continue
    url,binding['recordNeedle']=document_url(s,binding,target['publishedDocument'],by_id)
    binding['publishedDocument']=deepcopy(target['publishedDocument'])
  except ValueError as e:
   # Validation codes contain no source values or PII. Do not downgrade a
   # corrupt proof/recipe into absence or silently pick another source.
   check(False,'INVALID_TARGET_PROOF_'+str(e) if re.fullmatch('[A-Z_]+',str(e)) else 'INVALID_TARGET_PROOF')
  check(target.get('url',url)==url and target.get('recordNeedle',binding['recordNeedle'])==binding['recordNeedle'],'TARGET_URL_OR_RECORD')
  binding['url']=url
  manifest=dict(projectRef=PROJECT_REF,organization=ORGANIZATION,registry=deepcopy(registry),binding=binding)
  entry.update(action='READY_MANIFEST',reason='EXACT_ORIGINAL_READ_INPUT_NOT_EXECUTED',manifest=manifest,
   manifestHash=digest(serialize(manifest)))
  entries.append(entry)
 counts=dict(sorted(Counter(e['action'] for e in entries).items()))
 return dict(rule=RULE,projectRef=PROJECT_REF,organization=ORGANIZATION,actor=actor,
  entries=entries,counts=counts,inputTargets=len(targets),duplicatesSkipped=duplicates,
  allReady=bool(entries) and all(e['action']=='READY_MANIFEST' for e in entries),
  networkRequests=0,cloudWrites=0,archiveCommitted=False)

def write_private_plan(plan,directory):
 """Create a new 0700 directory and exclusive 0600 private artifacts."""
 directory=Path(directory);directory.mkdir(mode=0o700,exist_ok=False)
 def save(name,value):
  with os.fdopen(os.open(directory/name,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as h:
   h.write(serialize(value)+b'\n');h.flush();os.fsync(h.fileno())
 save('plan.private.json',plan)
 for i,entry in enumerate(plan['entries']):
  if entry['action']=='READY_MANIFEST':save(f'manifest-{i+1:04d}.private.json',entry['manifest'])
 return {k:plan[k] for k in ('rule','counts','inputTargets','duplicatesSkipped','allReady','networkRequests','cloudWrites','archiveCommitted')}

def main(argv=None):
 parser=argparse.ArgumentParser(description=__doc__)
 parser.add_argument('--input',required=True,type=Path);parser.add_argument('--output-directory',required=True,type=Path)
 args=parser.parse_args(argv)
 check(args.input.is_file() and not args.input.is_symlink() and args.input.stat().st_mode&0o077==0,'PRIVATE_INPUT_PERMISSIONS')
 data=json.loads(args.input.read_bytes())
 plan=plan_primary_batch(data['registry'],data['targets'],project_ref=data['projectRef'],organization=data['organization'],actor=data['actor'])
 print(json.dumps(write_private_plan(plan,args.output_directory),sort_keys=True))

if __name__=='__main__':
 try:main()
 except (KeyError,TypeError,ValueError,OSError) as e:
  code=str(e) if re.fullmatch('PRIMARY_BATCH_[A-Z_]+',str(e)) else 'PRIMARY_BATCH_INVALID_PRIVATE_INPUT'
  raise SystemExit(code) from None
