"""Private Austin PR original subjects; no IO, confidence or channel inference.

OWNER/OTHER are original column groups, not explicit job titles. OTHER remains
PERMIT_CONTACT; it never implies applicant, tenant, business owner or buyer.
Only known API fields are mapped. The row's lack of dedicated phone/email
columns says nothing about the unread portal Contacts or public attachments.
"""
import re
from urllib.parse import parse_qs, urlsplit
from primary_source_rows import _subject

RULE_VERSION='austin-pr-primary-fields-v1'
SOURCE_KEY='TX-AUSTIN-PLAN-REVIEW'


def parse_austin_primary_row(row):
    if not isinstance(row,dict):raise ValueError('PRIMARY_SOURCE_ROW_INVALID')
    record_id=row.get('folderrsn')
    if not isinstance(record_id,str) or not re.fullmatch(r'[0-9]{1,20}',record_id):
        raise ValueError('PRIMARY_SOURCE_RECORD_ID_REQUIRED')
    subjects=[]
    for group,role in (('owner','PROPERTY_OWNER'),('other','PERMIT_CONTACT')):
        item=_subject(row,role,names=(group+'_full_name',),business=group+'_organization_name')
        if item:
            item.update(sourceRoleGroup=group,roleBasis='ORIGINAL_FIELD_GROUP')
            subjects.append(item)
    link=row.get('web_link');url=link.get('url') if isinstance(link,dict) else None
    links=[];state='NO_PUBLISHED_LINK_FIELD'
    if isinstance(url,str) and url.strip():
        state='UNVERIFIED_RECORD_RELATION'
        try:
            parts=urlsplit(url);query=parse_qs(parts.query,keep_blank_values=True)
            if (parts.scheme=='https' and parts.netloc=='abc.austintexas.gov' and not parts.fragment
                    and parts.path=='/web/permit/public-search-other'
                    and query=={'t_detail':['1'],'t_selected_folderrsn':[record_id]}):
                links=[{'surface':'DETAIL','url':url,'fieldSelector':'$.web_link.url','outcome':'NOT_RUN'}]
                state='PUBLISHED_RECORD_DETAIL'
        except ValueError:pass
    return {'ruleVersion':RULE_VERSION,'sourceKey':SOURCE_KEY,'recordId':record_id,
        'subjects':subjects,'subjectState':'FOUND' if subjects else 'NO_SUBJECT_FIELDS',
        'contacts':[],'contactState':'NO_CONTACT_FIELDS','mappedChannelFields':[],
        'links':links,'linkState':state,'extractionMethod':'FIXED_ORIGINAL_API_FIELDS',
        'detailsStatus':'NOT_RUN','contactsStatus':'NOT_RUN','attachmentsStatus':'NOT_RUN',
        'missingFields':[],'needsExternalLookup':False,'confidenceCalculated':False}
