import unittest,json
from datetime import date
from energov_public_search import payload,validate_post
from run_discovery import ScanError

class PublicSearchContract(unittest.TestCase):
 def fixture(self):
  c=dict(ContactId=None,Address=None,ParcelNumber=None,Description=None,
    ApplyDateFrom=None,ApplyDateTo=None,PageNumber=0,PageSize=0,SortBy=None,SortAscending=False)
  return dict(SearchModule=1,FilterModule=1,PermitCriteria=dict(c),PlanCriteria=dict(c),
    PageNumber=0,PageSize=0,SortBy=None,SortAscending=False,Keyword=None,ExactMatch=False)
 def test_does_not_replace_application_time_with_issue_or_update(self):
  original=self.fixture();p=payload(original,'Permit',date(2026,11,14),date(2026,12,14),size=10)
  self.assertEqual(p['SearchModule'],1)
  self.assertEqual(p['FilterModule'],2)
  self.assertEqual(p['PermitCriteria']['ApplyDateFrom'],'2026-11-14T00:00:00')
  self.assertEqual(p['PermitCriteria']['ApplyDateTo'],'2026-12-13T23:59:59')
  self.assertIsNone(original['PermitCriteria']['ApplyDateFrom'])
  self.assertEqual(validate_post('https://css.dmgov.org/EnerGov_Prod/selfservice/api/energov/search/search',
      json.dumps(p).encode()),p)
 def test_plan_module_and_bounded_scope(self):
  p=payload(self.fixture(),'Plan',date(2026,12,1),date(2026,12,14))
  self.assertEqual(p['SearchModule'],1)
  self.assertEqual(p['FilterModule'],3)
  self.assertEqual(p['PlanCriteria']['SortBy'],'PlanNumber.keyword')
  for args in [('Person',date(2026,12,1),date(2026,12,14)),('Permit',date(2026,1,1),date(2026,12,14))]:
   with self.assertRaises(ScanError):payload(self.fixture(),*args)
  with self.assertRaises(ScanError):payload(self.fixture(),'Permit',date(2026,12,1),date(2026,12,14),size=101)
 def test_no_write_or_auth_post_and_no_contact_lookup(self):
  for url in ['https://css.dmgov.org/api/user/token','https://css.dmgov.org/api/energov/permit/save',
    'https://css.dmgov.org/api/energov/search/search/other']:
   with self.assertRaises(ScanError):validate_post(url,b'{}')
  p=self.fixture();p['PermitCriteria']['ContactId']='specific-person'
  with self.assertRaises(ScanError):payload(p,'Permit',date(2026,12,1),date(2026,12,14))
 def test_transport_requires_explicit_readonly_method(self):
  from run_discovery import PublicReadTransport
  self.assertTrue(callable(getattr(PublicReadTransport,'read_energov_search',None)))
 def test_post_uses_existing_dns_origin_robots_and_denial_gates(self):
  from run_discovery import PublicReadTransport
  from urllib.parse import urlsplit
  from urllib.robotparser import RobotFileParser
  from urllib.error import HTTPError
  from unittest.mock import patch,MagicMock
  import io
  url='https://css.dmgov.org/EnerGov_Prod/selfservice/api/energov/search/search'
  body=json.dumps(payload(self.fixture(),'Permit',date(2026,11,14),date(2026,12,14))).encode()
  t=object.__new__(PublicReadTransport);t.requests=0;t.request_limit=2;t.stopped=False
  t.origin=urlsplit(url);t.robots=RobotFileParser();t.robots.parse(['User-agent: *','Disallow:'])
  t.opener=MagicMock();r=MagicMock();r.status=200;r.read.return_value=b'{"Success":true}'
  t.opener.open.return_value.__enter__.return_value=r
  with patch('run_discovery.socket.getaddrinfo',return_value=[(0,0,0,0,('8.8.8.8',443))]),patch('run_discovery.time.sleep'):
   self.assertEqual(t.read_energov_search(url,body)['status'],200)
   request=t.opener.open.call_args.args[0]
   self.assertEqual(request.get_method(),'POST');self.assertEqual(request.data,body)
   self.assertEqual(request.get_header('Content-type'),'application/json')
   self.assertIsNone(request.get_header('Authorization'));self.assertIsNone(request.get_header('Cookie'))
   with self.assertRaises(ScanError):t.read_energov_search(url.replace('css.dmgov.org','other.example.org'),body)
   self.assertEqual(t.requests,1)
   t.opener.open.side_effect=HTTPError(url,403,'Forbidden',{},io.BytesIO(b'Forbidden'))
   self.assertEqual(t.read_energov_search(url,body)['status'],403)
   self.assertTrue(t.stopped)
   with self.assertRaises(ScanError):t.read_energov_search(url,body)
  self.assertEqual(t.requests,2)
  t.robots=RobotFileParser();t.robots.parse(['User-agent: *','Disallow: /'])
  with self.assertRaises(ScanError):t.read_energov_search(url,body)
