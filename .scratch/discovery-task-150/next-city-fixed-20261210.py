"""Eight-GET bounded public research; raw responses stay in private evidence."""
from pathlib import Path
import argparse,datetime,hashlib,json,os,ssl,urllib.error,urllib.parse,urllib.request,urllib.robotparser
ROOT=Path('/Users/chenzhijiang/Documents/ChatGPT/totti')
PRIVATE=ROOT/'private/discovery-contact-review-20261205/task150-next-city-fixed-20261210'
BUDGET=8
UA='SignFlowSourceResearch/1.0 (+public-source-verification)'
class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs):return None

def fetch(label,url,kind):
 os.umask(0o077);PRIVATE.mkdir(parents=True,exist_ok=True);os.chmod(PRIVATE,0o700)
 log=PRIVATE/'requests.json';entries=json.loads(log.read_text()) if log.exists() else []
 if len(entries)>=BUDGET:raise RuntimeError('GET_BUDGET_EXHAUSTED')
 parsed=urllib.parse.urlsplit(url);origin=f'{parsed.scheme}://{parsed.netloc}'
 if parsed.scheme!='https' or parsed.username or parsed.password:raise ValueError('HTTPS_PUBLIC_ONLY')
 if kind!='ROBOTS':
  robots=[r for r in entries if r['kind']=='ROBOTS' and r['origin']==origin]
  if not robots or robots[-1]['status'] not in (200,404):raise RuntimeError('ROBOTS_UNAVAILABLE_STOP')
  if robots[-1]['status']==200:
   rp=urllib.robotparser.RobotFileParser();rp.parse((PRIVATE/robots[-1]['bodyFile']).read_text(errors='replace').splitlines())
   if not rp.can_fetch(UA,url):raise RuntimeError('ROBOTS_DISALLOW_STOP')
 context=ssl.create_default_context()
 try:
  import certifi
  context=ssl.create_default_context(cafile=certifi.where())
 except ImportError:pass
 opener=urllib.request.build_opener(urllib.request.ProxyHandler({'https':'http://127.0.0.1:7897'}),urllib.request.HTTPSHandler(context=context),NoRedirect())
 status=None;body=b'';headers={};error=None;observed=datetime.datetime.now(datetime.timezone.utc).isoformat()
 req=urllib.request.Request(url,headers={'User-Agent':UA,'Accept':'application/json,text/plain,text/html;q=0.9,*/*;q=0.5'})
 try:
  with opener.open(req,timeout=25) as response:
   status=response.status;body=response.read(4*1024*1024+1);headers={k:v for k,v in response.headers.items() if k.lower() in ['content-type','etag','last-modified','location','retry-after']}
 except urllib.error.HTTPError as exc:
  status=exc.code;body=exc.read(4*1024*1024+1);headers={k:v for k,v in exc.headers.items() if k.lower() in ['content-type','location','retry-after']}
 except Exception as exc:error=type(exc).__name__
 bodyfile=f'{len(entries)+1:02d}-{label}.body';(PRIVATE/bodyfile).write_bytes(body)
 item={'sequence':len(entries)+1,'label':label,'kind':kind,'url':url,'origin':origin,'observedAt':observed,'status':status,'bytes':len(body),'rawHash':'sha256:'+hashlib.sha256(body).hexdigest(),'truncated':len(body)>4*1024*1024,'headers':headers,'errorType':error,'bodyFile':bodyfile}
 entries.append(item);log.write_text(json.dumps(entries,indent=2)+'\n')
 print(json.dumps({k:item[k] for k in ['sequence','label','kind','observedAt','status','bytes','rawHash','truncated','errorType']}))
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('label');p.add_argument('url');p.add_argument('--kind',choices=['ROBOTS','TERMS','METADATA','RECORDS','DETAIL','ATTACHMENT'],required=True);args=p.parse_args();fetch(args.label,args.url,args.kind)
