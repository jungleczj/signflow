import unittest
from unittest.mock import patch,MagicMock
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser
from run_discovery import PublicReadTransport,ScanError

class PublicPDFRead(unittest.TestCase):
 def test_pdf_accept_uses_existing_same_origin_robots_and_budget(self):
  t=object.__new__(PublicReadTransport);t.requests=0;t.request_limit=1;t.stopped=False
  url='https://www.example.gov/reports/nov.pdf';t.origin=urlsplit(url)
  t.robots=RobotFileParser();t.robots.parse(['User-agent: *','Disallow:'])
  t.opener=MagicMock();response=MagicMock();response.status=200;response.read.return_value=b'%PDF-1.4'
  t.opener.open.return_value.__enter__.return_value=response
  with patch('run_discovery.time.sleep'),patch('run_discovery.socket.getaddrinfo',return_value=[(0,0,0,0,('8.8.8.8',443))]):
   self.assertEqual(t.read_pdf(url)['body'],b'%PDF-1.4')
   r=t.opener.open.call_args.args[0]
   self.assertEqual(r.get_header('Accept'),'application/pdf')
   self.assertEqual(r.get_header('User-agent'),'SignFlow-public-source-review/1.0')
   with self.assertRaises(ScanError):t.read_pdf(url)
  t.requests=0;t.robots=RobotFileParser();t.robots.parse(['User-agent: *','Disallow: /reports'])
  with self.assertRaises(ScanError):t.read_pdf(url)
