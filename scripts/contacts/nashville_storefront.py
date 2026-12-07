"""Reviewed Nashville application semantics; no network or contact extraction.

Date_Entered is the source's entry day, not a fabricated submission timestamp.
A positive result is an early candidate, not proof that procurement is open.
"""
from datetime import datetime, timezone, date
import re

def review_pending_storefront(row, since: date, through: date):
    if row.get('Per_Ty') not in ('CACR', 'CACT', 'CACA'):
        return None
    if row.get('Date_Issued') is not None:
        return None
    entered = row.get('Date_Entered')
    if not isinstance(entered, (int, float)) or isinstance(entered, bool):
        return None
    day = datetime.fromtimestamp(entered / 1000, timezone.utc).date()
    if not since <= day < through:
        return None
    subtype = str(row.get('Permit_Subtype_Description') or '')
    scope = str(row.get('Purpose') or '')
    if not re.search(r'restaurant|retail|salon|bakery|coffee', subtype, re.I):
        return None
    # A kitchen in a hotel, office fit-out or U&O-only filing is not evidence
    # of a new customer-facing shop in this first reviewed Nashville cohort.
    if re.search(r'\b(?:hotel|medical|residential|office only)\b|no (?:construction|work)|work currently not proposed|use (?:and|&) occupancy only|previously constructed|existing tenant|existing restaurant', scope, re.I):
        return None
    if not re.search(r'new tenant|change (?:of |in )?use|new (?:retail|restaurant|coffee|salon)', scope, re.I):
        return None
    if not re.search(r'interior (?:renovation|alteration)|tenant improvement|build.?out|finish.?out|new partitions|renovations', scope, re.I):
        return None
    address = row.get('Address')
    if not isinstance(address, str) or not address.strip():
        return None
    kind = 'retail' if re.search('retail', subtype, re.I) else 'restaurant' if re.search('restaurant', subtype, re.I) else 'shop'
    # Do not project source Purpose verbatim: it can contain personal POC data.
    return {'appliedOn': day.isoformat(), 'dateSemantics': 'SOURCE_ENTRY_DAY',
            'plannedUse': f'New {kind} storefront tenant interior renovation',
            'publicScope': f'Interior renovation for a new {kind} tenant.',
            'supplierSelection': 'UNKNOWN', 'buyerAuthority': 'UNKNOWN'}
