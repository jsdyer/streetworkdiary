from scripts.potholes import BASE, META, build, parse
import unittest,json

class CalendarTest(unittest.TestCase):
    def test_coverage_and_reconciliation(self):
        data=build()
        self.assertEqual(data,json.loads((BASE.parent/'web/data/potholes.json').read_text()))
        self.assertEqual(data['rows'][38],dict(date='2013-03',reported=340,paid=177,unpaid=163,cents=9884377,line=40))
        raw=(BASE/META['file']).read_bytes().splitlines()
        reordered=parse(b'\n'.join(raw[:1]+list(reversed(raw[1:]))))
        self.assertEqual(reordered[38]['cents'],9884377)
        self.assertNotEqual(reordered[38]['line'],40)
        for bad in (raw[:-1],raw+raw[-1:]):
            with self.assertRaises(ValueError):parse(b'\n'.join(bad))
