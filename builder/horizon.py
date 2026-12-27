import argparse
import json
import time
from pathlib import Path

import duckdb
import numpy as np
import rasterio
import shapely
from PIL import Image
from pyproj import Transformer
from scipy.ndimage import map_coordinates
from shapely import wkb

from far import SPANS
from pull import FRINGE

ROOT = Path(__file__).parent.parent
AROUND = 960
RINGS = 120
REACH = 46
PIXELS = (4096, 1024)
JOIN = 1.4
SHIFT = 0.8
PLAIN = 4.5
FLOOR = 3.2
SMALLEST = 40
GAP = 13
WOODED = 0.06
BRIGHTEST = 105


def spots(around, rings, half, reach=REACH):
    turn = np.arange(around) / around * 2 * np.pi
    x, z = np.cos(turn), np.sin(turn)
    square = half / np.maximum(np.abs(x), np.abs(z))
    scale = reach ** (np.arange(rings) / (rings - 1))
    return scale[:, None] * square * x, scale[:, None] * square * z, scale


def sample(grid, span, x, z):
    side = grid.shape[-1]
    at = [(z / span + 0.5) * side - 0.5, (x / span + 0.5) * side - 0.5]
    return map_coordinates(grid.astype("f4"), at, order=1, mode="nearest")


def nested(near, wide, x, z):
    far = np.maximum(np.abs(x), np.abs(z)) / (SPANS["near"] / 2)
    share = np.clip((far - SHIFT) / (0.98 - SHIFT), 0, 1)
    return sample(near, SPANS["near"], x, z) * (1 - share) + sample(wide, SPANS["wide"], x, z) * share


def joined(heights, edge, scale):
    share = np.clip((scale - 1) / (JOIN - 1), 0, 1)[:, None]
    return heights + (edge - heights[0]) * (1 - share)


def outskirts(file, center, epsg, size):
    db = duckdb.connect()
    db.execute("LOAD spatial")
    rows = db.execute(f"SELECT ST_AsWKB(geometry), height, num_floors FROM '{file}'").fetchall()
    to_town = Transformer.from_crs(4326, epsg, always_xy=True)
    result = []
    for shape, height, floors in rows:
        box = shapely.transform(wkb.loads(bytes(shape)), lambda c: np.column_stack(to_town.transform(c[:, 0], c[:, 1]))).minimum_rotated_rectangle
        x, z = box.centroid.x - center[0], center[1] - box.centroid.y
        if box.geom_type != "Polygon" or box.area < SMALLEST or max(abs(x), abs(z)) < size / 2:
            continue
        corners = np.array(box.exterior.coords)
        long, wide = np.hypot(*(corners[1] - corners[0])), np.hypot(*(corners[2] - corners[1]))
        angle = np.arctan2(corners[1][1] - corners[0][1], corners[1][0] - corners[0][0])
        high = height or (floors or 0) * FLOOR or PLAIN
        result.append([round(float(v), 2) for v in (x, z, long, wide, angle, high)])
    return result


def woods(colors, size, reach, taken):
    rng = np.random.default_rng(1)
    steps = np.arange(-reach / 2, reach / 2, GAP)
    x, z = (axis.ravel() + rng.uniform(0, GAP, axis.size) for axis in np.meshgrid(steps, steps))
    outside = np.maximum(np.abs(x), np.abs(z)) > size / 2 + 2
    x, z = x[outside], z[outside]
    red, green, blue = (sample(band, SPANS["near"], x, z) for band in colors)
    lush = (2 * green - red - blue) / np.maximum(red + green + blue, 1)
    kept = (lush > WOODED) & (green < BRIGHTEST)
    spots = np.column_stack([x, z, rng.uniform(6, 12, len(x))])[kept].round(1)
    built = shapely.STRtree([shapely.Point(b[0], b[1]).buffer(max(b[2], b[3]) / 2) for b in taken])
    hit = np.unique(built.query(shapely.points(spots[:, :2]), predicate="intersects")[0])
    return np.delete(spots, hit, axis=0).tolist()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    args = parser.parse_args()
    started = time.time()
    raw, target = ROOT / "raw" / args.name, ROOT / "towns" / args.name
    town = json.loads((target / "town.json").read_text())
    size, side = town["size"], town["side"]
    far = np.load(raw / "far.npz")
    x, z, scale = spots(AROUND, RINGS, size / 2)
    edge = sample(np.fromfile(target / "terrain.bin", "<f4").reshape(side, side), size * side / (side - 1), x[0], z[0])
    heights = joined(nested(far["near_ground"], far["wide_ground"], x, z), edge, scale)
    wide, high = PIXELS
    x, z, _ = spots(wide, high, size / 2)
    bands = [nested(far["near_color"][band], far["wide_color"][band], x, z) for band in range(3)]
    Image.fromarray(np.stack(bands, axis=-1).clip(0, 255).astype("uint8")).save(target / "horizon.jpg", quality=86)
    with rasterio.open(raw / "elevation.tif") as source:
        box, epsg = source.bounds, source.crs
    center = (box.left + box.right) / 2, (box.bottom + box.top) / 2
    around = outskirts(raw / "outskirts.parquet", center, epsg, size)
    trees = woods(far["near_color"], size, FRINGE, around)
    (target / "outskirts.json").write_text(json.dumps({"buildings": around, "trees": trees}, separators=(",", ":")))
    heights.astype("<f4").tofile(target / "horizon.bin")
    rise = heights.max() - edge.mean()
    print(f"highest land {rise:.0f} m above town, {len(around)} buildings and {len(trees)} trees outside, {time.time() - started:.0f}s")


if __name__ == "__main__":
    main()
