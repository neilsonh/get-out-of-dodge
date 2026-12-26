import json
import urllib.request
from pathlib import Path

import shapely

from endpoints import SCAN_INDEX

TARGET = Path(__file__).parent.parent / "towns" / "shared" / "unscanned.json"
COUNTRY = shapely.box(-125.2, 24.2, -66.5, 49.6)
WORLD = shapely.box(-180, -85, 180, 85)
DETAIL = 0.005


def unscanned(outlines):
    scanned = shapely.union_all([outline.buffer(0) for outline in outlines])
    return WORLD.difference(scanned.intersection(COUNTRY).simplify(DETAIL))


def main():
    request = urllib.request.Request(SCAN_INDEX, headers={"User-Agent": "town-builder"})
    with urllib.request.urlopen(request, timeout=120) as reply:
        scans = json.load(reply)["features"]
    shape = unscanned([shapely.geometry.shape(scan["geometry"]) for scan in scans])
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    TARGET.write_text(json.dumps({"type": "Feature", "properties": {}, "geometry": shapely.geometry.mapping(shapely.set_precision(shape, 0.0001))}))


if __name__ == "__main__":
    main()
