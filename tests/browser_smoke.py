"""Exercise the built site at a project subpath in Chromium."""

import csv
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    screenshots = ROOT / "browser-checks"
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT / "dist", Path(temporary) / "example-tool")
        server = ThreadingHTTPServer(
            ("127.0.0.1", 0), partial(QuietHandler, directory=temporary)
        )
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=os.getenv("CHROME_BIN"))
                page = browser.new_page(viewport={"width": 1280, "height": 1000})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.route("https://tile.openstreetmap.org/**", lambda route: route.abort())
                root = f"http://127.0.0.1:{server.server_port}/example-tool/"
                page.goto(root)
                page.wait_for_selector("#road-choices button")
                assert page.locator("#work").is_hidden()
                assert page.locator("#road-b-value").inner_text() == "?"
                assert page.locator("#road-choices button").all_text_contents() == ["76", "218", "624"]
                page.locator("#road-choices button").last.press("Enter")
                assert page.url == root + "?road=2012-04,2013-04&measure=reported&view=reveal"
                assert "18.4" in page.inner_text("#road-question")
                assert "Right on" in page.inner_text("#road-feedback")
                assert page.locator(".year-bars i").count() == 36
                assert page.locator("#road-peaks a").all_text_contents() == [
                    "April 2012 →", "May 2012 →", "July 2012 →"
                ]
                assert "row 41" in page.inner_text("#road-receipts")
                page.reload()
                page.wait_for_selector("#road-answer")
                assert "Right on" not in page.inner_text("#road-feedback")
                page.click("#road-paid")
                assert "343" in page.inner_text("#road-result")
                page.click("#road-cents")
                assert "$188,478.01" in page.inner_text("#road-result")
                page.click("#road-replay")
                page.emulate_media(reduced_motion="reduce")
                page.locator("#road-replay").wait_for(state="hidden")
                page.set_viewport_size({"width": 320, "height": 760})
                round_count = page.evaluate("async () => (await import('./race-model.mjs')).rounds.length")
                for _ in range(round_count):
                    page.click("#road-next")
                    assert page.locator("#road-choices button").count() == 3
                    page.click("#road-skip")
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                assert "624" in page.inner_text("#road-result")
                page.click("#road-choose")
                page.select_option("#road-b","2012-04")
                page.click("#road-settings button")
                assert "different months" in page.inner_text("#road-note")
                page.select_option("#road-b","2014-12")
                page.click("#road-settings button")
                page.click("#road-skip")
                assert "zero dollars" in page.inner_text("#road-feedback")
                page.locator("#road-receipts a").last.click()
                page.wait_for_selector("#pot-flag")
                assert "row 61" in page.inner_text("#pot-record")
                assert page.locator("#work").is_hidden()
                page.set_viewport_size({"width": 1280, "height": 1000})
                page.click("#halifax")
                page.locator("#work").wait_for()
                page.locator("#tile-notice").wait_for()
                page.unroute("https://tile.openstreetmap.org/**")
                tile = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#cadfc9"/></svg>'
                page.route("https://tile.openstreetmap.org/**", lambda route: route.fulfill(content_type="image/svg+xml", body=tile))
                page.locator("#retry-tiles").click()
                page.wait_for_selector("img.leaflet-tile-loaded")
                assert page.locator("#tile-notice").is_hidden()
                assert "2025-04-01" == page.locator("#week").input_value()
                assert page.locator("#summary tr").count() > 0
                assert page.locator("#community-map path.leaflet-interactive").count() > 1
                assert "selected requests mapped" in page.locator("#map-summary").inner_text()
                icon = page.locator('link[rel="icon"]').evaluate("e => e.href")
                assert icon.endswith("/example-tool/cone.svg")
                assert page.request.get(icon).ok
                page.set_viewport_size({"width": 320, "height": 790})
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                assert page.locator("#by-day").inner_text() == "136 of 142"
                assert "107.38 days" in page.locator("#slowest").inner_text()
                page.locator('[data-day="30"]').click()
                assert page.locator("#by-day").inner_text() == "141 of 142"
                assert page.locator("#closure-later").inner_text() == "1"
                page.locator("#deadline").press("End")
                assert page.locator("#by-day").inner_text() == "142 of 142"
                assert "days=108" in page.url
                page.locator('[data-day="7"]').click()
                assert "days=" not in page.url
                page.select_option("#week", index=1)
                page.locator('[data-day="90"]').click()
                assert page.locator("#closure-outstanding").inner_text() == "0"
                page.select_option("#week", index=0)
                page.locator('[data-day="7"]').click()
                area = page.locator("#summary button").first
                name = area.inner_text()
                area.press("Enter")
                assert page.locator("#area").input_value() == name
                assert page.locator("#report-title").inner_text() == name
                assert page.locator(".total strong").inner_text() == str(page.locator("#rows tr").count())
                assert page.locator(".measure .track").count() == 3
                assert page.locator("#by-day").inner_text().endswith(" of " + str(page.locator("#rows tr").count()))
                page.locator("#inspect").click()
                assert page.locator("#rows").is_visible()
                assert page.locator("#rows tr").first.locator("td").count() == 9
                page.locator("#records summary").click()
                page.locator("#all-communities").click()
                assert page.locator("#area").input_value() == ""
                page.set_viewport_size({"width": 1280, "height": 1000})
                page.locator("#type").select_option("ROW Litter")
                assert page.locator("#issues tr").count() > 0
                page.locator("#area").select_option(index=1)
                assert page.locator("#summary tr").count() == 1
                assert not page.locator("#all-communities").is_disabled()
                with page.expect_download() as pending:
                    page.locator("#csv").click()
                assert "request_id" in Path(pending.value.path()).read_text()
                page.screenshot(path=str(screenshots / "desktop.png"), full_page=True)
                page.set_viewport_size({"width": 390, "height": 844})
                assert page.evaluate(
                    "document.documentElement.scrollWidth <= window.innerWidth"
                )
                page.screenshot(path=str(screenshots / "mobile.png"), full_page=True)
                for city, default, filter_value, unit, column in [
                    ("vancouver", "Pothole Case", "reason:Service provided", "local area", "closure_reason"),
                    ("toronto", "Road Pothole / Road Damage", "status:Completed", "ward", "status"),
                ]:
                    page.click("#" + city)
                    page.wait_for_selector("#work")
                    assert page.locator("#" + city).get_attribute("aria-current") == "page"
                    assert page.locator("#type").input_value() == default
                    assert page.locator("#map-heading").inner_text().endswith(unit)
                    assert page.locator("#litter").is_hidden()
                    assert page.locator("#community-map path.leaflet-interactive").count() > 1
                    data = json.loads((ROOT / "dist/data" / (city + ".json")).read_text())
                    rows = [r for r in data["periods"][0]["rows"] if r["type"] == default]
                    assert page.locator("#rows tr").count() == len(rows)
                    if city == "vancouver":
                        assert "calendar days" in page.locator("#day-value").inner_text()
                        page.locator('[data-day="30"]').click()
                        assert "days=30" in page.url
                    if city == "toronto":
                        assert page.locator("#closures").is_hidden()
                        assert page.locator("#closure-jump").is_hidden()
                        assert "Time to completion unavailable" in page.locator("#stats").inner_text()
                        assert "Days" not in page.locator("#rows-head").inner_text()
                    for width in [320, 1280]:
                        page.set_viewport_size({"width": width, "height": 920})
                        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                        page.evaluate("window.scrollTo(0, 0)")
                        page.screenshot(path=str(screenshots / f"{city}-{width}.png"))
                    page.select_option("#outcome", filter_value)
                    key, value = filter_value.split(":")
                    selected = [r for r in rows if r[key] == value]
                    assert page.locator("#rows tr").count() == len(selected) > 0
                    with page.expect_download() as pending:
                        page.click("#csv")
                    with Path(pending.value.path()).open(newline="") as f:
                        exported = list(csv.DictReader(f))
                    assert len(exported) == len(selected)
                    assert all(r[column] == value and r["city"].lower() == city for r in exported)
                    assert ("calendar_days_to_close" in exported[0]) == (city == "vancouver")
                    page.reload()
                    if city == "vancouver":
                        page.locator("#closures").wait_for()
                        assert page.locator("#day-value").inner_text() == "30 calendar days"
                        assert page.locator("#curve-filter").is_visible()
                    page.wait_for_selector("#work")
                    assert page.locator("#outcome").input_value() == filter_value
                    page.select_option("#outcome", "")
                    page.select_option("#week", index=1)
                    page.select_option("#type", "")
                    assert page.locator("#rows tr").count() == len(data["periods"][1]["rows"])
                    page.locator("#summary button").first.click()
                    assert page.locator("#summary tr").count() == 1
                    page.click("#all-communities")
                    assert page.locator("#area").input_value() == ""
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/?city=toronto&week=2012-01-01")
                page.wait_for_selector("#filter-note")
                assert page.locator("#week").input_value() == "2025-04-01"
                page.click('#pot-link')
                assert page.locator('.pothole').count()==60
                assert '$98,843.77' in page.inner_text('#pot-month')
                assert 'row 40' in page.inner_text('#pot-record')
                for width in (1280,320):
                    page.set_viewport_size({'width':width,'height':870})
                    page.click('#pot-jump')
                    for unit,month in [('claims','April'),('paid','May'),('amount','July')]:
                        page.click('#pot-'+unit)
                        assert month in page.inner_text('#pot-annual')
                    assert '$188,478.01' in page.inner_text('#pot-peak')
                    page.click('#pot-peak')
                    assert 'April 2013' in page.inner_text('#pot-month')
                    page.locator('#pot-seek').press('End')
                    assert page.locator('#pot-flag').is_visible()
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                    page.reload()
                    page.wait_for_selector('#pot-flag')
                    page.locator('.pothole').first.press('ArrowRight')
                    assert ('January 2011' if width==320 else 'February 2010') in page.inner_text('#pot-month')
                assert not errors, errors
                browser.close()
            print("Browser checks passed for the game, payout calendar, request maps, exports and mobile layouts")
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
