from pathlib import Path
import datetime,json,os,subprocess,sys
root=Path(__file__).resolve().parents[2]
prefix=root/".scratch/discovery-task-150/primary-release-package-v2-20261210"
source=root/".scratch/discovery-task-150/primary-release-v2-20261210"
name=sys.argv[1]
files=["src/lib/opportunities/discovery-archive-model.ts","src/lib/opportunities/discovery-archive-model.test.ts","src/lib/opportunities/contact-read-model.ts","src/lib/opportunities/contact-read-model.test.ts"]
vitest=["node",str(root/"node_modules/vitest/vitest.mjs"),"run"]
config=["--config",str(prefix)+".vitest.config.mjs","--configLoader","runner"]
commands={"targeted":vitest+[files[1],files[3]]+config,"fullweb":vitest+config,"typecheck":["node",str(root/"node_modules/typescript/bin/tsc"),"--noEmit"],"lint":["node",str(root/"node_modules/eslint/bin/eslint.js"),*files,"--max-warnings=0"],"format":["node",str(root/"node_modules/prettier/bin/prettier.cjs"),"--check",*files]}
cmd=commands[name];cwd=source/"apps/web"
env=os.environ.copy()
# Explicit cloud/real-job gates remain disabled. Never emit inherited credentials.
removed=[k for k in env if k.startswith("RUN_")]
for key in removed:env.pop(key)
if name=="lint":env["NODE_PATH"]=str(root/"node_modules/.pnpm/node_modules")
started=datetime.datetime.now(datetime.timezone.utc).isoformat()
r=subprocess.run(cmd,cwd=cwd,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
log=Path(str(prefix)+f".{name}.log");log.write_text(r.stdout)
record={"label":"OBSERVED","command":cmd,"cwd":str(cwd),"startedAt":started,"endedAt":datetime.datetime.now(datetime.timezone.utc).isoformat(),"explicitRealRunFlagsDisabled":True,"exitCode":r.returncode,"log":str(log)}
if name=="lint":record["environmentOverride"]={"NODE_PATH":env["NODE_PATH"]}
Path(str(prefix)+f".{name}.json").write_text(json.dumps(record,indent=2)+"\n")
print(r.stdout if name!="fullweb" else "\n".join(r.stdout.splitlines()[-24:]))
print(json.dumps(record));sys.exit(r.returncode)
