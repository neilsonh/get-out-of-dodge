import argparse
import json
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
import rasterio
import shapely
import shapely.ops
from rasterio.features import rasterize
from scipy import ndimage
from shapely.ops import substring

from medians import planted, split

ROOT = Path(__file__).parent.parent
CELL = 0.5
DRIVEN = 4
MAINS = {"trunk", "primary", "secondary", "tertiary"}
RAILS = {"standard_gauge", "narrow_gauge", "tram", "light_rail", "subway", "funicular", "monorail"}
PAVED = {"footway", "steps", "pedestrian"}
DIRT = {"path", "track"}
WALKED = {"footway", "path", "steps", "track", "cycleway", "pedestrian"}
CORNER = 3
WALK = 2
GAP = 2.75
WIDE_GAP = 4.5
NEAR = 6.5
PIECE = 20
GREEN = 0.12
GRASSY = 0.5
SMALLEST = 2
STEP = 4
TIDY = 0.12
TALL = 3
WINDOW = 9
WIDEST = 9
SLIM = 0.2
REACH = 3
LOWEST = 2.5
LOW = 2
HIGHEST = 13
GRAY = 0.16
COARSE = 2
SOFT = 0.8
SHADED = 0.6
PAVABLE, STEEP = 0.2, 0.3
SLOPES = 4
CURBSIDE = 6
BLURS = (2, 12, 60)
TINT = 4
HALF_WALK = 1.5
PAINTED = 15
SHORTEST = 3
BRIGHTER = 0.08
STREETS = MAINS | {"motorway", "residential", "unclassified", "living_street"}
SHOVE = 5
ASIDE = 0.6
SHORE = 2
ROADSIDE = 128
GROWS = 0.35
PLANTS = 8
FILLET = 14
MIDDLE = 26
WIDE_ROAD = 12
TEAM = 4


def local_grid(size):
    return rasterio.transform.from_origin(-size / 2, size / 2, CELL, CELL)


def lines(roads, keep):
    return [
        (shapely.LineString([(x, -z) for x, z in road["points"]]), road)
        for road in roads
        if keep(road) and len(road["points"]) > 1
    ]


def settle(town, shapes):
    buildings = {building["id"]: building for building in town["buildings"]}
    for shape in shapes:
        building = buildings.get(shape["id"])
        if not building or building["gable"] or building["shell"]:
            continue
        points = building["points"]
        edge = shape["edge"]
        after = (edge + 1) % len(points)
        (ax, az), (bx, bz) = points[edge], points[after]
        length = np.hypot(bx - ax, bz - az)
        out = -(bz - az) / length * shape["offset"], (bx - ax) / length * shape["offset"]
        points[edge] = [ax + out[0], az + out[1]]
        points[after] = [bx + out[0], bz + out[1]]


def footprint(building):
    points = (building["shell"] or building)["points"]
    return shapely.Polygon([(x, -z) for x, z in points]).buffer(0)


def pieces(shape):
    found = shape.geoms if hasattr(shape, "geoms") else [shape]
    return [piece for piece in found if piece.geom_type == "Polygon" and not piece.is_empty]


def share(mask, shape, grid):
    left, bottom, right, top = shape.bounds
    side = mask.shape[0]
    c0 = max(0, int((left + side * CELL / 2) / CELL))
    c1 = min(side, int((right + side * CELL / 2) / CELL) + 1)
    r0 = max(0, int((side * CELL / 2 - top) / CELL))
    r1 = min(side, int((side * CELL / 2 - bottom) / CELL) + 1)
    if c1 <= c0 or r1 <= r0:
        return 0
    window = grid * rasterio.Affine.translation(c0, r0)
    inside = rasterize([shape], (r1 - r0, c1 - c0), transform=window, all_touched=True) == 1
    return float(mask[r0:r1, c0:c1][inside].mean()) if inside.any() else 0


def triangles(shape):
    spots = {}
    corners = []
    for piece in pieces(shape.simplify(TIDY)):
        if piece.area < SMALLEST:
            continue
        cut = shapely.constrained_delaunay_triangles(shapely.segmentize(piece, STEP))
        for triangle in cut.geoms:
            for x, y in list(triangle.exterior.coords)[:3]:
                corners.append(spots.setdefault((round(x, 1), round(-y, 1)), len(spots)))
    return {"points": [v for spot in spots for v in spot], "corners": corners}


def meetings(driven):
    mains = [(line, r) for line, r in driven if r["kind"] in MAINS and r["width"] >= WIDE_ROAD]
    index = shapely.STRtree([line for line, _ in mains])
    found = []
    for spot, (line, r) in enumerate(mains):
        for other in index.query(line, predicate="intersects"):
            if other > spot and mains[other][1]["name"] != r["name"]:
                found += [part.centroid for part in shapely.get_parts(line.intersection(mains[other][0]))]
    return found


def widened(roads, keep=lambda road: True):
    return shapely.union_all([line.buffer(road["width"] / 2) for line, road in roads if keep(road)])


def without(shapes, taken, pool):
    shares = [shapes[turn::TEAM] for turn in range(TEAM)]
    result = [None] * len(shapes)
    for turn, cut in enumerate(pool.map(lambda some: shapely.difference(some, taken) if some else [], shares)):
        result[turn::TEAM] = cut
    return result


def walks(town, green, grid, bright, feet, pool):
    driven = lines(town["roads"], lambda r: r["width"] >= DRIVEN and r["kind"] not in WALKED | RAILS)
    asphalt = pool.submit(widened, driven)
    main = pool.submit(widened, driven, lambda r: r["kind"] in MAINS)
    streets = pool.submit(widened, driven, lambda r: r["kind"] in STREETS)
    built = pool.submit(shapely.union_all, feet)
    mapped = pool.submit(lambda: shapely.union_all([line.buffer(HALF_WALK) for line, _ in lines(town["roads"], lambda r: r.get("use") == "sidewalk")]))
    islands = split(driven, pool.map)
    centers = shapely.union_all([spot.buffer(MIDDLE) for spot in meetings(driven)])
    asphalt, main, streets, built, mapped = (part.result() for part in (asphalt, main, streets, built, mapped))
    dividers = shapely.union_all(islands)
    road = asphalt.union(main.buffer(FILLET).buffer(-FILLET).intersection(centers).difference(dividers))
    curbed = road.buffer(CORNER).buffer(-CORNER).difference(dividers)
    strips = []
    for line, r in driven:
        if r["kind"] not in MAINS:
            continue
        for start in np.arange(0, line.length, PIECE):
            part = substring(line, start, min(line.length, start + PIECE))
            for side in (1, -1):
                strips.append(part.buffer(side * (r["width"] / 2 + WALK), single_sided=True))
    strips = [strip for strip in without(strips, curbed, pool) if not strip.is_empty and share(green, strip, grid) < GRASSY]
    solid = shapely.union_all([built, curbed, mapped, dividers])

    def filled(gap, around):
        closed = solid.buffer(gap).buffer(-gap)
        fill = closed.intersection(around.buffer(NEAR)).difference(solid)
        return [p for p in pieces(fill) if p.area > SMALLEST and share(green, p, grid) < GRASSY]

    fills = [piece for found in pool.map(filled, (GAP, WIDE_GAP), (curbed, main)) for piece in found]
    walk = shapely.union_all([mapped, *strips, *fills]).difference(curbed).difference(built).difference(dividers)
    walk = walk.buffer(-0.05).buffer(0.05)
    taken = pool.submit(shapely.union_all, [walk, curbed, built])
    soft = [piece for piece in islands if share(green, piece, grid) > GROWS]
    hard = [piece for piece in islands if share(green, piece, grid) <= GROWS]
    drawn = {
        "walks": lambda: walk,
        "corners": lambda: curbed.difference(asphalt).difference(built),
        "paths": lambda: trails(town, PAVED, taken.result()),
        "trails": lambda: trails(town, DIRT, taken.result()),
        "crossings": lambda: crossings(town, streets, main, bright),
        "medians": lambda: shapely.union_all(hard),
        "lawns": lambda: shapely.union_all(soft),
    }
    found = pool.map(lambda name: drawn[name]() if name == "crossings" else triangles(drawn[name]()), drawn)
    return dict(zip(drawn, found)) | {"shrubs": [spot for piece in soft for spot in planted(piece, PLANTS)]}, curbed, walk


def trails(town, kinds, solid):
    found = lines(town["roads"], lambda r: r["kind"] in kinds and not r.get("use"))
    return shapely.union_all([line.buffer(r["width"] / 2, cap_style="flat") for line, r in found]).difference(solid)


def painted(part, bright):
    (ax, ay), (bx, by) = part.coords[0], part.coords[-1]
    dx, dy = (bx - ax) / part.length, (by - ay) / part.length
    along = np.arange(0.5, part.length - 0.5, CELL)
    offsets = np.arange(-7, 7.1, CELL)
    x = ax + dx * along[:, None] - dy * offsets
    y = ay + dy * along[:, None] + dx * offsets
    half = bright.shape[0] * CELL / 2
    rows = np.clip(((half - y) / CELL).astype(int), 0, bright.shape[0] - 1)
    columns = np.clip(((x + half) / CELL).astype(int), 0, bright.shape[1] - 1)
    across = ndimage.uniform_filter1d(np.median(bright[rows, columns], axis=0), 5)
    beside = np.median(across[np.abs(offsets) >= 4])
    return across[np.abs(offsets) <= 2].max() > beside * (1 + BRIGHTER)


def crossings(town, streets, main, bright):
    result = []
    for line, _ in lines(town["roads"], lambda r: r.get("use") == "crosswalk"):
        for part in shapely.get_parts(line.intersection(streets)):
            if part.geom_type != "LineString" or part.length < SHORTEST:
                continue
            (ax, ay), (bx, by) = part.coords[0], part.coords[-1]
            straight = shapely.LineString([(ax, ay), (bx, by)])
            if straight.length < SHORTEST:
                continue
            marked = straight.distance(main) < PAINTED or painted(straight, bright)
            result.append([*(round(v, 1) for v in (ax, -ay, bx, -by)), int(marked)])
    return result


def curbside(road, x, z):
    spot = shapely.Point(x, -z)
    if not road.contains(spot):
        return x, z
    edge = shapely.ops.nearest_points(road.boundary, spot)[0]
    gap = edge.distance(spot)
    if not 0 < gap < SHOVE:
        return x, z
    far = 1 + ASIDE / gap
    return round(x + (edge.x - x) * far, 1), round(z + (-edge.y - z) * far, 1)


def roofed(feet, side, grid):
    return rasterize(
        [foot.buffer(0.75) for foot in feet],
        (side, side),
        transform=grid,
        all_touched=True,
    )


def trees(height, green, built):
    side = height.shape[0]
    tall = np.nan_to_num(height.astype("f4"), nan=0)
    leafy = (tall > TALL) & (tall < 60) & green & (built == 0)
    leafy = ndimage.binary_opening(leafy, iterations=1)
    soft = ndimage.gaussian_filter(np.where(leafy, tall, 0), 1.2)
    tops = (soft == ndimage.maximum_filter(soft, WINDOW)) & leafy
    rows, columns = np.nonzero(tops)
    marks = np.zeros(tall.shape, "i4")
    marks[rows, columns] = np.arange(1, len(rows) + 1)
    _, (near_row, near_column) = ndimage.distance_transform_edt(marks == 0, return_indices=True)
    owner = marks[near_row, near_column]
    peak = soft[rows, columns]
    crown = leafy & (soft > 0.45 * peak[owner - 1])
    cells = np.bincount(owner[crown], minlength=len(rows) + 1)[1:]
    reach = np.sqrt(cells * CELL * CELL / np.pi)
    high = ndimage.maximum_filter(tall, 3)[rows, columns]
    result = []
    for row, column, top, wide in zip(rows, columns, high, reach):
        wide = float(np.clip(wide, 1, min(WIDEST, top * 0.6)))
        x = (column + 0.5) * CELL - side * CELL / 2
        z = (row + 0.5) * CELL - side * CELL / 2
        result.append([round(x, 1), round(z, 1), round(float(top), 1), round(wide, 1), int(wide < SLIM * top)])
    return result


def lights(target, height, built):
    file = target / "objects.json"
    if not file.exists():
        return []
    side = height.shape[0]
    tall = np.where(built == 0, np.nan_to_num(height.astype("f4"), nan=0), 0)
    result = []
    for kind, x, z in json.loads(file.read_text()):
        if kind != "light":
            continue
        row, column = int((z + side * CELL / 2) / CELL), int((x + side * CELL / 2) / CELL)
        patch = tall[max(0, row - REACH) : row + REACH + 1, max(0, column - REACH) : column + REACH + 1]
        top = float(patch.max()) if patch.size else 0
        result.append([x, z, round(top, 1) if LOWEST < top < HIGHEST else 0])
    return result


def shore(town, curbed, walk, grid, side, each=map):
    asphalt = [curbed]
    concrete = [walk]
    for line, r in lines(town["roads"], lambda r: r["kind"] not in DIRT and not r.get("use")):
        (concrete if r["kind"] in PAVED else asphalt).append(line.buffer(r["width"] / 2, cap_style="flat"))

    def drawn(shapes):
        return rasterize([s for s in shapes if not s.is_empty] or [shapely.Point(0, 0)], (side, side), transform=grid) == 1

    road = drawn(asphalt)
    solid = road | drawn(concrete)
    inward, outward = (away - 0.5 for away in each(ndimage.distance_transform_edt, (solid, ~road)))
    far = np.where(solid, -inward, outward) * CELL
    half = side // COARSE
    blocks = far[: half * COARSE, : half * COARSE].reshape(half, COARSE, half, COARSE).mean(axis=(1, 3))
    return (ROADSIDE + np.clip(blocks, -SHORE, SHORE) * 127 / SHORE).round().astype("uint8")


def pavable(terrain, grid, edge):
    side = len(edge)
    soft = ndimage.gaussian_filter(terrain, SLOPES / grid)
    grade = np.hypot(*np.gradient(soft, grid))
    places = (np.arange(side) + 0.5) * (len(terrain) - 1) / side
    share = np.clip((STEEP - grade) / (STEEP - PAVABLE), 0, 1)
    share = ndimage.map_coordinates(share, np.meshgrid(places, places, indexing="ij"), order=1)
    away = ndimage.distance_transform_edt(edge > ROADSIDE) * CELL * COARSE
    return np.maximum(share, away < CURBSIDE)


def cover(colors, green, height, edge, terrain, grid):
    top, low = colors.max(axis=0), colors.min(axis=0)
    gray = (top - low) / np.maximum(top, 1) < GRAY
    grass, paved = green.copy(), ~green & gray
    if height is not None:
        tall = np.nan_to_num(height.astype("f4"), nan=0) >= LOW
        rows, columns = ndimage.distance_transform_edt(tall, return_distances=False, return_indices=True)
        grass, paved = grass[rows, columns], paved[rows, columns]

    def coarse(mask):
        side = mask.shape[0] // COARSE
        blocks = mask[: side * COARSE, : side * COARSE].reshape(side, COARSE, side, COARSE).mean(axis=(1, 3))
        return (ndimage.gaussian_filter(blocks, SOFT) * 255).round().astype("uint8")

    flat = coarse(paved)
    flat = (flat * pavable(terrain, grid, edge)).round().astype("uint8")
    return Image.fromarray(np.dstack([coarse(grass), flat, edge]))


def tint(colors, height):
    side = colors.shape[1] // TINT
    small = colors[:, : side * TINT, : side * TINT].reshape(3, side, TINT, side, TINT).mean(axis=(2, 4))
    bright = small.mean(axis=0)
    clear = bright > SHADED * np.median(bright)
    if height is not None:
        tall = np.nan_to_num(height.astype("f4"), nan=0)[: side * TINT, : side * TINT]
        clear &= tall.reshape(side, TINT, side, TINT).max(axis=(1, 3)) < LOW
    result = np.broadcast_to(small[:, clear].mean(axis=1)[:, None, None], small.shape).copy()
    for blur in reversed(BLURS):
        weight = ndimage.gaussian_filter(clear.astype("f4"), blur)
        known = weight > 0.05
        for band in range(3):
            spread = ndimage.gaussian_filter(small[band] * clear, blur)
            result[band][known] = spread[known] / weight[known]
    return Image.fromarray(np.moveaxis(result, 0, 2).clip(0, 255).astype("uint8"))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    args = parser.parse_args()
    start = time.time()
    target = ROOT / "towns" / args.name
    town = json.loads((target / "town.json").read_text())
    shapes = target / "shapes.json"
    if shapes.exists():
        settle(town, json.loads(shapes.read_text()))
    with rasterio.open(ROOT / "raw" / args.name / "aerial.tif") as source:
        red, middle, blue, infrared = source.read().astype("f4")
    green = (infrared - red) / np.maximum(infrared + red, 1) > GREEN
    grid = local_grid(town["size"])
    scan = ROOT / "raw" / args.name / "height.npy"
    height = np.load(scan) if scan.exists() else None
    lawn = green & (np.nan_to_num(height.astype("f4"), nan=0) < LOW) if scan.exists() else green
    colors = np.stack([red, middle, blue])
    feet = [footprint(building) for building in town["buildings"]]
    terrain = np.fromfile(target / "terrain.bin", "<f4").reshape(town["side"], town["side"])
    with ThreadPoolExecutor(TEAM) as pool:
        shaded = pool.submit(lambda: tint(colors, height).save(target / "tint.jpg", quality=90))
        found, lit = None, None
        if height is not None:
            built = pool.submit(roofed, feet, height.shape[0], grid)
            found = pool.submit(lambda: trees(height, green, built.result()))
            lit = pool.submit(lambda: lights(target, height, built.result()))
        paved, road, walk = walks(town, lawn, grid, colors.mean(axis=0), feet, pool)
        edge = shore(town, road, walk, grid, colors.shape[1], pool.map)
        cover(colors, green, height, edge, terrain, town["grid"]).save(target / "cover.png")
        shaded.result()
        found, lit = (part and part.result() for part in (found, lit))
    shapely.prepare(road)
    for things in (found or [], lit or []):
        for thing in things:
            thing[:2] = curbside(road, *thing[:2])
    listed = target / "objects.json"
    things = json.loads(listed.read_text()) if listed.exists() else []
    objects = [[kind, *((x, z) if kind == "pole" else curbside(road, x, z))] for kind, x, z in things]
    (target / "street.json").write_text(
        json.dumps({**paved, "trees": found, "lights": lit, "objects": objects}, separators=(",", ":"))
    )
    print(
        f"{len(paved['walks']['corners']) // 3} walk triangles, {len(paved['crossings'])} crosswalks, "
        f"{len(found) if found is not None else 'no'} measured trees in {time.time() - start:.0f}s"
    )


if __name__ == "__main__":
    main()
