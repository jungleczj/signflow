"""Anonymous route probes; never print cookies, OAuth state, code or tokens."""
import json,ssl,urllib.request,urllib.error,urllib.parse
from pathlib import Path
import certifi

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None

def opener(local=False):
    return urllib.request.build_opener(urllib.request.ProxyHandler({} if local else {'https':'http://127.0.0.1:7897'}),urllib.request.HTTPSHandler(context=ssl.create_default_context(cafile=certifi.where())),NoRedirect())

def read(client,url):
    try:return client.open(url,timeout=30)
    except urllib.error.HTTPError as error:return error

result={'boundary':'ANONYMOUS_REAL_HTTP_NO_PROVIDER_LOGIN_OR_TENANT_WRITE','routes':[]}
for origin in ('http://localhost:3000','https://signflow.cn'):
    client=opener(origin.startswith('http:'))
    for path in ('/auth/google/start?next=%2Fopportunities','/auth/callback'):
        response=read(client,origin+path)
        location=urllib.parse.urlsplit(response.headers.get('location',''))
        params=urllib.parse.parse_qs(location.query)
        row={'origin':origin,'path':path,'status':response.status,'redirectOrigin':location.scheme+'://'+location.netloc,'redirectPath':location.path}
        assert response.status==307,row
        if path.startswith('/auth/google/start'):
            row['callback']=params.get('redirect_to',[None])[0]
            assert row['callback']==origin+'/auth/callback?next=%2Fopportunities',row
            assert row['redirectOrigin']=='https://cqgahycxekkmjgowwldo.supabase.co',row
        else:assert row['redirectOrigin']==origin and row['redirectPath']=='/login',row
        result['routes'].append(row)
client=opener()
for path in ('/','/onboarding','/opportunities','/api/public-opportunities'):
    response=read(client,'https://signflow.cn'+path)
    row={'origin':'https://signflow.cn','path':path,'status':response.status}
    assert response.status==200,row
    if path=='/api/public-opportunities':
        body=json.load(response);row['itemCount']=len(body.get('items',[]));row['state']=body.get('state')
        assert row['itemCount']>0,row
    result['routes'].append(row)
result['status']='PASS'
Path(__file__).with_name('http-result.json').write_text(json.dumps(result,indent=2))
print(json.dumps(result))
