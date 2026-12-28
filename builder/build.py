import argparse
import json
import random
import zlib
from pathlib import Path

import duckdb
import numpy as np
import rasterio
import shapely
from pyproj import Transformer
from rasterio.features import rasterize
from shapely import wkb

from grade import grade
from listing import listed
from outline import trace
from parts import STORY, assemble, belongs, dressed, painted
from pits import without_pits
from roofs import scanned_roof
from scan import levels
from start import start
from widths import measure

ROOT = Path(__file__).parent.parent
GRID = 2
TALLER, SHORT, EMPTY, LEAST_STORY = 8, 0.6, 3.5, 2.5
TREE_GAP = 3
MAX_RISE = 6
ROAD_WIDTHS = {
    "motorway": 15,
    "trunk": 13,
    "primary": 11,
    "secondary": 10,
    "tertiary": 8.5,
    "residential": 7,
    "unclassified": 7,
    "living_street": 6,
    "service": 4.5,
    "unknown": 5,
    "track": 3,
    "footway": 1.8,
    "path": 1.6,
    "steps": 1.8,
    "cycleway": 2.5,
}
CURBED = {"motorway", "trunk", "primary", "secondary", "tertiary", "residential", "unclassified", "living_street"}
ON_FOOT = {"footway", "path", "steps", "pedestrian", "cycleway"}
MARKED = {"crosswalk", "sidewalk"}
NATURAL = {"resource_extraction", "recreation", "golf", "winter_sports", "landfill"}
GREEN = 0.12
LOW = 2
TALL_FLOORS = 3


def buried(levels):
    return bool(levels) and all(rule["value"] < 0 and not rule["between"] for rule in levels)


def tunnel(flags):
    return any("is_tunnel" in flag["values"] and not flag["between"] for flag in flags or ())


def lowered(scan, drop):
    return {key: value if key == "samples" else round(value - drop, 2) for key, value in scan.items()}


def read_layer(folder, layer, columns):
    db = duckdb.connect()
    db.execute("LOAD spatial")
    rows = db.execute(
        f"SELECT ST_AsWKB(geometry), {columns} FROM '{folder / layer}.parquet'"
    ).fetchall()
    return [(wkb.loads(bytes(row[0])), *row[1:]) for row in rows]


def one_way(rules):
    for rule in rules or ():
        when = rule["when"] or {}
        if rule["access_type"] == "denied" and when.get("heading") and not when.get("mode") and not when.get("vehicle"):
            return when["heading"]
    return None


def parts(shape, kind):
    pieces = shape.geoms if hasattr(shape, "geoms") else [shape]
    return [piece for piece in pieces if piece.geom_type == kind and not piece.is_empty]


def distinct(keys):
    seen = {}
    result = []
    for key in keys:
        seen[key] = seen.get(key, 0) + 1
        result.append(key if seen[key] == 1 else f"{key}-{seen[key]}")
    return result


def unbuilt(mapped, floors, scan):
    if not mapped or mapped < TALLER or scan["peak"] > mapped * SHORT:
        return False
    return scan["middle"] < EMPTY or bool(floors and scan["peak"] < floors * LEAST_STORY)


class Town:
    def __init__(self, folder):
        self.folder = folder
        with rasterio.open(folder / "elevation.tif") as source:
            self.ground = source.read(1)
            self.transform = source.transform
            self.bounds = source.bounds
            self.crs = source.crs
        with rasterio.open(folder / "aerial.tif") as source:
            self.aerial = source.read()
            self.aerial_transform = source.transform
        measured = folder / "heights.json"
        self.measured = json.loads(measured.read_text()) if measured.exists() else {}
        for _, key, mapped, floors in read_layer(folder, "building", "id, height, num_floors") if self.measured else ():
            if key in self.measured and unbuilt(mapped, floors, self.measured[key]):
                del self.measured[key]
        scan = folder / "height.npy"
        self.scan = np.load(scan) if scan.exists() else None
        self.size = round(self.bounds.right - self.bounds.left)
        self.x = (self.bounds.left + self.bounds.right) / 2
        self.y = (self.bounds.bottom + self.bounds.top) / 2
        self.to_utm = Transformer.from_crs(4326, self.crs, always_xy=True)
        self.box = shapely.box(*self.bounds)

    def project(self, shape):
        return shapely.transform(
            shape, lambda xy: np.column_stack(self.to_utm.transform(xy[:, 0], xy[:, 1]))
        )

    def local(self, coords):
        return [[round(x - self.x, 2), round(self.y - y, 2)] for x, y, *_ in coords]

    def around_center(self, shape):
        return shapely.transform(self.project(shape), lambda xy: xy - (self.x, self.y))

    def fill_pits(self):
        buildings = [(self.around_center(shape), key) for shape, key in read_layer(self.folder, "building", "id")]
        segments = [
            (self.around_center(shape), kind)
            for shape, kind, roads, rails in read_layer(self.folder, "segment", "class, road_flags, rail_flags")
            if not tunnel(roads) and not tunnel(rails)
        ]
        natural = [self.around_center(shape) for shape, kind in read_layer(self.folder, "water", "subtype") if kind != "human_made"]
        natural += [self.around_center(shape) for shape, kind in read_layer(self.folder, "land_use", "subtype") if kind in NATURAL]
        streets = [shape for shape, kind in segments if kind in CURBED]
        ways = [shape for shape, kind in segments if kind not in ON_FOOT]
        filled = without_pits(self.ground, [shape for shape, _ in buildings], streets, ways, natural)
        lift = filled - self.ground
        self.ground = filled
        if self.scan is None or not lift.any():
            return lift
        self.scan = self.scan - lift.repeat(2, 0).repeat(2, 1)
        for shape, key in buildings:
            if key in self.measured:
                x, y = shape.representative_point().coords[0]
                row, column = int(self.size / 2 - y), int(x + self.size / 2)
                if 0 <= row < self.size and 0 <= column < self.size:
                    self.measured[key] = lowered(self.measured[key], float(lift[row, column]))
        return lift

    def heights(self, coords):
        points = np.asarray(coords)
        columns = np.clip((points[:, 0] - self.bounds.left).astype(int), 0, self.size - 1)
        rows = np.clip((self.bounds.top - points[:, 1]).astype(int), 0, self.size - 1)
        return self.ground[rows, columns]

    def roof_color(self, polygon):
        inner = polygon.buffer(-1)
        shape = polygon if inner.is_empty else inner
        left, bottom, right, top = shape.bounds
        step = 0.5
        c0 = max(0, int((left - self.bounds.left) / step))
        c1 = int((right - self.bounds.left) / step) + 1
        r0 = max(0, int((self.bounds.top - top) / step))
        r1 = int((self.bounds.top - bottom) / step) + 1
        window = self.aerial[:3, r0:r1, c0:c1]
        if window.size == 0:
            return "#777777"
        origin = self.aerial_transform * rasterio.Affine.translation(c0, r0)
        mask = rasterize([shape], window.shape[1:], transform=origin, all_touched=True)
        pixels = window[:, mask == 1]
        if pixels.size == 0:
            return "#777777"
        return "#%02x%02x%02x" % tuple(int(v) for v in np.median(pixels, axis=1))

    def under_trees(self, key, mapped):
        scan = self.measured.get(key)
        return bool(scan and mapped and scan["middle"] > mapped + TREE_GAP)

    def shape_height(self, key, mapped, area, gabled, floors=None):
        fallback = mapped or (floors * STORY if floors and floors >= TALL_FLOORS else 4 if area < 380 else 6)
        scan = self.measured.get(key)
        if not scan or self.under_trees(key, mapped):
            wall = max(2.7, fallback * 0.75) if gabled else max(3, fallback)
            return wall, wall + 1.6
        if not gabled:
            return max(2.7, scan["middle"]), None
        wall = max(2.5, scan["eave"])
        return wall, max(wall + 0.8, min(scan["high"], wall + MAX_RISE))

    def shell(self, key, mapped, polygon):
        scan = self.measured.get(key)
        if self.scan is None or not scan or self.under_trees(key, mapped):
            return None
        found = scanned_roof(self.scan, self.bounds, polygon, max(2.5, scan["eave"]))
        if not found:
            return None
        return self.surface(*found)

    def building_parts(self):
        found = {}
        if not (self.folder / "building_part.parquet").exists():
            return found
        for shape, owner, hidden, *rest in read_layer(
            self.folder,
            "building_part",
            "building_id, is_underground, height, min_height, num_floors, roof_shape, roof_height, roof_direction, facade_color, facade_material",
        ):
            if not hidden:
                found.setdefault(owner, []).extend((polygon, *rest) for polygon in parts(self.project(shape), "Polygon"))
        return found

    def risen(self, key, polygon, height, floors, roof, look, pieces):
        whole = roof[0] and roof[1] and not pieces
        if whole:
            pieces = [(polygon, height, None, floors, *roof, *look)]
        measured = None if whole or self.under_trees(key, height) else (self.measured.get(key) or {}).get("middle")
        body, tops = assemble(polygon, pieces, height, measured)
        return body, [
            {
                "points": self.local((shell[0][: shell[3]] if shell else list(shape.exterior.coords)[:-1])),
                "base": round(base, 2),
                "height": round(wall, 2),
                "shell": self.surface(*shell) if shell else None,
                "wall": painted(color),
                "material": material,
            }
            for shape, base, wall, shell, color, material in tops
        ]

    def surface(self, points, heights, faces, edge):
        return {
            "points": self.local(points),
            "heights": [round(float(h), 2) for h in heights],
            "faces": faces.ravel().tolist(),
            "rim": [round(float(h), 2) for h in heights[:edge]],
        }

    def measure_apart(self, found, ids):
        shared = {key for (_, key, *_), own in zip(found, ids) if own != key}
        for (polygon, key, *_), own in zip(found, ids):
            if key in shared and self.scan is not None:
                self.measured[own] = levels(polygon, self.scan, self.bounds)

    def buildings(self):
        found = []
        pieces = self.building_parts()
        for shape, key, height, name, use, floors, color, material, *roof in read_layer(
            self.folder,
            "building",
            "id, height, names.primary, class, num_floors, facade_color, facade_material, roof_shape, roof_height, roof_direction",
        ):
            for polygon in parts(self.project(shape), "Polygon"):
                if self.box.contains(polygon) and polygon.area >= 12:
                    polygon = shapely.orient_polygons(polygon.simplify(0.2))
                    detached = key in pieces and not belongs(polygon, pieces[key])
                    look = dressed(color, material, [] if detached else pieces.get(key, []))
                    found.append((polygon, key, *((None, name, use, None) if detached else (height, name, use, floors)), roof, look))
        mapped = [item[0] for item in found]
        index = near = shapely.STRtree(mapped)
        if self.scan is not None:
            found = [
                (
                    trace(
                        self.scan,
                        self.bounds,
                        polygon,
                        [mapped[other] for other in near.query(polygon.buffer(3)) if other != spot],
                    ),
                    *rest,
                )
                for spot, (polygon, *rest) in enumerate(found)
            ]
        result = []
        ids = distinct([key for _, key, *_ in found])
        self.measure_apart(found, ids)
        for (polygon, key, height, name, use, floors, roof, look), drawn, own in zip(found, mapped, ids):
            ring = list(polygon.exterior.coords)[:-1]
            around = self.heights(ring)
            rectangle = polygon.minimum_rotated_rectangle
            neighbors = (
                len(index.query(drawn, predicate="dwithin", distance=0.6)) - 1
            )
            gabled = (
                neighbors == 0
                and polygon.area < 380
                and polygon.area / rectangle.area > 0.8
            )
            wall, ridge = self.shape_height(own, height, polygon.area, gabled, floors)
            in_row = neighbors >= 2
            own_parts = pieces.get(key, [])
            body, tops = self.risen(own, drawn, height, floors, roof, look, own_parts) if own_parts and not gabled else (None, [])
            shell = None if gabled or in_row or tops else self.shell(own, height, polygon)
            if shell:
                wall = min(shell["rim"])
            if not own_parts and not gabled and not shell:
                body, tops = self.risen(own, drawn, height, floors, roof, look, own_parts)
            if tops:
                wall, ridge = body, None
            result.append(
                {
                    "id": own,
                    "points": self.local(ring),
                    "shell": shell,
                    "tops": tops,
                    "low": round(float(around.min()), 2),
                    "floor": round(float(np.median(around)), 2),
                    "height": round(wall, 2),
                    "ridge": round(ridge, 2) if ridge else None,
                    "roof": self.roof_color(polygon),
                    "wall": painted(look[0]),
                    "material": look[1],
                    "gable": self.local(list(rectangle.exterior.coords)[:4])
                    if gabled
                    else None,
                    "name": name,
                    "use": use,
                    "seed": zlib.crc32(own.encode()) % 100000,
                }
            )
        return result

    def lawn(self, x, y):
        column, row = int((x - self.bounds.left) * 2), int((self.bounds.top - y) * 2)
        _, high, wide = self.aerial.shape
        if not (0 <= row < high and 0 <= column < wide):
            return False
        red, infrared = float(self.aerial[0, row, column]), float(self.aerial[3, row, column])
        if (infrared - red) / max(infrared + red, 1) <= GREEN:
            return False
        return self.scan is None or not self.scan[row, column] >= LOW

    def roads(self):
        found = [
            (line.reverse() if one_way(rules) == "forward" else line, name, kind, use if use in MARKED else None, bool(one_way(rules)))
            for shape, name, kind, use, levels, rules in read_layer(
                self.folder, "segment", "names.primary, class, subclass, level_rules, access_restrictions"
            )
            if not buried(levels)
            for line in parts(self.project(shape).intersection(self.box), "LineString")
        ]
        curbed = [(line, (name, kind, single)) for line, name, kind, _, single in found if kind in CURBED]
        sidewalks = [line for line, _, _, use, _ in found if use == "sidewalk"]
        widths = iter(measure(curbed, sidewalks, self.lawn))
        result = []
        for line, name, kind, use, single in found:
            width = next(widths) if kind in CURBED else None
            result.append(
                {
                    "points": self.local(line.coords),
                    "name": name,
                    "kind": kind,
                    "use": use,
                    "oneway": single,
                    "width": width or ROAD_WIDTHS.get(kind, 5),
                }
            )
        return result

    def places(self):
        result = []
        for shape, name, kind, what, sure, status in read_layer(
            self.folder, "place", "names.primary, basic_category, taxonomy.primary, confidence, operating_status"
        ):
            point = self.project(shape)
            if name and self.box.contains(point):
                result.append(
                    ({"at": self.local(point.coords)[0], "name": name, "kind": kind, "what": what}, sure, status)
                )
        return listed(result)

    def trees(self, buildings, roads):
        red, _, _, infrared = self.aerial.astype(np.float32)
        green = (infrared - red) / np.maximum(infrared + red, 1)
        canopy = (green > 0.12) & (red < 125)
        blocked = [shapely.Polygon(b["points"]).buffer(1.5) for b in buildings]
        blocked += [
            shapely.LineString(r["points"]).buffer(r["width"] / 2 + 1) for r in roads
        ]
        tree = shapely.STRtree(blocked)
        rng = random.Random(1)
        cell = 16
        result = []
        for row in range(0, canopy.shape[0] - cell, cell):
            for column in range(0, canopy.shape[1] - cell, cell):
                cover = canopy[row : row + cell, column : column + cell].mean()
                if cover < 0.55:
                    continue
                x = (column + rng.uniform(2, cell - 2)) / 2 - self.size / 2
                z = (row + rng.uniform(2, cell - 2)) / 2 - self.size / 2
                if len(tree.query(shapely.Point(x, z), predicate="intersects")):
                    continue
                result.append(
                    [round(x, 1), round(z, 1), round(rng.uniform(6, 9) + 4 * cover, 1)]
                )
        return result

    def terrain(self, buildings, roads):
        steps = np.arange(0, self.size + 1, GRID)
        index = np.clip(steps, 0, self.size - 1)
        ground = self.ground[np.ix_(index, index)].astype("<f4")
        side = len(steps)
        corner = -self.size / 2 - GRID / 2
        built = rasterize(
            [shapely.Polygon([(x, -z) for x, z in b["points"]]).buffer(1) for b in buildings] or [shapely.Point(0, 0)],
            (side, side),
            transform=rasterio.transform.from_origin(corner, -corner, GRID, GRID),
        )
        driven = [
            (shapely.LineString([(x, -z) for x, z in road["points"]]), road["width"])
            for road in roads
            if road["kind"] in CURBED | {"service"}
        ]
        return ground, grade(ground, GRID, driven, built == 1), side


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    args = parser.parse_args()
    town = Town(ROOT / "raw" / args.name)
    target = ROOT / "towns" / args.name
    target.mkdir(parents=True, exist_ok=True)
    lift = town.fill_pits()
    buildings = town.buildings()
    roads = town.roads()
    trees = town.trees(buildings, roads)
    places = town.places()
    measured, terrain, side = town.terrain(buildings, roads)
    (town.folder / "ground.bin").write_bytes(measured.tobytes())
    (target / "terrain.bin").write_bytes(terrain.tobytes())
    with rasterio.open(
        target / "ground.jpg",
        "w",
        driver="JPEG",
        width=town.aerial.shape[2],
        height=town.aerial.shape[1],
        count=3,
        dtype="uint8",
        quality=82,
    ) as image:
        image.write(town.aerial[:3])
    (target / "town.json").write_text(
        json.dumps(
            {
                "name": args.name,
                "size": town.size,
                "grid": GRID,
                "side": side,
                "buildings": buildings,
                "roads": roads,
                "places": places,
                "trees": trees,
                "start": start({"buildings": buildings, "roads": roads, "places": places}),
            },
            separators=(",", ":"),
        )
    )
    fronts = ROOT / "builder" / "fronts" / f"{args.name}.json"
    (target / "hand.json").write_text(
        fronts.read_text() if fronts.exists() else "[]"
    )
    print(
        f"{len(buildings)} buildings, {len(roads)} roads, "
        f"{len(places)} places, {len(trees)} trees, "
        f"{(lift > 0.1).sum()} square metres of pit filled"
    )


if __name__ == "__main__":
    main()
