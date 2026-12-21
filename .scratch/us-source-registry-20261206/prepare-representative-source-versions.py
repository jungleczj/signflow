"""Version only the eight previously URL-only representative portal entries.

Official guide text was independently read through the web tool. This upgrades
documentation verification, never technical access, license approval or coverage.
"""
import json
from pathlib import Path
import hashlib
import runpy
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[2]
WORK = Path(__file__).resolve().parent
entries = json.loads((WORK / 'representative-source-guides.json').read_text())
literal = runpy.run_path(str(ROOT / 'scripts/contacts/build-discovery-archive.py'))['literal']
observed = datetime.now(timezone.utc).isoformat()
sql = ['begin;', "set local statement_timeout='15s';"]
for entry in entries:
    evidence = {**entry, 'observedAt': observed, 'verificationMethod': 'Official government guide content read via web tool; no record stream test', 'apiReadValidated': False}
    sql.append('''insert into private.discovery_source_catalog (
source_key,source_version,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,
access_method,publication_stage,update_frequency,verification,status,permission_status,permission_url,
sample_readable,early_lead_ready,limitations,configuration,checked_at,actor_key)
select source_key,2,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,
access_method,publication_stage,update_frequency,'VERIFIED_CONTENT','VERIFIED',permission_status,permission_url,
sample_readable,false,'''+literal(entry['finding'])+''', configuration||'''+literal(json.dumps({'officialGuideVerification': evidence}))+'''::jsonb,
'''+literal(observed)+''','system:reviewed-public-discovery:20261206'
from private.discovery_source_catalog where source_key='''+literal(entry['sourceKey'])+''' and source_version=1
on conflict(source_key,source_version) do nothing;''')
sql.append('commit;')
p = WORK / 'representative-source-versions.sql'
p.write_text('\n'.join(sql)+'\n')
print(json.dumps({'scoped_source_keys':len(entries),'new_versions_at_most':len(entries),'new_cities':0,'auto_active_sources_added':0,'sql_sha256':hashlib.sha256(p.read_bytes()).hexdigest()}))
