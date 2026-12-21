"""Compare captured public contacts privately; emit only match counts.

No names, phone/email values, retained rendered UI or outbound requests.
"""
from pathlib import Path
from html.parser import HTMLParser
import json,os,re
ROOT=Path(__file__).resolve().parents[2]
BASE=ROOT/'private/discovery-contact-review-20261205/task150-public-form-review'
class Visible(HTMLParser):
 def __init__(self):super().__init__();self.skip=0;self.parts=[];self.links=[]
 def handle_starttag(self,t,a):
  d=dict(a)
  if t in ('script','style','noscript'):self.skip+=1
  if t=='a' and d.get('href'):self.links.append(d['href'])
 def handle_endtag(self,t):
  if t in ('script','style','noscript'):self.skip=max(0,self.skip-1)
 def handle_data(self,d):
  if not self.skip and d.strip():self.parts.append(d.strip())
def read(group,name):
 a=Visible();a.feed((BASE/group/(name+'.response')).read_text());return a,' '.join(a.parts)
home,ht=read('dahlia','home');contact,ct=read('dahlia','contact');gca,gt=read('gca','member');interview,it=read('nicelynoted','interview')
phones=lambda t:list(dict.fromkeys(re.sub(r'\D','',p)[-10:] for p in re.findall(r'(?<!\d)(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]+\d{3}[ .-]+\d{4}(?!\d)',t)))
cp=phones(ct);gp=phones(gt)
owner=re.findall(r'Founded by\s+([A-Z][A-Za-z’-]+\s+[A-Z][A-Za-z’-]+)',ht)
emails=lambda t:list(dict.fromkeys(re.findall(r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b',t)))
proof={'phoneOnMerchantContact':cp,'phoneOnAssociationMember':gp,'sameBusinessPhones':sorted(set(cp)&set(gp)),'merchantFounderNames':list(dict.fromkeys(owner)),'founderAppearsInIndependentInterview':[n for n in owner if n.casefold() in it.casefold()],'associationLinksMerchantDomain':any('dahliapress.com' in u for u in gca.links),'memberTextMentionsMerchant':'dahlia press' in gt.lower(),'merchantEmails':emails(ct),'associationEmails':emails(gt),'socialLinks':list(dict.fromkeys(u for u in home.links+contact.links if any(h in u for h in ['facebook.com','instagram.com','linkedin.com','wa.me','whatsapp.com']))),'newAddressPublishedByMerchant':bool(re.search(r'83\s+Columbia',ht+' '+ct,re.I)),'sameMerchantSourceIsOneGroup':True,'buyerAuthority':'UNKNOWN','reachability':'UNKNOWN','supplierSelection':'UNKNOWN'}
path=BASE/'dahlia'/'cross-source-comparison.local.json'
if not path.exists():
 with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as file:json.dump(proof,file,indent=2)
else:assert json.loads(path.read_text())==proof
safe={k:len(v) if isinstance(v,list) else v for k,v in proof.items() if k not in ['merchantEmails','associationEmails','socialLinks']}
safe['merchantEmailCount']=len(proof['merchantEmails']);safe['associationEmailCount']=len(proof['associationEmails']);safe['officialSocialLinkCount']=len(proof['socialLinks'])
print(json.dumps(safe))
