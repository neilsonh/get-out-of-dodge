import argparse
import json
import math
import time
from pathlib import Path

import duckdb
import numpy as np
import rasterio
import shapely
from PIL import Image
from pyproj import Transformer
from rasterio.features import rasterize, shapes
from scipy import ndimage
from shapely import wkb

ROOT = Path(__file__).parent.parent
CELL = 0.5
STALL = (2.75, 5.2)
AISLE = 3.3
MODULE = 2 * AISLE + 2 * STALL[1]
SMALLEST = 150
FULL = 45
OPENED = 5
PAVED = 0.6
WALKING = {"footway", "path", "steps", "track", "cycleway", "pedestrian"}
DRIVEN = {"motorway", "trunk", "primary", "secondary", "tertiary", "residential", "unclassified", "living_street"}
MAINS = {"trunk", "primary", "secondary", "tertiary"}
TOGETHER = 36
LEAVES = 30
APART = 40
WIDE = 17
LANE = 3.5
LINE = 7.5
QUEUED = 3
ALONE = 0.35
STOP = 7
CURB = 7
SHOPS = 0.35
LONGEST = 13
GARAGES = {"underground", "multi-storey", "rooftop", "garage", "garage_boxes", "carports", "sheds"}
CARLESS = ("park", "pedestrian", "recreation", "cemetery", "golf", "horticulture")


class Space:
    def __init__(self, size, taken):
        self.side, self.half = int(size / CELL), size / 2
        self.grid = rasterio.transform.from_origin(-self.half, self.half, CELL, CELL)
        self.taken = self.drawn(taken)

    def drawn(self, shapes_):
        shapes_ = [shape for shape in shapes_ if not shape.is_empty]
        return rasterize(shapes_, (self.side, self.side), transform=self.grid, all_touched=True) == 1 if shapes_ else np.zeros((self.side, self.side), bool)

    def cells(self, x, y, ahead, wide, deep):
        s, t = np.meshgrid(np.arange(-deep / 2 + 0.2, deep / 2, 0.4), np.arange(-wide / 2 + 0.2, wide / 2, 0.4))
        at_x = x + ahead[0] * s - ahead[1] * t
        at_y = y + ahead[1] * s + ahead[0] * t
        rows = ((self.half - at_y) / CELL).astype(int)
        columns = ((at_x + self.half) / CELL).astype(int)
        if rows.min() < 0 or columns.min() < 0 or rows.max() >= self.side or columns.max() >= self.side:
            return None
        return rows, columns

    def park(self, allowed, x, y, ahead):
        cells = self.cells(x, y, ahead, STALL[0] - 0.3, STALL[1])
        if cells is None or not allowed[cells].all() or self.taken[cells].any():
            return False
        self.taken[cells] = True
        return True


def along(line, step):
    for at in np.arange(step / 2, line.length, step):
        before, after = line.interpolate(max(0, at - 0.5)), line.interpolate(min(line.length, at + 0.5))
        length = math.hypot(after.x - before.x, after.y - before.y)
        if length:
            spot = line.interpolate(at)
            yield spot.x, spot.y, (after.x - before.x) / length, (after.y - before.y) / length


def beside_aisles(space, allowed, lot, aisles):
    found = []
    off = AISLE + STALL[1] / 2
    for aisle in aisles:
        for part in shapely.get_parts(aisle.intersection(lot)):
            if part.geom_type != "LineString" or part.length < 8:
                continue
            for x, y, dx, dy in along(part, STALL[0]):
                for side in (1, -1):
                    out = -dy * side, dx * side
                    spot = x + out[0] * off, y + out[1] * off
                    if space.park(allowed, *spot, out):
                        found.append((*spot, out))
    return found


def in_rows(space, allowed, lot):
    box = lot.minimum_rotated_rectangle
    if box.geom_type != "Polygon":
        return []
    corners = np.array(box.exterior.coords)
    a, b, c = corners[:3]
    if math.dist(a, b) < math.dist(b, c):
        a, b, c = b, c, corners[3]
    long, wide = math.dist(a, b), math.dist(b, c)
    ahead, out = (b - a) / long, (c - b) / max(wide, 1e-6)
    rows = [(STALL[1] / 2 + 0.3, -1)]
    while rows[-1][0] + MODULE < wide:
        far = rows[-1][0] + STALL[1] + 2 * AISLE
        rows += [(far, 1), (far + STALL[1], -1)]
    if len(rows) == 1 and wide > STALL[1] * 2 + AISLE:
        rows.append((wide - STALL[1] / 2 - 0.3, 1))
    found = []
    for deep, side in rows:
        for step in np.arange(STALL[0], long, STALL[0]):
            spot = a + ahead * step + out * deep
            way = out * side
            if space.park(allowed, *spot, way):
                found.append((*spot, way))
    return found


def open_lots(mapped):
    lots, garages = [], []
    for shape, kind, style in mapped:
        if kind == "parking":
            (garages if style in GARAGES else lots).extend(part for part in shapely.get_parts(shape) if part.geom_type == "Polygon")
    return [lot for lot in lots if lot.area > SMALLEST], garages


def unmapped(cover, size, space, known, near):
    paved = np.kron(cover[..., 1] > PAVED * 255, np.ones((2, 2), bool))[: space.side, : space.side]
    free = paved & ~space.taken & ~space.drawn(known) & space.drawn([near])
    free = ndimage.binary_opening(free, iterations=round(OPENED / CELL))
    found = [shapely.geometry.shape(shape) for shape, value in shapes(free.astype("uint8"), mask=free, transform=space.grid) if value]
    return [piece.simplify(1) for piece in found if piece.area > SMALLEST * 3]


def flipped(way):
    return math.atan2(way[0], -way[1])


def junctions(points, reach=TOGETHER):
    if not points:
        return []
    spots = shapely.points(points)
    groups = shapely.get_parts(shapely.union_all(shapely.buffer(spots, reach / 2)))
    middles = [shapely.multipoints(spots[shapely.intersects(group, spots)]).envelope.centroid for group in groups]
    return [(middle.x, middle.y) for middle in middles]


def approaches(center, roads):
    found = []
    circle = shapely.Point(center).buffer(LEAVES).exterior
    for line, road in roads:
        hit = shapely.get_parts(line.intersection(circle))
        for spot in hit:
            if spot.geom_type != "Point":
                continue
            at = line.project(spot)
            before, after = line.interpolate(max(0, at - 1)), line.interpolate(min(line.length, at + 1))
            way = np.array([after.x - before.x, after.y - before.y])
            way /= max(np.hypot(*way), 1e-6)
            inward = np.subtract(center, (spot.x, spot.y))
            toward = float(way @ inward) > 0
            if not toward and road.get("oneway"):
                continue
            found.append((line, road, at, way if toward else -way, 1 if toward else -1))
    kept = []
    for one in sorted(found, key=lambda item: -item[1]["width"]):
        if all(one[3] @ other[3] < math.cos(math.radians(APART)) for other in kept):
            kept.append(one)
    return kept


def signals(centers, roads):
    masts, held = [], []
    for center in centers:
        ways = approaches(center, roads)
        if len(ways) < 3:
            continue
        for line, road, at, way, turn in ways:
            deep = max([w[0].distance(shapely.Point(center)) + w[1]["width"] / 2 for w in ways if abs(way @ w[3]) < 0.7], default=4)
            right = np.array([way[1], -way[0]])
            half = road["width"] / 2
            near = line.interpolate(at)
            foot = np.array([near.x, near.y])
            foot = foot + way * (float(np.subtract(center, foot) @ way) + deep + 2) + right * (half + 1.2)
            lanes = lane_count(road, False)
            arm = min(LONGEST, max(4.5, road["width"] - 1 if road.get("oneway") else half - 0.5))
            masts.append([round(foot[0], 1), round(-foot[1], 1), round(flipped(way), 3), round(arm, 1), min(3, lanes)])
            held.append((line, road, at + turn * (float(np.subtract(center, (near.x, near.y)) @ way) - deep - STOP), turn))
    return masts, held


def lane_count(road, parked):
    room = road["width"] - (4.8 if parked else 0)
    if not road.get("oneway"):
        room = (room - (LANE if road["width"] >= WIDE and not parked else 0)) / 2
    return max(1, int(room / (LANE - 0.4)))


def parked_along(line, road, built):
    if road["kind"] not in MAINS or road["width"] < 8 or road.get("oneway") and road["width"] > WIDE:
        return False
    hits = []
    for x, y, dx, dy in along(line, 9):
        for side in (1, -1):
            edge = road["width"] / 2
            ray = shapely.LineString([(x - dy * side * edge, y + dx * side * edge), (x - dy * side * (edge + CURB), y + dx * side * (edge + CURB))])
            hits.append(bool(len(built.query(ray, predicate="intersects"))))
    return bool(hits) and float(np.mean(hits)) >= SHOPS


def queues(held, parked):
    rng = np.random.default_rng(3)
    cars = []
    for line, road, at, turn in held:
        if road["kind"] not in MAINS:
            continue
        lanes = lane_count(road, parked.get(id(road), False))
        empty = int(rng.integers(lanes)) if lanes > 1 or rng.random() > ALONE else -1
        for lane in range(lanes):
            if lane == empty:
                continue
            middle = (lane + 0.5) * LANE
            off = middle - lanes * LANE / 2 if road.get("oneway") else middle + (LANE / 2 if road["width"] >= WIDE else 0.2)
            for place in range(int(rng.integers(1, QUEUED + 1))):
                back = at - turn * (place * LINE + float(rng.uniform(0, 1.2)))
                if not 1 < back < line.length - 1:
                    break
                spot, ahead = line.interpolate(back), line.interpolate(back + 0.5 * turn)
                way = np.array([ahead.x - spot.x, ahead.y - spot.y]) * 2
                x, y = spot.x + way[1] * off, spot.y - way[0] * off
                cars.append([round(x, 1), round(-y, 1), round(flipped(way), 3)])
    return cars


def thinned(cars, gap=4.6):
    kept = []
    for car in cars:
        if all(math.dist(car[:2], other[:2]) > gap or (abs(math.sin(car[2] - other[2])) < 0.2 and math.dist(car[:2], other[:2]) > 3) for other in kept):
            kept.append(car)
    return kept


def read(file, epsg, center, box, query):
    db = duckdb.connect()
    db.execute("LOAD spatial")
    to_town = Transformer.from_crs(4326, epsg, always_xy=True)
    result = []
    for shape, *rest in db.execute(f"SELECT ST_AsWKB(geometry), {query.format(file=file)}").fetchall():
        moved = shapely.transform(wkb.loads(bytes(shape)), lambda c: np.column_stack(to_town.transform(c[:, 0], c[:, 1])) - center)
        moved = shapely.make_valid(moved).intersection(box)
        if not moved.is_empty:
            result.append((moved, *rest))
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    args = parser.parse_args()
    started = time.time()
    raw, target = ROOT / "raw" / args.name, ROOT / "towns" / args.name
    town = json.loads((target / "town.json").read_text())
    street = json.loads((target / "street.json").read_text())
    size = town["size"]
    with rasterio.open(raw / "elevation.tif") as source:
        bounds, epsg = source.bounds, source.crs
    center = np.array([(bounds.left + bounds.right) / 2, (bounds.bottom + bounds.top) / 2])
    box = shapely.box(*[side * size / 2 for side in (-1, -1, 1, 1)])
    mapped = read(raw / "infrastructure.parquet", epsg, center, box, "class, source_tags['parking'] FROM '{file}' WHERE class IN ('parking', 'traffic_signals')")
    carless = [shape for shape, _ in read(raw / "land_use.parquet", epsg, center, box, f"subtype FROM '{{file}}' WHERE subtype IN {CARLESS}")]
    aisles = [part for shape, _ in read(raw / "segment.parquet", epsg, center, box, "subclass FROM '{file}' WHERE class = 'service'") for part in shapely.get_parts(shape) if part.geom_type == "LineString"]
    roads = [(shapely.LineString([(x, -z) for x, z in road["points"]]), road) for road in town["roads"] if road["kind"] in DRIVEN and len(road["points"]) > 1]
    built = [shapely.Polygon([(x, -z) for x, z in building["points"]]).buffer(0) for building in town["buildings"]]
    blocked = [line.buffer(road["width"] / 2 + 1.5) for line, road in roads]
    blocked += [shape.buffer(1) for shape in built]
    blocked += [aisle.buffer(AISLE - 0.3) for aisle in aisles]
    blocked += [shapely.LineString([(x, -z) for x, z in road["points"]]).buffer(1) for road in town["roads"] if road["kind"] in WALKING and len(road["points"]) > 1]
    blocked += [shapely.Point(x, -z).buffer(0.6) for x, z, *_ in street["trees"] or []]
    space = Space(size, blocked)
    cover = np.asarray(Image.open(target / "cover.png"))
    grass = np.kron(cover[..., 0] > 0.5 * 255, np.ones((2, 2), bool))[: space.side, : space.side]
    lots, garages = open_lots(mapped)
    tree = shapely.STRtree(built)
    shops = shapely.union_all([shapely.Point(place["at"][0], -place["at"][1]).buffer(45) for place in town["places"]] or [shapely.Point()])
    guessed = unmapped(cover, size, space, lots + garages + carless, shops)
    stalls = []
    for lot in lots + guessed:
        if sum(built[i].intersection(lot).area for i in tree.query(lot)) > 0.6 * lot.area:
            continue
        allowed = space.drawn([lot.buffer(0.6)]) & ~grass
        found = beside_aisles(space, allowed, lot, [aisles[i] for i in shapely.STRtree(aisles).query(lot, predicate="intersects")] if aisles else [])
        if len(found) * FULL < lot.area:
            found += in_rows(space, allowed, lot)
        stalls += found
    parked = {id(road): parked_along(line, road, tree) for line, road in roads}
    centers = junctions([(shape.x, shape.y) for shape, kind, _ in mapped if kind == "traffic_signals" and shape.geom_type == "Point"])
    masts, held = signals(centers, roads)
    waiting = thinned(queues(held, parked))
    result = {
        "stalls": [[round(float(x), 1), round(float(-y), 1), round(flipped(way), 3)] for x, y, way in stalls],
        "signals": masts,
        "queue": waiting,
        "parked": [i for i, road in enumerate(town["roads"]) if parked.get(id(road))],
    }
    (target / "lots.json").write_text(json.dumps(result, separators=(",", ":")))
    print(f"{len(stalls)} stalls in {len(lots)} mapped and {len(guessed)} found lots, {len(masts)} signals at {len(centers)} junctions, {len(waiting)} waiting cars, {len(result['parked'])} streets with curb parking, {time.time() - started:.0f}s")


if __name__ == "__main__":
    main()
