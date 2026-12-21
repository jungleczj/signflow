import subprocess,json,pathlib,re
args=['vercel','logs','--project','prj_0oc4QarfoABD7I9OS5XbBjtl0GtG','--scope','signflow2','--environment','production','--since','2026-12-10T08:18:00Z','--until','2026-12-10T08:40:00Z','--limit','100','--json','--non-interactive']
out={'command':args,'rows':[]}
try:
 p=subprocess.run(args,capture_output=True,text=True,timeout=35)
 out['exitCode']=p.returncode
 for line in p.stdout.splitlines():
  try: row=json.loads(line)
  except: continue
  serialized=json.dumps(row)
  if '/api/billing/webhook' not in serialized: continue
  def walk(v):
   found=[]
   if isinstance(v,dict):
    for k,x in v.items():
     if isinstance(x,(dict,list)): found+=walk(x)
     elif re.search('timestamp|statusCode|method|requestPath|route|path|level',k,re.I) and isinstance(x,(str,int,float)):
      if 'path' in k.lower() or 'route' in k.lower():
       if str(x).startswith('/api/billing/'): found.append([k,str(x).split('?')[0]])
      elif len(str(x))<90: found.append([k,x])
   elif isinstance(v,list):
    for x in v: found+=walk(x)
   return found
  out['rows'].append({'fields':walk(row),'paddleCodes':sorted(set(re.findall('PADDLE_[A-Z_]+',serialized)))})
 out['totalJsonLines']=len(p.stdout.splitlines())
 out['stderrCodes']=sorted(set(re.findall(r'\b(?:error|forbidden|unauthorized|not_found|upgrade|login_required)\b',p.stderr,re.I)))
except subprocess.TimeoutExpired: out['status']='TIMEOUT_35_SECONDS'
pathlib.Path('.scratch/paddle-membership-repair-20261210/vercel-webhook-logs.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps(out))
