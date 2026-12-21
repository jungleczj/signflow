#!/usr/bin/env python3
"""Budgeted public-source read. Only Next-city task150 owned outputs."""
import argparse, hashlib, json, os, sys, urllib.request, urllib.error, urllib.parse, urllib.robotparser
from html.parser import HTMLParser
import http.cookiejar
COOKIEJAR=None
from pathlib import Path
from datetime import datetime, timezone
os.umask(0o077)
ROOT=Path('/Users/chenzhijiang/Documents/ChatGPT/totti')
PRIVATE=ROOT/'private/discovery-contact-review-20261205/task150-nola-detail-chain-20261209'
LOG=PRIVATE/'requests.json'
LIMIT=6
class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,req,fp,code,msg,headers,newurl): return None
def fetch(label,url,kind,post_data=None):
 entries=json.loads(LOG.read_text()) if LOG.exists() else []
 if len(entries)>=LIMIT: raise RuntimeError('budget exhausted')
 parsed=urllib.parse.urlsplit(url)
 if parsed.scheme!='https' or parsed.username or parsed.password: raise RuntimeError('https public URL only')
 origin=parsed.scheme+'://'+parsed.netloc
 if kind!='ROBOTS':
  checks=[x for x in entries if x['kind']=='ROBOTS' and x['origin']==origin]
  if not checks:
   previous=ROOT/'private/discovery-contact-review-20261205/task150-nola-identity-sign-20261209/requests.json'
   checks=[{**x,'policy_body_absolute':str(previous.parent/x['body_file'])} for x in json.loads(previous.read_text()) if x['kind']=='ROBOTS' and x['origin']==origin]
  if not checks or checks[-1]['status'] not in (200,404): raise RuntimeError('robots not permissive/readable')
  if checks[-1]['status']==200:
   rp=urllib.robotparser.RobotFileParser()
   policy_text=Path(checks[-1]['policy_body_absolute']).read_text(errors='replace') if checks[-1].get('policy_body_absolute') else (PRIVATE/checks[-1]['body_file']).read_text(errors='replace')
   rp.parse(policy_text.splitlines())
   if not rp.can_fetch('SignFlowSourceResearch/1.0',url): raise RuntimeError('robots disallow')
 payload=urllib.parse.urlencode(post_data).encode() if post_data is not None else None
 request=urllib.request.Request(url,data=payload,headers={'User-Agent':'SignFlowSourceResearch/1.0 (+public source verification)','Accept':'*/*'})
 handlers=[urllib.request.ProxyHandler({'https':'http://127.0.0.1:7897'}),NoRedirect()]
 if COOKIEJAR is not None:handlers.append(urllib.request.HTTPCookieProcessor(COOKIEJAR))
 opener=urllib.request.build_opener(*handlers)
 start=datetime.now(timezone.utc).isoformat()
 status=0; body=b''; headers={}; error=None
 try:
  with opener.open(request,timeout=55) as r:
   status=r.status; body=r.read(); headers={k:v for k,v in r.headers.items() if k.lower() in ('content-type','last-modified','etag','retry-after','location')}
 except urllib.error.HTTPError as e:
  status=e.code;body=e.read();headers={k:v for k,v in e.headers.items() if k.lower() in ('content-type','last-modified','etag','retry-after','location')}
 except Exception as e: error=type(e).__name__+':'+str(e)
 bodyfile=f'{len(entries)+1:02d}-{label}.body'
 (PRIVATE/bodyfile).write_bytes(body)
 item={'sequence':len(entries)+1,'label':label,'kind':kind,'url':url,'origin':origin,'observed_at':start,'status':status,'bytes':len(body),'sha256':hashlib.sha256(body).hexdigest(),'body_file':bodyfile,'headers':headers,'error_type':error,'method':'POST' if post_data is not None else 'GET','request_body_hash':hashlib.sha256(payload).hexdigest() if payload else None}
 entries.append(item);LOG.write_text(json.dumps(entries,indent=2)+'\n')
 public={k:item[k] for k in ('sequence','label','kind','observed_at','status','bytes','sha256','error_type')}; public['url']=urllib.parse.urlunsplit((parsed.scheme,parsed.netloc,parsed.path,'','')); print(json.dumps(public))
 return item
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('label');p.add_argument('url');p.add_argument('--kind',choices=['ROBOTS','METADATA','RECORDS','CONTACT_DIRECTORY'],required=True);p.add_argument('--published-license-search',action='store_true');a=p.parse_args()
 post_data=None
 if a.published_license_search:
  if a.url!='https://onestopapp.nola.gov/' or a.kind!='RECORDS':raise RuntimeError('only observed public search form allowed')
  class PublicForm(HTMLParser):
   def __init__(self):super().__init__();self.hidden={}
   def handle_starttag(self,t,attrs):
    d=dict(attrs)
    if t=='input' and d.get('type')=='hidden' and d.get('name'):self.hidden[d['name']]=d.get('value','')
  previous=ROOT/'private/discovery-contact-review-20261205/task150-nola-identity-sign-20261209'
  html=(previous/'06-onestop-home.body').read_text();parser=PublicForm();parser.feed(html)
  if "__doPostBack('ctl00$btnSearch','')" not in html:raise RuntimeError('observed search action missing')
  claim=json.loads((PRIVATE/'current-permit-role-claims.private.json').read_text())
  post_data={**parser.hidden,'__EVENTTARGET':'ctl00$btnSearch','__EVENTARGUMENT':'','ctl00$tbSearch':claim['companion_license_reference']}
  COOKIEJAR=http.cookiejar.CookieJar()
 item=fetch(a.label,a.url,a.kind,post_data=post_data)
 if a.published_license_search and item['status'] in (301,302,303):
  location=next((v for k,v in item['headers'].items() if k.lower()=='location'),None)
  target=urllib.parse.urljoin(a.url,location or '')
  u=urllib.parse.urlsplit(target)
  if u.scheme!='https' or u.netloc!='onestopapp.nola.gov' or u.path!='/Search.aspx':raise RuntimeError('public search redirect boundary')
  fetch(a.label+'-result',target,a.kind)
 COOKIEJAR=None
