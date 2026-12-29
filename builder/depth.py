import argparse
import json
import time
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor

import numpy as np
import rasterio
import shapely
from pyproj import Transformer
from scipy.ndimage import median_filter, uniform_filter

from home import ROOT
from machine import team
from scan import STORE, Scan
from walls import Walls

TILE = 200
REACH = 6
STEP = 0.5
WINDOW = 0.5
BIN = 0.2
FINE = 0.05
STREET = 22
LOWEST = 2.2
TALLEST = 2.8
POST = 6.5
POST_CELL = 0.5


def tops(t, z, start, stop):
    count = round((stop - start) / BIN)
    slot = ((t - start) / BIN).astype(int)
    keep = (slot >= 0) & (slot < count)
    high = np.full(count, -np.inf)
    np.maximum.at(high, slot[keep], z[keep])
    return start + (np.arange(count) + 0.5) * BIN, high


def find_edge(t, z, ground):
    at, high = tops(t, z, -2.6, 1.6)
    inside = high[(at < -1.2) & np.isfinite(high)]
    if len(inside) < 4 or np.median(inside) < ground + 2.4:
        return None
    level = np.median(inside) - 0.5
    good = np.flatnonzero(high >= level)
    return at[good[-1]] + BIN / 2 if len(good) else None


def find_cover(t, z, start):
    if len(t) < 6:
        return None
    best, chosen = 0, None
    order = np.argsort(t)
    t, z = t[order], z[order]
    picks = np.linspace(0, len(t) - 1, min(len(t), 16)).astype(int)
    for i in picks:
        for j in picks[::-1]:
            run = t[j] - t[i]
            if run < 0.45:
                break
            slope = (z[j] - z[i]) / run
            if not -3.2 < slope < 0.25:
                continue
            near = np.abs(z - z[i] - slope * (t - t[i])) < 0.11 * np.hypot(1, slope)
            if near.sum() > best:
                best, chosen = near.sum(), near
    if best < 6:
        return None
    a, b = t[chosen], z[chosen]
    gaps = np.flatnonzero(np.diff(a) > 0.55)
    if len(gaps):
        a, b = a[: gaps[0] + 1], b[: gaps[0] + 1]
    if len(a) < 6 or a[0] - start > 0.75 or a[-1] - start < 0.45:
        return None
    slope, base = np.polyfit(a, b, 1)
    return base + slope * start, base + slope * a[-1], a[-1] - start, chosen, order


def alike(a, b):
    return abs(a[0] - b[0]) < 0.5 and abs(a[1] - b[1]) < 0.5 and abs(a[2] - b[2]) < 0.6


def group(slices, length):
    runs = []
    for index, cover in slices:
        for run in runs:
            if index - run["last"] <= 2 and alike(cover, np.median(run["items"], axis=0)):
                run["items"].append(cover)
                run["last"] = index
                break
        else:
            runs.append({"first": index, "last": index, "items": [cover]})
    result = []
    for run in runs:
        if len(run["items"]) < 3:
            continue
        top, low, reach = np.median(run["items"], axis=0)
        result.append(
            {
                "from": round(max(0, run["first"] * STEP), 2),
                "to": round(min(length, (run["last"] + 1) * STEP), 2),
                "top": round(float(top), 2),
                "low": round(float(low), 2),
                "reach": round(float(reach), 2),
            }
        )
    return result


def simplify(line):
    return [list(p) for p in shapely.LineString(line).simplify(0.14).coords]


def read_wall(wall, points, ground):
    start = np.array(wall["start"])
    along = (np.array(wall["end"]) - start) / wall["length"]
    offset = points[:, :2] - start
    s, t, z = offset @ along, offset @ np.array(wall["out"]), points[:, 2]
    near = (s > -0.3) & (s < wall["length"] + 0.3) & (t > -2.7) & (t < REACH)
    s, t, z = s[near], t[near], z[near]
    count = max(1, int(wall["length"] / STEP))
    centers = (np.arange(count) + 0.5) * STEP
    parts = [np.abs(s - center) < WINDOW for center in centers]
    edges = [find_edge(t[part], z[part], ground) for part in parts]
    known = [edge for edge in edges if edge is not None]
    if len(known) < max(3, count * 0.5):
        return None
    front = float(np.clip(np.median(known), -1.7, 1.5))
    skyline = []
    for part in parts:
        band = part & (t > front - 1.1) & (t < front + 0.15) & (z > ground + 2.2)
        skyline.append(np.percentile(z[band], 94) if band.sum() > 3 else np.nan)
    skyline = np.array(skyline)
    skyline[skyline > wall["top"] + TALLEST] = np.nan
    if count >= 6:
        for ends, inner in ((slice(0, 2), 2), (slice(-2, None), -3)):
            stray = np.abs(skyline[ends] - skyline[inner]) > 0.7
            skyline[ends] = np.where(stray, skyline[inner], skyline[ends])
    if np.isfinite(skyline).mean() < 0.6:
        return None
    fill = np.interp(centers, centers[np.isfinite(skyline)], skyline[np.isfinite(skyline)])
    fill = median_filter(fill, 3, mode="nearest")
    layers = []
    for index, part in enumerate(parts):
        band = part & (t > front + 0.12) & (z > ground + LOWEST) & (z < fill[index] - 0.3)
        a, b = t[band], z[band]
        for _ in range(2):
            found = find_cover(a, b, front)
            if not found:
                break
            layers.append((index, found[:3]))
            a, b = a[found[4]][~found[3]], b[found[4]][~found[3]]
    line = [(0, fill[0]), *zip(centers.tolist(), fill.tolist()), (wall["length"], fill[-1])]
    return {
        "offset": round(front, 2),
        "outline": [[round(float(a), 2), round(float(b), 2)] for a, b in simplify(line)],
        "covers": group(layers, wall["length"]),
    }


def find_poles(points, height, east, north, half):
    inside = (np.abs(points[:, 0] - east) < half + 2) & (np.abs(points[:, 1] - north) < half + 2)
    x, y, up = points[inside, 0], points[inside, 1], height[inside]
    side = int((2 * half + 4) / POST_CELL)
    column = ((x - east + half + 2) / POST_CELL).astype(int).clip(0, side - 1)
    row = ((y - north + half + 2) / POST_CELL).astype(int).clip(0, side - 1)
    top = np.zeros((side, side))
    np.maximum.at(top, (row, column), np.where(up < 25, up, 0))
    trunk = (up > 1.5) & (up < 9.5)
    filled = np.zeros((side, side, 8), bool)
    filled[row[trunk], column[trunk], (up[trunk] - 1.5).astype(int)] = True
    filled = filled.sum(axis=2)
    high = (top > 4).astype("f4")
    ring = (uniform_filter(high, 7) * 49 - uniform_filter(high, 3) * 9) / 40
    found = np.argwhere((filled >= 5) & (top > POST) & (ring < 0.3))
    spots = []
    for r, c in found[np.argsort(-filled[tuple(found.T)])] if len(found) else []:
        spot = (east - half - 2 + (c + 0.5) * POST_CELL, north - half - 2 + (r + 0.5) * POST_CELL)
        own = abs(spot[0] - east) <= half and abs(spot[1] - north) <= half
        if own and all(np.hypot(spot[0] - a, spot[1] - b) > 3 for a, b in spots):
            spots.append(spot)
    return [[round(float(a), 2), round(float(b), 2)] for a, b in spots]


def read_tile(job):
    name, project, east, north = job
    town = ROOT / "towns" / name
    walls = Walls(town)
    roads = shapely.STRtree(
        [
            shapely.LineString([(x, -z) for x, z in road["points"]])
            for road in walls.town["roads"]
            if road["width"] >= 5
        ]
    )
    half = TILE / 2
    mine = []
    for wall in walls.near(east, north, half * 1.5):
        middle = np.add(wall["start"], wall["end"]) / 2
        if abs(middle[0] - east) > half or abs(middle[1] - north) > half:
            continue
        ahead = shapely.LineString([middle + np.multiply(wall["out"], 0.6), middle + np.multiply(wall["out"], STREET)])
        origin = shapely.Point(ahead.coords[0])
        crossed = roads.geometries.take(roads.query(ahead, predicate="intersects"))
        if not len(crossed):
            continue
        curb = min(origin.distance(ahead.intersection(road)) for road in crossed)
        path = shapely.LineString([ahead.coords[0], ahead.interpolate(max(curb, 0.1))])
        if not len(walls.index.query(path, predicate="intersects")):
            mine.append(wall)
    with rasterio.open(ROOT / "raw" / name / "elevation.tif") as source:
        crs, box = source.crs, source.bounds
    x, y = (box.left + box.right) / 2, (box.bottom + box.top) / 2
    scan = Scan(project, ROOT / "raw" / name / STORE)
    code = int(scan.info["srs"]["horizontal"])
    to_scan = Transformer.from_crs(crs, code, always_xy=True)
    to_town = Transformer.from_crs(code, crs, always_xy=True)
    pad = half + 28
    window = to_scan.transform_bounds(x + east - pad, y + north - pad, x + east + pad, y + north + pad)
    clouds = []
    keys = scan.nodes(window, 2 * pad / (window[2] - window[0]), FINE)
    with ThreadPoolExecutor(5) as pool:
        parts = list(pool.map(scan.points, keys))
    for a, b, z, _ in parts:
        a, b = to_town.transform(a, b)
        keep = (abs(a - x - east) < pad) & (abs(b - y - north) < pad)
        clouds.append(np.column_stack([a[keep] - x, b[keep] - y, z[keep]]))
    points = np.vstack(clouds)
    points = points[np.argsort(points[:, 0])]
    size, grid, last = walls.town["size"] / 2, walls.town["grid"], walls.town["side"] - 1
    rows = np.clip(np.round((size - points[:, 1]) / grid), 0, last).astype(int)
    columns = np.clip(np.round((points[:, 0] + size) / grid), 0, last).astype(int)
    poles = find_poles(points, points[:, 2] - walls.ground[rows, columns], east, north, half)
    found = []
    for wall in mine:
        xs = sorted((wall["start"][0], wall["end"][0]))
        first, last = np.searchsorted(points[:, 0], (xs[0] - 7, xs[1] + 7))
        middle = np.add(wall["start"], wall["end"]) / 2 + np.multiply(wall["out"], 1.5)
        shape = read_wall(wall, points[first:last], walls.height_at(*middle))
        if shape:
            building = walls.town["buildings"][wall["building"]]
            found.append({"id": building["id"], "edge": wall["edge"], **shape})
    return found, poles


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("project", nargs="?")
    parser.add_argument("--near", type=float, nargs=3)
    args = parser.parse_args()
    begin = time.time()
    town = ROOT / "towns" / args.name
    half = json.loads((town / "town.json").read_text())["size"] / 2
    spots = np.arange(-half + TILE / 2, half, TILE)
    noted = ROOT / "raw" / args.name / "scan.txt"
    project = args.project or noted.read_text().strip()
    if not project:
        for name in ("shapes.json", "poles.json"):
            (town / name).write_text("[]")
        print("no laser scan to measure walls from")
        return
    jobs = [(args.name, project, east, north) for east in spots for north in spots]
    if args.near:
        x, y, reach = args.near
        jobs = [job for job in jobs if abs(job[2] - x) < reach and abs(job[3] - y) < reach]
    with ProcessPoolExecutor(team(10, 1.2, 1.5)) as pool:
        tiles = list(pool.map(read_tile, jobs))
    found = [wall for batch, _ in tiles for wall in batch]
    poles = [pole for _, batch in tiles for pole in batch]
    (town / "shapes.json").write_text(json.dumps(found))
    (town / "poles.json").write_text(json.dumps(poles))
    covers = sum(bool(wall["covers"]) for wall in found)
    print(f"{len(found)} walls measured, {covers} with awnings or porches, {len(poles)} poles, {time.time() - begin:.0f}s")


if __name__ == "__main__":
    main()
