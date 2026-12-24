# Streetwork Diary

[Open Streetwork Diary](https://coolcode.ca/streetworkdiary/). Map selected municipal street requests across two intake weeks in each of three cities. By Jeffrey Dyer.

<!-- coolcode:guide -->
In Halifax, choose Street Surface Maintenance for April 1–7, 2025 and open Time to closure. At day 7, 136 of 142 requests were marked closed. At day 30 the count reaches 141. Move the slider to see when the last request closed. Compare a newer intake week to see how many requests have had too little follow-up.
Choose Vancouver and keep the April 1–7, 2025 pothole cases. Compare the number marked “Close” with the smaller group labelled “Service provided”. Use Outcome to find cases where further action was planned. In Toronto, “Closed” and “Completed” are separate statuses. In Halifax, a populated resolution field can describe a referral. Select a shaded area or a name in the table to inspect its records and download a CSV.
Open Edmonton pothole payouts and try 2012. The most claims were recorded in April, the most payouts in May and the most dollars in July. Select March 2013 to inspect the $98,843.77 in CSV row 40.
<!-- /coolcode:guide -->

## [Time to closure](https://coolcode.ca/streetworkdiary/?city=halifax&days=30#closures)

The step chart follows a fixed selection through time. Its denominator is every selected request, including open cases. The shortcuts count closures at or before days 1, 7, 30 and 90. The slider extends to at least 90 days and includes the longest measured closure. Its day is saved in the link. Changing a status or closure reason also changes the denominator. Avoid selecting only closed cases when studying the full intake week.

Halifax uses the saved elapsed time in days rounded to two decimals. Vancouver uses the difference between local calendar dates, including zero for a same-day closure. Toronto does not publish a closing date in this file. No completion date is inferred.

A valid recorded closure supplies its own interval. For unresolved requests the newest published intake date serves as a conservative reference, independent of the retrieval date or today’s clock. Halifax counts only full intervening days because the saved intake date omits the time of day. Vancouver counts calendar days. Requests with insufficient follow-up appear separately from those still unclosed in the snapshot after the chosen interval. Unknown statuses and unusable closure dates have their own count. These figures describe administrative records. A referral can close a request even when no physical repair is confirmed.

The April 1–7, 2025 Halifax street-surface sample has 142 records, including 136 closures by day 7, 141 by day 30 and 141 by day 90. The longest recorded interval is 107.38 days. The tests keep the example tied to the fixed municipal sample and exercise missing dates, calendar changes and recent requests.

## What counts as work?

| City | Map | How to read the result |
| --- | --- | --- |
| [Halifax](https://coolcode.ca/streetworkdiary/?city=halifax) | Community | Cityworks records a status, a resolution field and optional custom fields. One request can count in all three columns. The median uses valid elapsed times for requests marked CLOSED. |
| [Vancouver](https://coolcode.ca/streetworkdiary/?city=vancouver) | Local area | Close is a status. Service provided and Further action has been planned are distinct reasons that can appear on closed requests. Other reasons include referrals. The median uses differences between local dates for closed requests with valid date pairs. |
| [Toronto](https://coolcode.ca/streetworkdiary/?city=toronto) | Ward | Closed, Completed and Cancelled count different published statuses. Other statuses include New, In Progress and Unknown. The annual CSV has a creation date and no closing or completion date. Its file update date describes the edition. |

A status or closure reason alone cannot confirm that a specific pothole was filled. Each city reports different categories, geographic units and source dates. The same problem can generate several requests. Avoid ranking cities or treating counts as repair rates. A shorter time since intake gives newer requests less opportunity to close.

The controls offer the fixed week of April 1–7, 2025 and the full Monday–Sunday week preceding the latest intake week in each source. The weekly check may retrieve an unchanged edition, especially in Toronto. The newest intake shown is for the citywide source, before filtering to street categories. Halifax dates use UTC. Vancouver opening timestamps use America/Vancouver, with calendar dates for closures. Toronto dates are used as published. For each measure, the denominator is the current selection.

## Sources and privacy

- [Halifax Cityworks requests](https://www.arcgis.com/home/item.html?id=d2b7dd138adb468293183926a1a7a81c), [custom fields](https://www.arcgis.com/home/item.html?id=81703e2cda974ffb8d4ba1f313d18429) and [community boundaries](https://services2.arcgis.com/11XBiaBYA9Ep0yNJ/arcgis/rest/services/GSA/FeatureServer/0) under the [HRM Open Data Licence](https://data-hrm.hub.arcgis.com/pages/open-data-licence). Each ID counts once. The litter table counts each recognized municipal category once per request. Other free text is omitted.
- [Vancouver 3-1-1](https://opendata.vancouver.ca/explore/dataset/3-1-1-service-requests/) and [local area boundaries](https://opendata.vancouver.ca/explore/dataset/local-area-boundary/). Contains information licensed under the [Open Government Licence – Vancouver](https://opendata.vancouver.ca/pages/licence/).
- [Toronto customer-initiated 311 service requests](https://open.toronto.ca/dataset/311-service-requests-customer-initiated/) and [City Wards](https://open.toronto.ca/dataset/city-wards/). Contains information licensed under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/).

Vancouver and Toronto do not provide unique request IDs in these datasets. Repeated rows are retained. The app omits addresses, intersections, individual coordinates and postal codes. It matches names to Halifax communities and Vancouver local areas, and ward numbers to Toronto polygons. Unmatched areas still count in the totals and tables. Boundaries are generalized for display. Filters operate locally and can be shared in the URL. OpenStreetMap receives tile coordinates for the displayed view. Leaflet is bundled under the licence in web/vendor.

## Refresh and publication

The existing Wednesday workflow runs `python3 scripts/refresh.py`. It checks all three cities independently. Each validated file replaces its previous edition atomically. A failed city retains its original data and retrieval date, with a workflow warning. An initial failure without a previous edition or a run with no successful sources fails the job. The site reads each snapshot on demand. No municipal API keys are required.

- Halifax checks complete ArcGIS ID batches. The category prefixes, litter labels and archive date live in `scripts/refresh.py`.
- Vancouver checks the filtered count against a single export for each week. Only six fields are requested. The nightly source can update closure fields even in the earlier week.
- Toronto discovers the latest yearly ZIP using the CKAN package, verifies its size, streams the CSV and keeps only the needed columns. Each ZIP is capped at 30 MB with a 200 MB CSV limit. Files crossing January use both years. The collector accepts known unquoted commas in discarded department fields. It also checks the ward count against the City's total.
- To extend the Vancouver or Toronto category lists, copy an exact municipal type into `scripts/cities.json`. Run the refresh and confirm matching rows in `web/data/`. The menu adapts to the types in each saved period. Earlier snapshots keep their own categories. To check only these two cities, run `python3 scripts/cities.py`.

Use Python 3.12 with current system time-zone data and Node 24. Run `node --test tests/*.test.mjs`, `python3 -m unittest discover -s tests -v` and `python3 scripts/build.py`. Preview with `python3 -m http.server 8000 --directory dist`. Install `tests/browser-requirements.txt` and Playwright Chromium for `python3 tests/browser_smoke.py`. Publish reviewed source and snapshots to main. GitHub Pages tests the project subpath and deploys only the generated site. Verify the three city tabs, filters, maps, dates and CSV downloads at the links above.

<!-- schedule-reliability -->
## Schedule reliability

GitHub Actions schedules refreshes through [refresh.yml](.github/workflows/refresh.yml). GitHub can disable public schedules after 60 days of inactivity. The weekly [schedule guard](.github/workflows/schedule-guard.yml) asks GitHub to keep the listed workflows and the guard itself enabled. It can restore workflows disabled for inactivity, respects manual disables and never collects data.

The [CoolCode VPS watchdog](https://github.com/jsdyer/jsdyer.github.io/tree/main/services/refresh-watchdog) checks the central registry every five minutes. With GitHub App access, it can request an overdue run through GitHub Actions after a grace period. A dispatch alone does not confirm publication. Compare the [run history](https://github.com/jsdyer/streetworkdiary/actions) with the published timestamps in the [target list](https://github.com/jsdyer/jsdyer.github.io/blob/main/services/refresh-watchdog/targets.json).
<!-- /schedule-reliability -->

## Search metadata

The build emits a descriptive page title, canonical URL, social preview metadata and
static `WebApplication` JSON-LD for the free browser tool. The visible application
name stays unchanged. Edit the search title in `web/index.html`; application details
come from `tool.json`. No ratings or reviews are invented.

## Pothole payouts

[Explore Edmonton’s monthly claims](https://coolcode.ca/streetworkdiary/#potholes). The [City of Edmonton file](https://data.edmonton.ca/d/t2dn-x2z2) records monthly totals for 2010–2014. It is a fixed historical series separate from the three cities’ weekly request checks. Claims and payments do not identify repairs or individual outcomes. December 2014 has a recorded payout with zero dollars. Both entries are preserved.

The checked CSV is in `data/`. To review a later release, download the CSV URL in `data/potholes.json` to a new dated file and review dates, the six headings, licensing and comparability. Keep earlier files. Update filename, SHA-256, coverage, example date and retrieval date in that manifest. Run `python3 scripts/potholes.py > /tmp/calendar.json`, check the annual peaks, then copy to `web/data/potholes.json`. Confirm the historical date labels, tests and presets before following the existing build and publication procedure. The parser trims padded names, checks that paid and unpaid claims sum to reported claims, reads dollars with comma grouping into exact cents and rejects missing months. The URL preserves the calendar month and measure independently of map filters.
