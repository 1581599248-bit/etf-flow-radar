from engine import *
from research import series
from build import unpack, under, markets, Path
import unittest


class Radar(unittest.TestCase):
    def test_greeks(self):
        for c in (-1, 1):
            price = lambda s: value(s * 1.01, 102, 0.4, 0.23, c)
            a = greek(100, 101, 102, 0.4, price(100), c)
            self.assertAlmostEqual(a[0], 0.23, 6)
            self.assertAlmostEqual((price(100.01) - price(99.99)) / 0.02, a[1], 6)
            self.assertAlmostEqual(
                (price(100.01) + price(99.99) - 2 * price(100)) / 0.0001, a[2], 6
            )

    def test_bounds(self):
        self.assertIsNone(greek(100, 101, 102, 0.4, -1, 1))
        self.assertIsNone(interp([(1, 10), (2, 20)], 4))

    def test_data(self):
        b = unpack(Path("seed.b64").read_text())
        self.assertEqual((len(markets), len(under)), (6, 11))
        for p, k in under.items():
            z = b["snap"][p]
            d = z["date"]
            self.assertIn(d, b["prices"][k])
            self.assertTrue(all(r[1] > d and r[2] in ["C", "P"] for r in z["rows"]))
            if not p.isdigit():
                self.assertEqual(
                    sum(r[4] for r in z["rows"]), sum(b["history"][p][d][0][2:])
                )

    def test_no_future(self):
        b = unpack(Path("seed.b64").read_text())
        a = b["prices"]["sh000300"]
        h = b["history"]["IO"]
        self.assertEqual(series(a, h)[:700], series(a, h, sorted(a)[699]))
