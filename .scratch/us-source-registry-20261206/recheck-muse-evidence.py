"""Verify known public evidence, keeping all contact values in private files."""
import hashlib
import json
import os
from pathlib import Path
import re
import urllib.request
import urllib.robotparser
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[2]
PRIVATE = ROOT / 'private/discovery-contact-review-20261205/recheck-20261206'
WORK = Path(__file__).resolve().parent
person = json.loads((PRIVATE.parent / 'seventh-candidates.json').read_text())['candidates'][0]
previous = json.loads((PRIVATE.parent / 'muse-social-verification.json').read_text())
community = next(e for e in previous['evidence'] if '/community-resources' in e.get('url', ''))
emails = community.get('branded_email_field_locations_private', [])
assert len(emails) == 1 and isinstance(emails[0]['value'], str)
email = emails[0]['value']
assert re.fullmatch(r'[^\s@]+@brewedatmuse\.com', email, re.I)
results = []
private_results = []
checks = [
  ('GOVERNMENT_TENANT', person['source_url'], 'TDLR:TABS2027003554'),
  ('FIRST_PARTY_BUSINESS', 'https://www.brewedatmuse.com/community-resources', 'MUSE:WEBSITE'),
  ('SYNDICATED_OWNER_INTERVIEW', 'https://www.whatsopening.com/opening/muse-coffee-austin-tx', 'WHATNOW:ORIGINAL-INTERVIEW'),
]
for kind, url, group in checks:
    result = {'kind': kind, 'url': url, 'independenceKey': group,
              'observedAt': datetime.now(timezone.utc).isoformat()}
    try:
        if kind != 'GOVERNMENT_TENANT':
            origin = '/'.join(url.split('/')[:3])
            robots_url = origin + '/robots.txt'
            try:
                robots = urllib.request.urlopen(robots_url, timeout=25).read(200000).decode('utf-8', errors='replace')
            except urllib.error.HTTPError as e:
                if e.code != 404:
                    raise
                robots = ''
            parser = urllib.robotparser.RobotFileParser()
            parser.parse(robots.splitlines())
            if not parser.can_fetch('SignFlowReadOnlyValidation', url):
                result['state'] = 'NOT_ALLOWED'
                results.append(result)
                continue
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'SignFlowReadOnlyValidation/1.0'}), timeout=35) as response:
            raw = response.read(2_000_001)
        assert len(raw) <= 2_000_000
        text = raw.decode('utf-8', errors='replace')
        digest = 'sha256:' + hashlib.sha256(raw).hexdigest()
        filename = kind.lower() + '.response'
        path = PRIVATE / filename
        path.write_bytes(raw)
        os.chmod(path, 0o600)
        result.update(state='READ', rawHash=digest,
                      namedPersonMatches=person['name'].casefold() in text.casefold(),
                      telephoneMatches=re.sub(r'\D', '', person['phone']) in re.sub(r'\D', '', text),
                      publishedBrandEmailMatches=email.casefold() in text.casefold(),
                      targetStreetMatches='1212' in text,
                      targetUnitMatches='101' in text)
        private_results.append({**result, 'rawPath': str(path)})
    except Exception as error:
        result.update(state='UNAVAILABLE', errorType=type(error).__name__, httpStatus=getattr(error, 'code', None))
    results.append(result)

audit = {'items': results, 'phoneReachability': 'UNKNOWN', 'buyerAuthority': 'UNKNOWN',
         'supplierSelection': 'UNKNOWN', 'independentPhoneSourcesMatched': sum(r.get('telephoneMatches', False) for r in results),
         'independentBrandEmailSourcesMatched': sum(r.get('publishedBrandEmailMatches', False) for r in results),
         'instagramAndLinktree': 'PREVIOUS_NOT_ALLOWED_NOT_BYPASSED', 'outreach': False}
(WORK / 'muse-cross-source-recheck.json').write_text(json.dumps(audit, indent=2))
p = PRIVATE / 'verified-source-pointers.local.json'
p.write_text(json.dumps({'evidence': private_results, 'brandEmailCandidate': email}, indent=2))
os.chmod(p, 0o600)
print(json.dumps({'sourcesRead': sum(r['state']=='READ' for r in results), 'phoneSourcesMatched': audit['independentPhoneSourcesMatched'],
                  'brandEmailSourcesMatched': audit['independentBrandEmailSourcesMatched'], 'publishedAsValidContact': False,
                  'states': [r['state'] for r in results]}))
