"""Offline command reviews immutable synthetic CSV; never publishes contacts."""
from contextlib import redirect_stdout
from io import StringIO
import json,os
from pathlib import Path
import tempfile
import unittest
from test_little_rock_license_fields import fixture

try:
    from run_little_rock_license_review import main
except ModuleNotFoundError as error:
    if error.name!='run_little_rock_license_review':raise
    main=None


class RunLittleRockLicenseReviewTest(unittest.TestCase):
    def test_cli_replays_private_capture_with_safe_counts_and_stable_keys(self):
        self.assertIsNotNone(main,'Offline fixed-source review command is missing')
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp);root.chmod(0o700);body,proof=fixture();proof['rawFile']='license.csv'
            (root/'license.csv').write_bytes(body)
            (root/'capture.json').write_text(json.dumps([{'kind':'licenses',**proof}]))
            target=root/'target.json';target.write_text(json.dumps({'address':'100 Fictional St UNIT 2','unit':'2'}))
            results=[]
            for name in ('first.json','second.json'):
                output=StringIO()
                with redirect_stdout(output):
                    main(['--capture-manifest',str(root/'capture.json'),'--raw-directory',str(root),
                          '--target',str(target),'--private-output',str(root/name)])
                safe=json.loads(output.getvalue());self.assertEqual(safe['matchCount'],1)
                self.assertEqual(safe['publicationStatus'],'CANDIDATE_NOT_VERIFIED')
                self.assertEqual(safe['cloudWrites'],0)
                self.assertNotIn('Fixture Recorded Contact',output.getvalue())
                self.assertNotIn('100 Fictional',output.getvalue())
                self.assertEqual(os.stat(root/name).st_mode&0o777,0o600)
                results.append(json.loads((root/name).read_text()))
            self.assertEqual(results[0],results[1])
            with self.assertRaises(FileExistsError):
                main(['--capture-manifest',str(root/'capture.json'),'--raw-directory',str(root),
                      '--target',str(target),'--private-output',str(root/'first.json')])

    def test_capture_path_traversal_and_public_output_directory_are_rejected(self):
        self.assertIsNotNone(main)
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp);body,proof=fixture();proof['rawFile']='../outside.csv'
            manifest=root/'capture.json';manifest.write_text(json.dumps([proof]))
            target=root/'target.json';target.write_text(json.dumps({'address':'100 Fictional St'}))
            args=['--capture-manifest',str(manifest),'--raw-directory',str(root),'--target',str(target),
                  '--private-output',str(root/'out.json')]
            with self.assertRaisesRegex(ValueError,'^LITTLE_ROCK_REVIEW_'):main(args)
            proof['rawFile']='license.csv';manifest.write_text(json.dumps([proof]));(root/'license.csv').write_bytes(body)
            root.chmod(0o755)
            with self.assertRaisesRegex(ValueError,'^LITTLE_ROCK_REVIEW_'):main(args)
            self.assertFalse((root/'out.json').exists())


if __name__=='__main__':unittest.main()
