"""Two weeks of public 311 records. Never persist locations finer than an area or ward."""

import csv
from datetime import date, datetime, timedelta, timezone
import io
import json
import math
import re
from time import sleep
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from zipfile import ZipFile
from zoneinfo import ZoneInfo

from source import ROOT, save

SETTINGS = json.loads((ROOT / "scripts/cities.json").read_text())
WEEK = timedelta(days=7)
ONE = timedelta(days=1)
VAN = "https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/"
TOR = "https://ckan0.cf.opendata.inter.prod-toronto.ca/"
VAN_TIME = ZoneInfo("America/Vancouver")


def fetch(url, limit=4_000_000):
    for attempt in range(3):
        try:
            req = Request(url, headers={"User-Agent": "CoolCode.ca Streetwork Diary"})
            with urlopen(req, timeout=70) as response:
                data = response.read(limit + 1)
            break
        except OSError:
            if attempt == 2:
                raise
            sleep(3 * (attempt + 1))
    if not data or len(data) > limit:
        raise ValueError("Missing or oversized municipal file")
    return data


def read(url, **params):
    return json.loads(fetch(url + ("?" + urlencode(params) if params else "")))


def starts(fixed, latest):
    previous_monday = latest - timedelta(days=latest.weekday()) - WEEK
    if previous_monday < fixed + WEEK or latest > datetime.now(timezone.utc).date():
        raise ValueError("Unexpected date range")
    return fixed, previous_monday


def polygon(shape):
    def points(items):
        if not isinstance(items, list) or not items:
            raise ValueError("Empty geometry")
        if isinstance(items[0], list):
            return [points(x) for x in items]
        x, y = items[:2]
        if not (math.isfinite(x) and math.isfinite(y) and -125 < x < -78 and 42 < y < 51):
            raise ValueError("Unexpected coordinates")
        return [round(x, 5), round(y, 5)]

    if shape["type"] not in ("Polygon", "MultiPolygon"):
        raise ValueError("Unexpected geometry")
    return {"type": shape["type"], "coordinates": points(shape["coordinates"])}


def publish(city, latest, periods, areas, **extra):
    target = ROOT / "web/data" / (city + ".json")
    if target.exists() and json.loads(target.read_text())["sourceThrough"] > str(latest):
        raise ValueError("Source regressed relative to the saved edition")
    for period in periods:
        start = date.fromisoformat(period["start"])
        period["end"] = str(start + WEEK - ONE)
        rows = period["rows"]
        if not rows or not any(r["area"] in areas for r in rows):
            raise ValueError("No requests matched named boundaries")
        for row in rows:
            if not start <= date.fromisoformat(row["date"]) < start + WEEK:
                raise ValueError("Record outside the requested week")
            if row["type"] not in SETTINGS[city]["categories"] or not row["status"]:
                raise ValueError("Unexpected municipal row")
        rows.sort(key=lambda r: (r["date"], r["area"], r["type"], r["status"], r.get("reason") or "", r.get("closed") or ""))
    save(city + ".json", count=sum(len(p["rows"]) for p in periods),
         sourceThrough=str(latest), periods=periods, communities=areas, **extra)


def van_day(timestamp):
    dt = datetime.fromisoformat(timestamp)
    if dt.tzinfo is None:
        raise ValueError("Vancouver timestamp must include a zone")
    return dt.astimezone(VAN_TIME).date()


def van_row(row):
    closed = row["service_request_close_date"]
    return {
        "date": str(van_day(row["service_request_open_timestamp"])),
        "area": row["local_area"] or "Unspecified",
        "type": row["service_request_type"],
        "status": row["status"],
        "reason": row["closure_reason"],
        "closed": str(date.fromisoformat(closed)) if closed else None,
    }


def van_period(base, start, categories):
    def midnight(day):
        local = datetime.combine(day, datetime.min.time(), VAN_TIME)
        return local.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    # The public export has no stable ID. Use one bounded export, not pages
    # of potentially identical rows. Verify it against a separate count.
    if any("'" in category for category in categories):
        raise ValueError("Review category quoting")
    names = ",".join(f"'{s}'" for s in categories)
    field = "service_request_open_timestamp"
    where = (f"{field} >= date'{midnight(start)}' AND {field} < date'{midnight(start + WEEK)}' "
             f"AND service_request_type in ({names})")
    count = read(base + "records", where=where, limit=1, select=field)["total_count"]
    columns = "service_request_type,status,closure_reason,service_request_open_timestamp,service_request_close_date,local_area"
    rows = read(base + "exports/json", select=columns, where=where)
    if count != len(rows):
        raise ValueError("Vancouver volume changed during retrieval")
    return {"start": str(start), "rows": [van_row(r) for r in rows]}


def vancouver(fixed):
    config = SETTINGS["vancouver"]
    base = VAN + config["request_dataset"] + "/"
    key = "service_request_open_timestamp"
    last = read(base + "records", select=key, order_by=key + " desc", limit=1)
    latest = van_day(last["results"][0][key])
    periods = [van_period(base, start, config["categories"]) for start in starts(fixed, latest)]
    features = read(VAN + config["boundary_dataset"] + "/exports/geojson")["features"]
    areas = {r["properties"]["name"]: polygon(r["geometry"]) for r in features}
    if len(areas) != len(features) or len(areas) < 22:
        raise ValueError("Incomplete Vancouver local areas")
    publish("vancouver", latest, periods, areas)


def toronto_year(blob, year, categories):
    with ZipFile(io.BytesIO(blob)) as archive:
        items = [item for item in archive.infolist() if item.filename.lower().endswith(".csv")]
        if len(items) != 1 or items[0].file_size > 200_000_000:
            raise ValueError("Review Toronto CSV archive")
        rows, latest = [], ""
        with archive.open(items[0]) as source:
            # Only the four fields below are retained. The annual CSV has
            # no closure date or unique request ID. Keep repeated rows.
            # Toronto uses Windows-1252, including accented street names
            # in the discarded location fields.
            encoding = "utf-8-sig" if source.peek(3).startswith(b"\xef\xbb\xbf") else "cp1252"
            reader = csv.reader(io.TextIOWrapper(source, encoding=encoding, newline=""))
            keys = next(reader)
            created, status, ward, kind = [keys.index(k) for k in ("Creation Date", "Status", "Ward", "Service Request Type")]
            for entry in reader:
                if not entry:
                    continue
                # Some Division and Section values have an unquoted
                # comma. Both fields follow all retained columns.
                trailing_comma = (keys[-2:] == ["Division", "Section"]
                                  and len(entry) == len(keys) + 1
                                  and entry[-3:-1] in (["Environment", " Climate & Forestry"],
                                                        ["Solid Waste Management Services", "Transfer"]))
                if (len(entry) != len(keys) and not trailing_comma) or not entry[created].startswith(f"{year}-"):
                    raise ValueError("Review Toronto dates or CSV layout")
                day = entry[created][:10]
                latest = max(latest, day)
                if entry[kind] in categories:
                    rows.append({"date": day, "area": entry[ward] or "Unspecified",
                                 "type": entry[kind], "status": entry[status]})
    return date.fromisoformat(latest), rows


def toronto(fixed):
    config = SETTINGS["toronto"]
    api = TOR + "api/3/action/"
    package = read(api + "package_show", id=config["request_package"])["result"]
    editions = {}
    for resource in package["resources"]:
        match = re.fullmatch(r"311 Service Requests (\d{4})", resource["name"], re.I)
        if match and resource["format"].upper() == "ZIP":
            year = int(match[1])
            if year in editions:
                raise ValueError("Ambiguous annual edition")
            editions[year] = resource

    loaded = {}

    def annual(year):
        if year not in loaded:
            resource = editions[year]
            if not resource["url"].startswith(TOR + "dataset/"):
                raise ValueError("Unexpected Toronto source host")
            content = fetch(resource["url"], 30_000_000)
            if resource["size"] and len(content) != int(resource["size"]):
                raise ValueError("Incomplete Toronto ZIP")
            loaded[year] = toronto_year(content, year, set(config["categories"]))
        return loaded[year]

    latest = annual(max(editions))[0]
    periods = []
    for start in starts(fixed, latest):
        end = start + WEEK
        years = sorted({start.year, (end - ONE).year})
        rows = [r for year in years for r in annual(year)[1] if str(start) <= r["date"] < str(end)]
        periods.append({"start": str(start), "rows": rows,
                        "editions": [editions[y]["last_modified"][:10] for y in years]})

    data = read(api + "datastore_search", resource_id=config["ward_resource"], limit=100)["result"]
    wards = {int(r["AREA_SHORT_CODE"]): polygon(json.loads(r["geometry"])) for r in data["records"]}
    if len(wards) != data["total"] or len(wards) < 25:
        raise ValueError("Incomplete Toronto ward boundaries")
    areas = {}
    for p in periods:
        for row in p["rows"]:
            label = row["area"]
            code = re.search(r"\((\d+)\)$", label)
            if code and int(code[1]) in wards:
                areas[label] = wards[int(code[1])]
    publish("toronto", latest, periods, areas)


if __name__ == "__main__":
    from refresh import FIXED
    vancouver(FIXED)
    toronto(FIXED)
