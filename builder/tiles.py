import argparse
import json
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import laspy
import numpy as np
import rasterio
from pyproj import CRS, Transformer

from endpoints import SCAN_TILES
from surface import FILLED, above, year

ROOT = Path(__file__).parent.parent
TILES = "tiles"
NOISE = (7, 18)
PATIENCE, REST, LONGEST = 40, 30, 240
ASKED, PAUSE = 6, 5
PIECE = 1 << 18


def survey_of(item):
    return item["downloadURL"].split("/Projects/")[-1].rsplit("/LAZ/", 1)[0]


def latest(items):
    surveys = {}
    for item in items:
        surveys.setdefault(survey_of(item), []).append(item)
    return max(surveys.values(), key=lambda found: (max(year(one["publicationDate"]) for one in found), len(found)), default=[])


def listed(bounds):
    query = {"datasets": "Lidar Point Cloud (LPC)", "bbox": ",".join(map(str, bounds)), "max": 200, "outputFormat": "JSON"}
    request = urllib.request.Request(f"{SCAN_TILES}?{urllib.parse.urlencode(query)}", headers={"User-Agent": "town-builder"})
    for attempt in range(ASKED):
        try:
            with urllib.request.urlopen(request, timeout=60) as reply:
                return latest(json.load(reply)["items"])
        except (OSError, ValueError, KeyError) as error:
            problem = error
        time.sleep(PAUSE * (attempt + 1))
    raise problem


def save(item, folder):
    file = folder / item["downloadURL"].rsplit("/", 1)[1]
    partial = file.with_suffix(".part")
    for attempt in range(PATIENCE):
        if file.exists():
            return file
        had = partial.stat().st_size if partial.exists() else 0
        try:
            request = urllib.request.Request(item["downloadURL"], headers={"User-Agent": "town-builder", "Range": f"bytes={had}-"})
            with urllib.request.urlopen(request, timeout=60) as reply, partial.open("ab" if reply.status == 206 else "wb") as target:
                while piece := reply.read(PIECE):
                    target.write(piece)
        except OSError:
            time.sleep(min(REST * (attempt + 1), LONGEST))
        if partial.exists() and partial.stat().st_size >= item["sizeInBytes"]:
            partial.replace(file)
    raise OSError(f"{file.name} never finished")


def tops(file, bounds, crs, side):
    cloud = laspy.read(file)
    placed = CRS(cloud.header.parse_crs())
    parts = placed.sub_crs_list or [placed]
    scale = parts[1].axis_info[0].unit_conversion_factor if len(parts) > 1 else parts[0].axis_info[0].unit_conversion_factor
    keep = ~np.isin(np.asarray(cloud.classification), NOISE)
    x, y = Transformer.from_crs(parts[0], crs, always_xy=True).transform(np.asarray(cloud.x)[keep], np.asarray(cloud.y)[keep])
    cell = (bounds[2] - bounds[0]) / side
    column, row = np.floor((x - bounds[0]) / cell).astype(int), np.floor((bounds[3] - y) / cell).astype(int)
    inside = (column >= 0) & (column < side) & (row >= 0) & (row < side)
    surface = np.full(side * side, -np.inf, "f4")
    np.maximum.at(surface, row[inside] * side + column[inside], np.asarray(cloud.z)[keep][inside] * scale)
    return surface.reshape(side, side)


def tiled(folder, side):
    files = sorted((folder / TILES).glob("*.laz"))
    if not files:
        return
    with rasterio.open(folder / "elevation.tif") as source:
        ground, bounds, crs = source.read(1), source.bounds, source.crs
    surface = np.full((side, side), -np.inf, "f4")
    with ThreadPoolExecutor(2) as pool:
        for piece in pool.map(lambda file: tops(file, bounds, crs, side), files):
            surface = np.maximum(surface, piece)
    height = above(np.where(np.isfinite(surface), surface, np.nan), ground)
    if np.isfinite(height).mean() >= FILLED:
        yield TILES, height, bounds, crs


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    folder = ROOT / "raw" / parser.parse_args().name
    with rasterio.open(folder / "elevation.tif") as source:
        around = Transformer.from_crs(source.crs, 4326, always_xy=True).transform_bounds(*source.bounds)
    (folder / TILES).mkdir(exist_ok=True)
    for item in listed(around):
        print(save(item, folder / TILES).name, flush=True)


if __name__ == "__main__":
    main()
