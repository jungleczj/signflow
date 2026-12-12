"""Review only official directory links before approving a record lookup. No hidden form data retained."""
from pathlib import Path
from hashlib import sha256
from urllib.parse import urljoin,urlsplit
import json,re,sys
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts/contacts'))
from run_primary_contacts import PublicOriginalTransport
from primary_application_fields import Document
base=root/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
class Directory(PublicOriginalTransport):
    def capture(self,e):
        # Store no HTML, cookies, session fields or hidden inputs.
        self.captures+=1
        self.save('request-'+str(self.captures)+'.json',json.dumps(dict(
            url=e['url'],observedAt=e['observedAt'],status=e['status'],hash=sha256(e['body']).hexdigest(),
            rawProofReady=False,kind=e['kind'])).encode())
urls={'home':'https://dbs.lacity.gov/','records':'https://prism.dbs.lacity.gov/'}
def check(name):
    url=urls[name]
    s={'configuration':{'primaryContactRecipe':{'requestLimit':2}}}
    t=Directory(base/('directory-'+name),s,{'url':url})
    r=t(url,timeout_seconds=15,max_bytes=1000000,follow_redirects=False)
    result=dict(directory=name,requests=t.requests,status=r.get('status'),state=r.get('outcome'),stops=t.stops,failures=t.failures)
    if r.get('status')==200 and 'html' in r.get('contentType','').lower():
        nodes=list(Document(r['body']).root.walk())
        links=sorted({urljoin(url,n.attrs['href']) for n in nodes if n.tag=='a' and n.attrs.get('href')
            and re.search('permit status|permit and inspection|records search|permit.*report|record.*search|online building records',n.text(),re.I)})
        links=[l for l in links if urlsplit(l).scheme=='https' and urlsplit(l).hostname.endswith('.lacity.gov') and not urlsplit(l).query]
        result.update(links=links,formCount=sum(n.tag=='form' for n in nodes))
    t.save('report.json',json.dumps(result).encode())
    return result
if __name__=='__main__':
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(2) as pool:
        for item in pool.map(check,urls):print(json.dumps(item))
