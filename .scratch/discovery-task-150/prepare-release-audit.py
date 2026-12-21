"""Export HEAD plus explicit Discovery changes for an isolated build audit.

Does not change the worktree, Git index, commits, remote or installed packages.
Shared third-party dependencies remain read-only links; workspace package links
point into the export, so unrelated dirty source cannot satisfy an import.
"""
from pathlib import Path
import hashlib,io,json,os,shutil,subprocess,tarfile

ROOT=Path(__file__).resolve().parents[2]
OUT=Path('/private/tmp/signflow-discovery-release-audit-20261207')
assert not OUT.exists(), 'Release audit export already exists; inspect before reuse.'
OUT.mkdir(mode=0o700)
archive=subprocess.run(['git','archive','HEAD'],cwd=ROOT,check=True,stdout=subprocess.PIPE).stdout
with tarfile.open(fileobj=io.BytesIO(archive)) as bundle:
    bundle.extractall(OUT,filter='data')

owned=[]
for directory in ['apps/web/app/opportunities','apps/web/src/lib/opportunities','scripts/contacts']:
    for path in (ROOT/directory).rglob('*'):
        if path.is_file() and path.suffix in ('.ts','.tsx','.css','.json','.py','.txt') and '__pycache__' not in path.parts:
            owned.append(str(path.relative_to(ROOT)))
for directory in ['merchant-contacts','merchant-directory-contacts','permit-contacts','public-business-contacts','opportunities/adopt','opportunities/discover','opportunities/regions']:
    owned += [str(p.relative_to(ROOT)) for p in (ROOT/'apps/web/app/api'/directory).rglob('*.ts')]
owned += ['.gitignore','AGENTS.md','apps/web/app/application-shell.test.ts','apps/web/app/api/public-opportunities/route.ts','apps/web/app/api/sources/sync/route.ts',
 'apps/web/app/projects/new/new-project-form.tsx','apps/web/app/projects/new/page.tsx',
 'apps/web/app/projects/new/opportunity-project-fields.ts','apps/web/app/projects/new/opportunity-project-fields.test.ts',
 'apps/web/src/lib/projects/opportunity-conversion.test.ts',
 'apps/web/src/lib/sources/public-archive-loader.ts',
 'apps/web/src/lib/sources/public-opportunity-http.ts','apps/web/src/lib/sources/public-opportunity-http.test.ts',
 'apps/web/src/lib/sources/public-opportunity-service.ts','apps/web/src/lib/sources/public-opportunity-service.test.ts',
 'apps/web/src/lib/sources/sync-http.ts','apps/web/src/lib/sources/sync-http.test.ts',
 'apps/web/src/lib/sources/recent-sync-service.ts','apps/web/src/lib/sources/recent-sync-service.test.ts',
 'apps/ingest-worker/src/database-port.ts','apps/ingest-worker/src/database-port.test.ts',
 'apps/ingest-worker/src/run-source.ts','apps/ingest-worker/src/run-source.test.ts',
 'packages/opportunity-core/package.json','packages/opportunity-core/src/scoring.ts',
 'packages/opportunity-core/src/normalization.ts','packages/opportunity-core/src/normalization-time.test.ts',
 'packages/opportunity-core/src/score-breakdown.ts','packages/opportunity-core/src/score-breakdown.test.ts',
 'packages/opportunity-core/src/score-policy.ts']
for path in owned:
    source=ROOT/path
    assert source.is_file() and not source.is_symlink() and not path.startswith('private/')
    target=OUT/path;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(source,target)

# Use exactly installed third-party versions without install/build-script calls.
workspace={}
for group in ('apps','packages'):
    for manifest in (OUT/group).glob('*/package.json'):
        name=json.loads(manifest.read_text()).get('name')
        if name and name.startswith('@signflow/'):
            workspace[name.split('/')[1]]=manifest.parent
def dependency_links(relative):
    source=ROOT/relative/'node_modules'
    if not source.exists():return
    target=OUT/relative/'node_modules';target.mkdir(exist_ok=True)
    for entry in source.iterdir():
        if entry.name=='@signflow':continue
        os.symlink(entry.resolve(),target/entry.name,target_is_directory=entry.is_dir())
    scope=target/'@signflow';scope.mkdir(exist_ok=True)
    for name,path in workspace.items():os.symlink(path,scope/name,target_is_directory=True)
for relative in ['.']+[str(path.relative_to(OUT)) for path in workspace.values()]:dependency_links(relative)

files=sorted(set(owned))
summary={'head':subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(),
 'snapshot':str(OUT),'ownedFileCount':len(files),'files':files,
 'fileHashes':{path:hashlib.sha256((OUT/path).read_bytes()).hexdigest() for path in files},
 'unrelatedDirtySourceCopied':False,'privateResearchOrCredentialsCopied':False,
 'workspaceDependenciesResolveInsideExport':all((OUT/'apps/web/node_modules/@signflow'/name).resolve()==path for name,path in workspace.items()),
 'databaseDeploymentTriggered':False,'actualProjectCreationVerified':False,'task150Complete':False}
path=ROOT/'.scratch/discovery-task-150/release-audit-manifest.json'
path.write_text(json.dumps(summary,indent=2)+'\n')
(ROOT/'.scratch/discovery-task-150/release-source-paths.txt').write_text('\n'.join(files)+'\n')
print(json.dumps({k:v for k,v in summary.items() if k not in ('files','fileHashes')}))
