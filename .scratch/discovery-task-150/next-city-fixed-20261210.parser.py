"""Offline Denver source audit; never turns a commercial class into a shop lead."""
import datetime


def _date(value):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    try:
        return datetime.datetime.fromtimestamp(value / 1000, datetime.timezone.utc).date().isoformat()
    except (ValueError, OverflowError, OSError):
        return None


def audit(payload, *, since, through):
    datetime.date.fromisoformat(since)
    datetime.date.fromisoformat(through)
    if since >= through or not isinstance(payload, dict) or not isinstance(payload.get('features'), list):
        raise ValueError('DENVER_SNAPSHOT_CONTRACT_INVALID')
    records = []
    for feature in payload['features']:
        row = feature.get('attributes') if isinstance(feature, dict) else None
        if not isinstance(row, dict):
            continue
        received = _date(row.get('DATE_RECEIVED'))
        if received is None or not since <= received < through:
            continue
        contractor = row.get('CONTRACTOR_NAME')
        fact = None
        if isinstance(contractor, str) and contractor.strip():
            fact = {
                'value': contractor,
                'fieldSelector': 'CONTRACTOR_NAME',
                'sourceRole': 'CONTRACTOR_COMPANY',
                'confidenceScore': None,
                'purchasingAuthority': 'UNKNOWN',
                'supplierSelection': 'UNKNOWN',
                'reachability': 'UNKNOWN',
                'contactChannelStatus': 'NO_PHONE_OR_EMAIL_FIELD_IN_THIS_EXPORT',
            }
        records.append({
            'recordId': row.get('PERMIT_NUM'),
            'objectId': row.get('OBJECTID'),
            'receivedOn': received,
            'receivedDateSemantics': 'SOURCE_DATE_RECEIVED_NOT_A_CONFIRMED_COMPLETE_APPLICATION_DATE',
            'issuedOn': _date(row.get('DATE_ISSUED')),
            'sourceStage': 'ISSUED_ONLY',
            'sourceClass': row.get('CLASS'),
            'address': row.get('ADDRESS'),
            'unit': row.get('ADDRESS_UNIT'),
            'qualification': 'STOREFRONT_UNCONFIRMED',
            'plannedUse': None,
            'originalContractorFact': fact,
            'originalDetails': 'NOT_RUN',
            'publicAttachments': 'NOT_RUN',
            'signApplicationScope': 'NOT_CHECKED',
        })
    return {'records': records, 'limitedSnapshot': payload.get('exceededTransferLimit') is True}
