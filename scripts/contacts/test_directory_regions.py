"""Bounded geographic source requests; no real business/contact fixtures."""
import unittest
from directory_worker import source_bounds

class DirectoryRegionContracts(unittest.TestCase):
 def test_defaults_preserve_existing_austin_scope(self):
  self.assertEqual(source_bounds({}),(-97.95,30.1,-97.6,30.5))
 def test_explicit_small_registered_city_bounds_are_supported(self):
  self.assertEqual(source_bounds({'bounds':[-122.38,47.58,-122.27,47.69]}),(-122.38,47.58,-122.27,47.69))
 def test_rejects_unbounded_invalid_and_nonfinite_windows(self):
  for b in [[],[1,2,3],[-180,-90,180,90],[-122,48,-123,47],[-122,47,float('nan'),48],[-122,47,float('inf'),48],['-122',47,-121,48],[-122,47,-120,49]]:
   with self.subTest(bounds=b):
    with self.assertRaisesRegex(Exception,'INVALID_SOURCE_BOUNDS'):source_bounds({'bounds':b})

if __name__=='__main__':unittest.main()
