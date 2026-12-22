"""Pure registered DynamicPortal anonymous application-number lookup contract.

Uses only the actual public form action/event and transient form state. The
caller owns the independently captured report's application-number binding.
No login, wildcard, person/address search or state value is ever logged here.
"""
from html.parser import HTMLParser
from urllib.parse import urljoin,urlsplit,parse_qs
import re
from accela_public_search import _Defaults

ORIGIN='https://www.muni.org'
PATH='/PermitCenter/Views/CDR/GeneralLookUp.aspx'
PROFILES={
 'ANCHORAGE':(ORIGIN,PATH,r'[A-Z]\d{2}-\d{3,6}'),
 'LITTLE_ROCK':('https://permitpayment.littlerock.gov','/ips_PD/Views/CDR/GeneralLookUp.aspx',r'\d{9}'),
 'WICHITA':('https://mabcdportal.sedgwickcounty.org','/Views/CDR/GeneralLookUp.aspx',r'BLD\d{4}-\d{5}'),
}
CONTROL='ApplicationNumberTab$ApplicationNumberSearchControl1$TextBoxApplicationNumber'
EVENT='ApplicationNumberTab$ApplicationNumberSearchControl1$ApplicationNumberSearchButton'
def check(ok,code):
 if not ok:raise ValueError('DYNAMICPORTAL_'+code)

def _profile(profile):
 check(isinstance(profile,str) and profile in PROFILES,'PROFILE')
 return PROFILES[profile]

class SearchForm(HTMLParser):
 def __init__(self):super().__init__();self.forms=[];self.events=[];self.challenge=False
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag=='form':self.forms.append(a)
  if tag=='a' and a.get('id','').endswith(EVENT.replace('$','_')):
   event=re.search(r'WebForm_PostBackOptions\("([^"]+)"',a.get('href',''))
   if event:self.events.append(event[1])
  if tag in ('input','iframe','div') and re.search('captcha|cf-chl|login|password',a.get('id','')+' '+a.get('type',''),re.I):self.challenge=True

def application_search(body,page_url,application_number,*,profile='ANCHORAGE'):
 origin,path,number_pattern=_profile(profile)
 check(isinstance(body,bytes) and 0<len(body)<=2000000,'BODY')
 url=urlsplit(page_url)
 check(url.scheme+'://'+url.netloc==origin and url.path==path and not url.fragment,'PUBLIC_ORIGIN')
 check(isinstance(application_number,str) and re.fullmatch(number_pattern,application_number),'APPLICATION_NUMBER')
 parser=SearchForm();text=body.decode('utf-8','replace');parser.feed(text)
 check(not parser.challenge and len(parser.forms)==1 and len(parser.events)==1,'FORM_OR_ACCESS')
 form=parser.forms[0];target=urljoin(page_url,form.get('action',''))
 parts=urlsplit(target)
 check(form.get('method','').lower()=='post' and parts.scheme+'://'+parts.netloc==origin and parts.path==path
  and parse_qs(parts.query)==dict(tab=['0'],apID=['0']) and not parts.fragment,'SEARCH_ACTION')
 defaults=_Defaults();defaults.feed(text);values=defaults.values
 fields=[k for k in values if k.endswith(CONTROL)]
 check(len(fields)==1 and parser.events[0].endswith(EVENT),'APPLICATION_CONTROL')
 check(all(k in values for k in ('__VIEWSTATE','__EVENTVALIDATION')),'STATE_PRESENT')
 values[fields[0]]=application_number
 values.update(__EVENTTARGET=parser.events[0],__EVENTARGUMENT='')
 check(len(values)<=100 and sum(len(k)+len(v) for k,v in values.items())<=1000000,'FORM_BUDGET')
 return dict(url=target,form=values,application_number=application_number,method='POST')

def application_detail(body,page_url,application_number,*,profile='ANCHORAGE'):
 origin,path,number_pattern=_profile(profile)
 from primary_application_fields import Document
 check(isinstance(body,bytes) and 0<len(body)<=2000000,'BODY')
 check(isinstance(application_number,str) and re.fullmatch(number_pattern,application_number),'APPLICATION_NUMBER')
 parsed=urlsplit(page_url)
 check(parsed.scheme+'://'+parsed.netloc==origin and parsed.path==path and not parsed.fragment,'PUBLIC_ORIGIN')
 root=Document(body).root
 anchors=[n for n in root.walk() if n.tag=='a' and n.text()==application_number]
 check(len(anchors)==1,'EXACT_RESULT')
 match=re.fullmatch(r"javascript:__doPostBack\('([^']+)',''\)",anchors[0].attrs.get('href',''))
 check(match is not None and re.fullmatch(r'ctl00\$ctl00\$ContentPlaceHolder1\$middlecolumn\$LookupTC\$SearchResultTab\$LookupResultsGrid\$ctl\d{2}\$ApplicationNumberLink',match[1]),'READONLY_DETAIL_EVENT')
 forms=[n for n in root.walk() if n.tag=='form'];check(len(forms)==1,'FORM_OR_ACCESS')
 action=urljoin(page_url,forms[0].attrs.get('action',''));url=urlsplit(action)
 check(forms[0].attrs.get('method','').lower()=='post' and url.scheme+'://'+url.netloc==origin and url.path==path
  and parse_qs(url.query)==dict(tab=['0'],apID=['0']) and not url.fragment,'SEARCH_ACTION')
 defaults=_Defaults();defaults.feed(body.decode('utf-8','replace'));values=defaults.values
 check(all(k in values for k in ('__VIEWSTATE','__EVENTVALIDATION')),'STATE_PRESENT')
 values.update(__EVENTTARGET=match[1],__EVENTARGUMENT='')
 check(len(values)<=100 and sum(len(k)+len(v) for k,v in values.items())<=1000000,'FORM_BUDGET')
 return dict(url=action,form=values,application_number=application_number,method='POST')

def parse_application_detail(body,page_url,application_number,*,profile='ANCHORAGE'):
 """Extract literal original fields; missing application date is not issue date."""
 from primary_application_fields import Document
 origin,path,number_pattern=_profile(profile)
 parsed=urlsplit(page_url)
 check(parsed.scheme+'://'+parsed.netloc==origin and parsed.path==path and not parsed.fragment,'PUBLIC_ORIGIN')
 check(isinstance(body,bytes) and 0<len(body)<=2000000 and isinstance(application_number,str)
  and re.fullmatch(number_pattern,application_number),'DETAIL_INPUT')
 prefix='ctl00_ctl00_ContentPlaceHolder1_middlecolumn_ApplicationDetailControl1_TabContainer1_ApplicationDetailTab_'
 columns={'LabelProjectName':'projectName','LabelApplicationType':'applicationType','LabelApplicationNumber':'applicationNumber',
   'LabelSiteLocation':'siteLocation','LabelIssueDate':'issuedDateText','LabelDescriptionOfWork':'description',
   'LabelMilestone':'status','LabelLegalOccupancy':'legalOccupancy','LabelDeclaredValue':'declaredValueText'}
 root=Document(body).root;result={}
 for label,field in columns.items():
  nodes=[n for n in root.walk() if n.tag=='span' and n.attrs.get('id')==prefix+label]
  # The Little Rock template may omit the project name and issue date.
  optional_field=profile=='LITTLE_ROCK' and label in ('LabelProjectName','LabelIssueDate')
  check(len(nodes)==1 or optional_field and not nodes,'DETAIL_FIELD_SHAPE')
  result[field]=(nodes[0].text() or None) if nodes else None
 check(result['applicationNumber']==application_number,'DETAIL_APPLICATION')
 result.update(applicationDate=None,applicationDateStatus='NOT_PUBLISHED_IN_MAPPED_FIELDS',
   originalContacts=[],contactState='NO_DEDICATED_FIELDS_IN_THIS_DETAIL',attachments='NOT_RUN',
   contactsTab='NOT_RUN',storefrontStatus='NEEDS_REVIEW',confidenceCalculated=False)
 return result
