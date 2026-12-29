import argparse
import io
import json
import os
import shutil
import threading
import time
import urllib.request
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import duckdb
import laspy
import numpy as np
import rasterio
import shapely
from pyproj import Transformer
from shapely import wkb

from cranes import without_cranes
from endpoints import SCAN_INDEX, SCANS
from surface import utah
from tiles import NOISE, tiled
from wire import Wire

ROOT = Path(__file__).parent.parent
SPACING = 0.6
CELL = 0.5
ATTEMPTS = 4
STORE = "points"
FEW = 10
STANDING = 0.2
TEAM = 8
hired = {}


def fetch(url):
    for attempt in range(ATTEMPTS):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "town-builder"})
            with urllib.request.urlopen(request, timeout=60) as reply:
                return reply.read()
        except OSError as error:
            problem = error
        time.sleep(2**attempt)
    raise problem


def find_projects(folder):
    with rasterio.open(folder / "elevation.tif") as source:
        box, crs = source.bounds, source.crs
    to_world = Transformer.from_crs(crs, 4326, always_xy=True)
    spot = shapely.Point(to_world.transform((box.left + box.right) / 2, (box.bottom + box.top) / 2))
    covering = []
    for scan in json.loads(fetch(SCAN_INDEX))["features"]:
        outline = shapely.geometry.shape(scan["geometry"])
        if outline.contains(spot):
            covering.append((scan["properties"]["count"] / outline.area, scan["properties"]["name"]))
    return [name for _, name in sorted(covering, reverse=True)]


def stripped(measured, buildings):
    return buildings >= FEW and measured < buildings * STANDING


class Scan:
    def __init__(self, project, store):
        self.wire = Wire(f"{SCANS}/{project}", fetch)
        self.store = store
        store.mkdir(exist_ok=True)
        self.info = json.loads(self.pull("ept.json"))
        self.cube = self.info["bounds"]
        self.width = self.cube[3] - self.cube[0]

    def pull(self, path):
        kept = self.store / path.replace("/", "_")
        if kept.exists():
            return kept.read_bytes()
        data = self.wire.read(path)
        partial = kept.with_name(f"{kept.name}.{os.getpid()}.{threading.get_ident()}")
        partial.write_bytes(data)
        partial.replace(kept)
        return data

    def box(self, key):
        depth, x, y, _ = map(int, key.split("-"))
        size = self.width / 2**depth
        left, bottom = self.cube[0] + x * size, self.cube[1] + y * size
        return left, bottom, left + size, bottom + size

    def touches(self, key, bounds):
        left, bottom, right, top = self.box(key)
        return (
            left < bounds[2]
            and right > bounds[0]
            and bottom < bounds[3]
            and top > bounds[1]
        )

    def nodes(self, bounds, scale, spacing=SPACING):
        found = []
        pages = ["0-0-0-0"]
        while pages:
            page = json.loads(self.pull(f"ept-hierarchy/{pages.pop()}.json"))
            for key, count in page.items():
                if not self.touches(key, bounds):
                    continue
                depth = int(key.split("-")[0])
                parent = self.width / self.info["span"] / 2 ** max(0, depth - 1)
                if parent * scale <= spacing:
                    continue
                if count == -1:
                    pages.append(key)
                elif count > 0:
                    found.append(key)
        return sorted(set(found))

    def points(self, key):
        cloud = laspy.read(io.BytesIO(self.pull(f"ept-data/{key}.laz")))
        keep = ~np.isin(np.asarray(cloud.classification), NOISE)
        return (
            np.asarray(cloud.x)[keep],
            np.asarray(cloud.y)[keep],
            np.asarray(cloud.z)[keep],
            np.asarray(cloud.classification)[keep],
        )


def highest(column, row, z, side):
    keep = (column >= 0) & (column < side) & (row >= 0) & (row < side)
    if not keep.any():
        return None
    column, row = column[keep], row[keep]
    left, top = int(column.min()), int(row.min())
    wide, tall = int(column.max()) - left + 1, int(row.max()) - top + 1
    patch = np.full(tall * wide, -np.inf, "f4")
    np.maximum.at(patch, (row - top) * wide + column - left, z[keep])
    return top, left, patch.reshape(tall, wide)


def hire(project, store, crs, bounds, side):
    scan = Scan(project, store)
    to_town = Transformer.from_crs(int(scan.info["srs"]["horizontal"]), crs, always_xy=True)
    hired.update(scan=scan, to_town=to_town, bounds=bounds, side=side)


def tile(key):
    x, y, z, _ = hired["scan"].points(key)
    x, y = hired["to_town"].transform(x, y)
    bounds = hired["bounds"]
    return highest(((x - bounds.left) / CELL).astype(int), ((bounds.top - y) / CELL).astype(int), z, hired["side"])


def measure(folder, project):
    with rasterio.open(folder / "elevation.tif") as source:
        ground, bounds, crs = source.read(1), source.bounds, source.crs
    side = int((bounds.right - bounds.left) / CELL)
    scan = Scan(project, folder / STORE)
    to_scan = Transformer.from_crs(crs, int(scan.info["srs"]["horizontal"]), always_xy=True)
    window = to_scan.transform_bounds(*bounds)
    scale = (bounds.right - bounds.left) / (window[2] - window[0])
    surface = np.full((side, side), -np.inf, "f4")
    with ProcessPoolExecutor(TEAM, initializer=hire, initargs=(project, folder / STORE, crs, bounds, side)) as pool:
        for found in pool.map(tile, scan.nodes(window, scale)):
            if found:
                top, left, patch = found
                part = surface[top : top + patch.shape[0], left : left + patch.shape[1]]
                np.maximum(part, patch, out=part)
    repeat = round(1 / CELL)
    height = surface - ground.repeat(repeat, 0).repeat(repeat, 1)
    height[~np.isfinite(height)] = np.nan
    return height, bounds, crs


def levels(shape, height, bounds):
    inner = shape.buffer(-0.7)
    if inner.is_empty:
        return None
    left, bottom, right, top = inner.bounds
    x, y = (grid.ravel() for grid in np.meshgrid(np.arange(left, right, CELL), np.arange(bottom, top, CELL)))
    within = shapely.contains_xy(inner, x, y)
    column = ((x[within] - bounds.left) / CELL).astype(int)
    row = ((bounds.top - y[within]) / CELL).astype(int)
    valid = (column >= 0) & (column < height.shape[1]) & (row >= 0) & (row < height.shape[0])
    values = height[row[valid], column[valid]]
    values = values[np.isfinite(values) & (values > 1.5)]
    if len(values) < 12:
        return None
    low, middle, high, peak = np.percentile(values, [15, 50, 90, 99])
    return {
        "eave": round(float(low), 2),
        "middle": round(float(middle), 2),
        "high": round(float(high), 2),
        "peak": round(float(peak), 2),
        "samples": len(values),
    }


def building_heights(folder, height, bounds, crs):
    db = duckdb.connect()
    db.execute("LOAD spatial")
    rows = db.execute(
        f"SELECT id, ST_AsWKB(geometry) FROM '{folder / 'building.parquet'}'"
    ).fetchall()
    to_town = Transformer.from_crs(4326, crs, always_xy=True)
    result = {}
    for key, data in rows:
        shape = shapely.transform(
            wkb.loads(bytes(data)),
            lambda xy: np.column_stack(to_town.transform(xy[:, 0], xy[:, 1])),
        )
        found = levels(shape, height, bounds)
        if found:
            result[key] = found
    return result, len(rows)


def surveys(folder, chosen=None):
    for project in [chosen] if chosen else find_projects(folder):
        yield project, project, *measure(folder, project)
    if not chosen:
        with rasterio.open(folder / "elevation.tif") as source:
            side = int((source.bounds.right - source.bounds.left) / CELL)
        for name, *found in utah(folder, folder / STORE, fetch, side):
            yield name, "", *found
        for name, *found in tiled(folder, side):
            yield name, "", *found


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("project", nargs="?")
    args = parser.parse_args()
    folder = ROOT / "raw" / args.name
    start = time.time()
    (folder / STORE).mkdir(exist_ok=True)
    for name, points, height, bounds, crs in surveys(folder, args.project):
        height = without_cranes(height)
        result, total = building_heights(folder, height, bounds, crs)
        if not stripped(len(result), total):
            break
        print(f"{name} only holds bare ground")
        shutil.rmtree(folder / STORE)
        (folder / STORE).mkdir()
    else:
        for stale in ("height.npy", "heights.json"):
            (folder / stale).unlink(missing_ok=True)
        (folder / "scan.txt").write_text("")
        print("no usable laser scan covers this place")
        return
    (folder / "scan.txt").write_text(points)
    np.save(folder / "height.npy", height.astype("f2"))
    (folder / "heights.json").write_text(json.dumps(result))
    print(
        f"{name}: {np.isfinite(height).mean():.0%} of cells filled, "
        f"{len(result)}/{total} buildings measured in {time.time() - start:.0f}s"
    )


if __name__ == "__main__":
    main()
