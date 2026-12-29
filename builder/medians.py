import numpy as np
import shapely

CLOSE = 13
SIDE = 0.3
OPEN = 3
SMALLEST = 30
THINNEST = 0.35


def medians(roads, crossing):
    halves = {}
    for line, road in roads:
        if road.get("oneway"):
            halves.setdefault((road["name"], road["kind"]), []).append((line, road["width"]))
    found = []
    for lines in halves.values():
        if len(lines) < 2:
            continue
        driven = shapely.union_all([line.buffer(width / 2 + SIDE) for line, width in lines])
        found.append(driven.buffer(CLOSE).buffer(-CLOSE).difference(driven))
    if not found:
        return []
    other = [line.buffer(width / 2 + OPEN) for line, width in crossing]
    space = shapely.union_all(found).difference(shapely.union_all(other))
    space = space.buffer(-THINNEST).buffer(THINNEST)
    return [piece for piece in shapely.get_parts(space) if piece.geom_type == "Polygon" and piece.area > SMALLEST]


def split(roads, each=map):
    kinds = {}
    for line, road in roads:
        if road.get("oneway") and road["name"]:
            kinds.setdefault((road["name"], road["kind"]), []).append((line, road))
    everything = [(line, road["width"], (road["name"], road["kind"]) if road.get("oneway") else None) for line, road in roads]

    def between(key):
        return medians(kinds[key], [(line, width) for line, width, own in everything if own != key])

    return [piece for found in each(between, kinds) for piece in found]


def planted(piece, spacing, inset=0.9):
    inner = piece.buffer(-inset)
    spots = []
    for part in shapely.get_parts(inner):
        if part.is_empty or part.geom_type != "Polygon":
            continue
        ring = part.minimum_rotated_rectangle
        corners = np.array(ring.exterior.coords) if ring.geom_type == "Polygon" else None
        if corners is None:
            continue
        sides = np.hypot(*(corners[1:3] - corners[:2]).T)
        long = int(np.argmax(sides))
        a = (corners[long] + corners[(long + 3) % 4]) / 2
        b = (corners[long + 1] + corners[(long + 2) % 4]) / 2
        for share in (np.arange(max(1, sides[long] // spacing)) + 0.5) / max(1, sides[long] // spacing):
            across = b - a
            normal = np.array([-across[1], across[0]]) / max(np.hypot(*across), 1e-6) * 30
            spot = a + across * share
            cut = shapely.LineString([spot - normal, spot + normal]).intersection(part)
            if not cut.is_empty:
                middle = max(shapely.get_parts(cut), key=lambda piece: piece.length).centroid
                spots.append((round(middle.x, 1), round(-middle.y, 1)))
    return spots
