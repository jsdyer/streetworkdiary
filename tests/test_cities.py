from datetime import date
import io
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import cities
import refresh


def zipped(rows):
    content = io.BytesIO()
    with ZipFile(content, "w") as archive:
        archive.writestr("sr.csv", ("Creation Date,Status,First 3 Chars of Postal Code,Intersection Street 1,Intersection Street 2,Ward,Service Request Type,Division,Section\r\n" + rows).encode("cp1252"))
    return content.getvalue()


class CityTests(unittest.TestCase):
    def test_vancouver_local_intake(self):
        row = cities.van_row({
            "service_request_open_timestamp": "2025-04-01T06:59:59+00:00",
            "service_request_close_date": "2025-04-01",
            "local_area": None, "status": "Close", "closure_reason": "Service provided",
            "service_request_type": "Street Repair Case", "address": "private",
        })
        self.assertEqual(row["date"], "2025-03-31")
        self.assertEqual(row["closed"], "2025-04-01")
        self.assertEqual(row["area"], "Unspecified")
        self.assertNotIn("address", row)
        with self.assertRaises(ValueError):
            cities.van_day("2025-04-01T06:59:59")

    def test_vancouver_changed_volume_rejected(self):
        with patch.object(cities, "read", side_effect=[{"total_count": 2}, []]):
            with self.assertRaisesRegex(ValueError, "volume"):
                cities.van_period("base/", date(2025, 4, 1), ["Street Repair Case"])

    def test_toronto_duplicate_rows_survive_and_locations_omitted(self):
        sample = "2025-04-01 04:31:00.0000000,Completed,M5H,privé,street,Ward (09),Added type,Transportation,Maintenance\r\n"
        other = "2025-04-15 01:01:00.0000000,New,,,,Ward (09),Trees,Environment, Climate & Forestry,Forestry Operations\r\n"
        latest, rows = cities.toronto_year(zipped(sample * 2 + other), 2025, {"Added type"})
        self.assertEqual(latest, date(2025, 4, 15))
        self.assertEqual(rows, [{"date": "2025-04-01", "area": "Ward (09)", "type": "Added type", "status": "Completed"}] * 2)

    def test_toronto_schema_changes_rejected(self):
        with self.assertRaises(ValueError):
            cities.toronto_year(zipped("2025-04-01,Closed,M5H\r\n"), 2025, set())

    def test_year_crossing_window(self):
        self.assertEqual(cities.starts(refresh.FIXED, date(2026, 1, 5))[1], date(2025, 12, 29))

    def test_regression_rejected_before_save(self):
        with patch.object(cities, "save") as save:
            with self.assertRaisesRegex(ValueError, "regressed"):
                cities.publish("toronto", date(2024, 2, 1), [], {})
            save.assert_not_called()

    def test_independent_failures(self):
        with patch.object(refresh, "halifax") as h, patch.object(cities, "vancouver", side_effect=ValueError("source unavailable")), patch.object(cities, "toronto") as t, patch("builtins.print"):
            refresh.main()
            h.assert_called_once()
            t.assert_called_once_with(refresh.FIXED)
            h.side_effect = OSError()
            t.side_effect = ValueError()
            with self.assertRaisesRegex(RuntimeError, "No municipal snapshot"):
                refresh.main()

    def test_bundled_windows_have_disjoint_dates_and_safe_columns(self):
        for city in ["vancouver", "toronto"]:
            info = json.loads((cities.ROOT / "web/data" / (city + ".json")).read_text())
            self.assertEqual(info["count"], sum(len(p["rows"]) for p in info["periods"]))
            first, recent = info["periods"]
            self.assertLess(first["end"], recent["start"])
            self.assertLess(recent["end"], info["sourceThrough"])
            for period in info["periods"]:
                self.assertTrue(any(r["area"] in info["communities"] for r in period["rows"]))
                for row in period["rows"]:
                    self.assertLessEqual(period["start"], row["date"])
                    self.assertLessEqual(row["date"], period["end"])
                    self.assertEqual(set(row), {"date", "type", "status", "area"} |
                                     ({"closed", "reason"} if city == "vancouver" else set()))
