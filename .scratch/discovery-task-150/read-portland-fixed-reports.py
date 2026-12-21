"""Normal public Portland reports, persisted bounded request history."""
from pathlib import Path
from datetime import datetime, timezone
from hashlib import sha256
import json, os, re, sys, urllib.parse
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport
OUT=ROOT/'private/discovery-contact-review-20261205/task150-portland-fixed-reports-20261207'
REPORT=ROOT/'.scratch/discovery-task-150/portland-fixed-source-review-20261207.json'
HOST='https://www.portlandmaps.com'

def main():
    result={'origin':HOST,'priorRequestAttempts':1,'cloudWrites':0,'sourceActivations':0,'contactsPublished':0}
    transport=PublicReadTransport(OUT,request_limit=11)
    try:
        transport.prepare(HOST+'/reports/')
        response=transport.read(HOST+'/reports/')
        transport.capture({**response,'url':HOST+'/reports/','kind':'PUBLIC_REPORT_UI'})
        if response['status']!=200:raise ValueError('REPORT_HTTP_'+str(response['status']))
        text=response['body'].decode()
        scripts=list(dict.fromkeys(re.findall(r'<script[^>]+src=["\x27]([^"\x27]+)',text,re.I)))
        own=[urllib.parse.urljoin(HOST+'/reports/',s) for s in scripts if urllib.parse.urlsplit(urllib.parse.urljoin(HOST+'/reports/',s)).netloc=='www.portlandmaps.com']
        result.update(outcome='PUBLIC_REPORT_SHELL_READ',scripts=own)
        # Public client code supplies the documented export endpoints/parameters.
        for url in own:
            if not any(s in url.lower() for s in ('report','main','app')) or transport.requests>=10:continue
            raw=transport.read(url);transport.capture({**raw,'url':url,'kind':'PUBLIC_UI_SCRIPT'})
            if raw['status']!=200:raise ValueError('SCRIPT_HTTP_'+str(raw['status']))
        result['scriptsRead']=sum(row.get('kind')=='PUBLIC_UI_SCRIPT' for row in transport.manifest)
    except Exception as error:
        result.update(outcome='STOPPED',reason=str(error) if isinstance(error,ValueError) else type(error).__name__)
    result['requests']=transport.requests;result['cumulativeRequestAttempts']=transport.requests+1
    REPORT.write_text(json.dumps(result,indent=2));print(json.dumps(result))

if __name__=='__main__':main()
