"""CLI integration: real capture/scanner/files; synthetic HTTP boundary only."""
from contextlib import redirect_stdout
from datetime import date
from hashlib import sha256
from io import BytesIO, StringIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from urllib.parse import urlsplit

from city_readiness import main
from discovery_archive_packet import build_packet
from test_discovery_archive_packet import registry, row, REGION


class CityReadinessRuntimeTest(unittest.TestCase):
    def test_scan_saves_private_derived_facts_consumable_by_default_archive_builder(self):
        data=registry();data['regions'][0].update(type='CITY',parentId=None)
        calls=[]
        def response(opener,request,timeout):
            calls.append(request.full_url)
            body=(b'User-agent: *\nAllow: /\n' if urlsplit(request.full_url).path=='/robots.txt'
                  else json.dumps([row()]).encode())
            result=BytesIO(body);result.status=200;return result
        with TemporaryDirectory() as temporary:
            directory=Path(temporary);source=directory/'registry.json';source.write_text(json.dumps(data))
            private=directory/'private'
            args=['city_readiness','--registry',str(source),'--queue',str(directory/'queue.json'),
                  '--since','2026-11-10','--through','2026-12-10','--execute',
                  '--raw-directory',str(private),'--report',str(directory/'report.json')]
            with patch('sys.argv',args),redirect_stdout(StringIO()),\
                 patch('run_discovery.urllib.request.OpenerDirector.open',new=response),\
                 patch('run_discovery.socket.getaddrinfo',return_value=[(2,1,6,'',('8.8.8.8',443))]),\
                 patch('run_discovery.time.sleep'):
                main()
            report=json.loads((directory/'report.json').read_text())
            self.assertEqual(report['reads'][0]['candidateCount'],1)
            facts=list(private.glob('*/candidate-facts.json'))
            self.assertEqual(len(facts),1,'every completed scan must preserve its private derived facts')
            self.assertEqual(facts[0].stat().st_mode & 0o777,0o600)
            manifest=facts[0].parent/'manifest.json'
            packet=build_packet(data,capture_directory=facts[0].parent,region_key=REGION,
                source_key='fixture-source',source_id=7,source_version=2,
                manifest_hash='sha256:'+sha256(manifest.read_bytes()).hexdigest(),
                since=date(2026,11,10),through=date(2026,12,10),mode='REVIEW')
            self.assertEqual(packet['input']['candidateFactsOrigin'],'SAVED_CAPTURE_FACTS')
            self.assertEqual(len(packet['candidates']),1)
            self.assertEqual(len(calls),2);self.assertEqual(report['cloudWrites'],0)


if __name__=='__main__':unittest.main()
