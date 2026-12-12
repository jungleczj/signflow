"""Offline fixed-source identity review. No network, SQL, publication or outreach.

Use an immutable capture manifest with exact original rawFile/hash/UTC metadata
and a private JSON target {address, unit}. Output contains personal source
values and must be a new file inside an existing private0700 directory. Only
safe counts are printed; replay never claims current-tenant verification.
"""
import argparse,json,os
from pathlib import Path
import stat
from little_rock_license_fields import CSV_URL,lookup_license_csv


def _json(path,limit):
    with path.open('rb') as handle:body=handle.read(limit+1)
    if len(body)>limit:raise ValueError('LITTLE_ROCK_REVIEW_INPUT_LIMIT')
    return json.loads(body)


def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    for name in ('capture-manifest','raw-directory','target','private-output'):
        parser.add_argument('--'+name,required=True,type=Path)
    args=parser.parse_args(argv)
    manifest=_json(args.capture_manifest,100_000)
    if not isinstance(manifest,list):raise ValueError('LITTLE_ROCK_REVIEW_CAPTURE_MANIFEST')
    captures=[c for c in manifest if isinstance(c,dict) and c.get('url')==CSV_URL]
    if len(captures)!=1:raise ValueError('LITTLE_ROCK_REVIEW_EXACT_CAPTURE_REQUIRED')
    capture=captures[0];name=capture.get('rawFile')
    if not isinstance(name,str) or name in ('','.','..') or Path(name).name!=name:
        raise ValueError('LITTLE_ROCK_REVIEW_CAPTURE_PATH')
    raw=args.raw_directory/name
    if raw.is_symlink() or not raw.is_file():raise ValueError('LITTLE_ROCK_REVIEW_CAPTURE_PATH')
    parent=args.private_output.parent
    if not parent.is_dir() or stat.S_IMODE(parent.stat().st_mode)&0o077:
        raise ValueError('LITTLE_ROCK_REVIEW_PRIVATE_OUTPUT_REQUIRED')
    target=_json(args.target,4096)
    if not isinstance(target,dict):raise ValueError('LITTLE_ROCK_REVIEW_TARGET')
    with raw.open('rb') as handle:body=handle.read(16_000_001)
    result=lookup_license_csv(body,capture,target_address=target.get('address'),target_unit=target.get('unit'))
    result.update(publicationStatus='CANDIDATE_NOT_VERIFIED',cloudWrites=0)
    content=json.dumps(result,sort_keys=True,ensure_ascii=True).encode()
    with os.fdopen(os.open(args.private_output,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:
        handle.write(content);handle.flush();os.fsync(handle.fileno())
    fd=os.open(parent,os.O_RDONLY)
    try:os.fsync(fd)
    finally:os.close(fd)
    print(json.dumps({'sourceKey':result['sourceKey'],'rawHash':result['rawHash'],
        'snapshotRows':result['rowCount'],'matchCount':len(result['matches']),
        'publicationStatus':result['publicationStatus'],'cloudWrites':0}))


if __name__=='__main__':
    try:main()
    except (OSError,ValueError,TypeError,KeyError) as error:
        print(json.dumps({'outcome':'UNAVAILABLE','errorClass':type(error).__name__,'cloudWrites':0}))
        raise SystemExit(2) from None
