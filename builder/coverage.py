import json
import urllib.request
from pathlib import Path

import duckdb
import shapely

from endpoints import OVERTURE, OVERTURE_RELEASE, SCAN_INDEX

SHARED = Path(__file__).parent.parent / "towns" / "shared"
COUNTRY = shapely.box(-125.2, 24.2, -66.5, 49.6)
WORLD = shapely.box(-180, -85, 180, 85)
DETAIL = 0.005


def unscanned(outlines):
    scanned = shapely.union_all([outline.buffer(0) for outline in outlines])
    return WORLD.difference(scanned.intersection(COUNTRY).simplify(DETAIL))


def abroad(country):
    return WORLD.difference(country.intersection(COUNTRY).simplify(DETAIL))


def read_country():
    source = OVERTURE.format(release=OVERTURE_RELEASE, theme="divisions", type="division_area")
    db = duckdb.connect()
    db.execute("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial")
    db.execute("SET s3_region='us-west-2'")
    found = db.execute(f"SELECT ST_AsWKB(geometry) FROM read_parquet('{source}') WHERE country = 'US' AND subtype = 'country' AND class = 'land'")
    return shapely.union_all([shapely.from_wkb(bytes(shape)) for shape, in found.fetchall()])


def save(name, shape):
    SHARED.mkdir(parents=True, exist_ok=True)
    outline = shapely.geometry.mapping(shapely.set_precision(shape, 0.0001))
    (SHARED / f"{name}.json").write_text(json.dumps({"type": "Feature", "properties": {}, "geometry": outline}))


def main():
    request = urllib.request.Request(SCAN_INDEX, headers={"User-Agent": "town-builder"})
    with urllib.request.urlopen(request, timeout=120) as reply:
        scans = json.load(reply)["features"]
    outside = abroad(read_country())
    save("abroad", outside)
    save("unscanned", unscanned([shapely.geometry.shape(scan["geometry"]) for scan in scans]).difference(outside))


if __name__ == "__main__":
    main()
