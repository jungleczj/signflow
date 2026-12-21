import subprocess,json,pathlib
args=['vercel','inspect','signflow-gilt.vercel.app','--scope','signflow2','--json','--non-interactive']
out={'command':args}
try:
 p=subprocess.run(args,capture_output=True,text=True,timeout=35)
 out['exitCode']=p.returncode
 if p.returncode==0:
  d=json.loads(p.stdout)
  out['deployment']={k:d.get(k) for k in ['id','url','readyState','target','projectId']}
  out['source']={k:v for k,v in d.get('meta',{}).items() if k in ['githubCommitSha','githubCommitRef','gitCommitSha','gitCommitRef']}
except subprocess.TimeoutExpired: out['status']='TIMEOUT_35_SECONDS'
except Exception as e: out['status']=type(e).__name__
pathlib.Path('.scratch/paddle-membership-repair-20261210/production-deployment.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps(out))
