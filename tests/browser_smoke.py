"""Exercise the built site at a project subpath in Chromium."""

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
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/")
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
                area = page.locator("#summary button").first
                name = area.inner_text()
                area.press("Enter")
                assert page.locator("#area").input_value() == name
                assert page.locator("#report-title").inner_text() == name
                assert page.locator(".total strong").inner_text() == str(page.locator("#rows tr").count())
                assert page.locator(".measure .track").count() == 3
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
                assert not errors, errors
                browser.close()
            print(
                "Browser checks passed: project subpath, filters, data export and mobile layout"
            )
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
