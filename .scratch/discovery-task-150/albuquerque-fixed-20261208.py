#!/usr/bin/env python3
"""Budgeted public-source read. Only Albuquerque task150 owned outputs."""
import argparse, hashlib, json, os, sys, urllib.request, urllib.error, urllib.parse, urllib.robotparser
from pathlib import Path
from datetime import datetime, timezone
os.umask(0o077)
ROOT=Path('/Users/chenzhijiang/Documents/ChatGPT/totti')
PRIVATE=ROOT/'private/discovery-contact-review-20261205/task150-albuquerque-fixed-20261208'
LOG=PRIVATE/'requests.json'
LIMIT=12
class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,req,fp,code,msg,headers,newurl): return None
def fetch(label,url,kind):
 entries=json.loads(LOG.read_text()) if LOG.exists() else []
 if len(entries)>=LIMIT: raise RuntimeError('budget exhausted')
 parsed=urllib.parse.urlsplit(url)
 if parsed.scheme!='https' or parsed.username or parsed.password: raise RuntimeError('https public URL only')
 origin=parsed.scheme+'://'+parsed.netloc
 if kind!='ROBOTS':
  checks=[x for x in entries if x['kind']=='ROBOTS' and x['origin']==origin]
  if not checks or checks[-1]['status'] not in (200,404): raise RuntimeError('robots not permissive/readable')
  if checks[-1]['status']==200:
   rp=urllib.robotparser.RobotFileParser()
   rp.parse((PRIVATE/checks[-1]['body_file']).read_text(errors='replace').splitlines())
   if not rp.can_fetch('SignFlowSourceResearch/1.0',url): raise RuntimeError('robots disallow')
 request=urllib.request.Request(url,headers={'User-Agent':'SignFlowSourceResearch/1.0 (+public source verification)','Accept':'*/*'})
 opener=urllib.request.build_opener(urllib.request.ProxyHandler({'https':'http://127.0.0.1:7897'}),NoRedirect())
 start=datetime.now(timezone.utc).isoformat()
 status=0; body=b''; headers={}; error=None
 try:
  with opener.open(request,timeout=55) as r:
   status=r.status; body=r.read(); headers=dict(r.headers)
 except urllib.error.HTTPError as e:
  status=e.code;body=e.read();headers=dict(e.headers)
 except Exception as e: error=type(e).__name__+':'+str(e)
 bodyfile=f'{len(entries)+1:02d}-{label}.body'
 (PRIVATE/bodyfile).write_bytes(body)
 item={'sequence':len(entries)+1,'label':label,'kind':kind,'url':url,'origin':origin,'observed_at':start,'status':status,'bytes':len(body),'sha256':hashlib.sha256(body).hexdigest(),'body_file':bodyfile,'headers':headers,'error_type':error}
 entries.append(item);LOG.write_text(json.dumps(entries,indent=2)+'\n')
 print(json.dumps({k:item[k] for k in ('sequence','label','kind','url','observed_at','status','bytes','sha256','error_type')}))
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('label');p.add_argument('url');p.add_argument('--kind',choices=['ROBOTS','METADATA','RECORDS','CONTACT_DIRECTORY'],required=True);a=p.parse_args();fetch(a.label,a.url,a.kind)
