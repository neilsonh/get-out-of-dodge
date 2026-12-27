import argparse
import json
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import rasterio
from pyproj import Transformer

from endpoints import MAP_FEATURES
from photos import fetch, read_token

ROOT = Path(__file__).parent.parent
TILE = 200
SEARCH = 4
KINDS = {
    "object--support--utility-pole": "pole",
    "object--street-light": "light",
    "object--trash-can": "trash",
    "object--fire-hydrant": "hydrant",
    "object--mailbox": "mailbox",
    "object--bench": "bench",
    "object--junction-box": "box",
}
APART = {"pole": 9, "light": 9, "trash": 2.5, "hydrant": 6, "mailbox": 3, "bench": 3, "box": 3}


def thin(items):
    kept = []
    for kind, x, z in items:
        if all(k != kind or (x - a) ** 2 + (z - b) ** 2 > APART[kind] ** 2 for k, a, b in kept):
            kept.append((kind, x, z))
    return kept


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    args = parser.parse_args()
    token = read_token()
    with rasterio.open(ROOT / "raw" / args.name / "elevation.tif") as source:
        crs, box = source.crs, source.bounds
    east, north = (box.left + box.right) / 2, (box.bottom + box.top) / 2
    to_world = Transformer.from_crs(crs, 4326, always_xy=True)
    to_town = Transformer.from_crs(4326, crs, always_xy=True)
    across = range(int(box.left), int(box.right), TILE)
    up = range(int(box.bottom), int(box.top), TILE)
    tiles = [to_world.transform_bounds(x, y, x + TILE, y + TILE) for x in across for y in up]

    def pull(bounds):
        query = urllib.parse.urlencode(
            {
                "fields": "id,object_value,geometry",
                "bbox": ",".join(f"{v:.6f}" for v in bounds),
                "object_values": ",".join(KINDS),
                "limit": 2000,
            }
        )
        return [item for item in json.loads(fetch(f"{MAP_FEATURES}?{query}", token))["data"] if item.get("geometry")]

    with ThreadPoolExecutor(8) as pool:
        found = {item["id"]: item for batch in pool.map(pull, tiles) for item in batch}
    items = []
    for item in found.values():
        if item["object_value"] in KINDS:
            x, y = to_town.transform(*item["geometry"]["coordinates"])
            items.append((KINDS[item["object_value"]], round(x - east, 2), round(north - y, 2)))
    file = ROOT / "towns" / args.name / "poles.json"
    scanned = np.array(json.loads(file.read_text()) if file.exists() else []).reshape(-1, 2) * (1, -1)

    def standing(x, z):
        if not len(scanned):
            return None
        gaps = np.hypot(*(scanned - (x, z)).T)
        nearest = int(np.argmin(gaps))
        return tuple(scanned[nearest].tolist()) if gaps[nearest] < SEARCH else None

    poles = [spot for kind, x, z in items if kind == "pole" and (spot := standing(x, z))]
    posts = np.array(poles).reshape(-1, 2)

    def alone(item):
        kind, x, z = item
        return kind != "light" or not len(posts) or np.hypot(*(posts - (x, z)).T).min() > 4

    rest = [item for item in items if item[0] != "pole" and alone(item)]
    kept = thin(sorted([("pole", x, z) for x, z in set(poles)] + rest))
    (ROOT / "towns" / args.name / "objects.json").write_text(json.dumps(kept))
    print(f"{len(kept)} of {len(items)} objects kept")


if __name__ == "__main__":
    main()
