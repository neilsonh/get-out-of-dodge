import json
import math

import numpy as np
import shapely

from sections import roofline

SHORTEST = 2.5
NEAREST = 4
FARTHEST = 60
MOST_FAR, GRAND, ACROSS = 150, 25, 3
STEEPEST = 0.34
SAMPLES = [(step + 0.5) / 16 for step in range(16)]
FLUSH = 0.25
LEVEL = 0.5


def reach_of(points):
    wide = float(np.ptp(np.asarray(points, float), axis=0).min())
    return FARTHEST if wide < GRAND else min(MOST_FAR, max(FARTHEST, wide * ACROSS))


def flipped(points):
    return np.array([(x, -z) for x, z in points], float)


def gable_crown(building, a, b):
    corners, eave = flipped(building["gable"]), building["floor"] + building["height"]
    if math.dist(corners[0], corners[1]) < math.dist(corners[1], corners[2]):
        corners = np.roll(corners, -1, axis=0)
    first, last = (corners[0] + corners[3]) / 2, (corners[1] + corners[2]) / 2
    along = (last - first) / (np.hypot(*(last - first)) or 1)
    half = math.dist(corners[1], corners[2]) / 2 or 1
    ends = [(np.array(point) - middle) @ along for middle in (first, last) for point in (a, b)]
    if min(max(map(abs, ends[:2])), max(map(abs, ends[2:]))) > FLUSH:
        return [[0, eave], [math.dist(a, b), eave]]
    away = [float((np.array(point) - first) @ (-along[1], along[0])) for point in (a, b)]
    spots = [0, 1] if away[0] * away[1] >= 0 else [0, away[0] / (away[0] - away[1]), 1]
    rise = building["ridge"] - building["height"]
    return [[round(share * math.dist(a, b), 2), round(eave + rise * max(0, 1 - abs(away[0] + share * (away[1] - away[0])) / half), 2)] for share in spots]


def shell_crown(building, a, b):
    shell, length = building["shell"], math.dist(a, b)
    rim = flipped(shell["points"][: len(shell["rim"])]) - a
    along = np.subtract(b, a) / length
    spots, away = rim @ along, np.abs(rim @ (-along[1], along[0]))
    on = np.flatnonzero((away < 0.05) & (spots > -0.05) & (spots < length + 0.05))
    line = sorted([round(float(min(max(spots[at], 0), length)), 2), round(building["floor"] + shell["rim"][at], 2)] for at in on)
    return line if len(line) > 1 else None


def level_front(line, outline):
    heights = [up for _, up in outline]
    return max(heights) - min(heights) < LEVEL and min(heights) > float(np.median([up for _, up in line])) - LEVEL


def crown(building, a, b):
    if building["gable"]:
        return gable_crown(building, a, b)
    if building["shell"]:
        return shell_crown(building, a, b)
    return roofline(building, *flipped([a, b])) if building.get("tops") else None


class Walls:
    def __init__(self, folder, shapes=()):
        self.town = json.loads((folder / "town.json").read_text())
        self.shapes_by_wall = {(shape["id"], shape["edge"]): shape for shape in shapes}
        self.settle()
        side = self.town["side"]
        measured = folder.parent.parent / "raw" / folder.name / "ground.bin"
        terrain = measured if measured.exists() else folder / "terrain.bin"
        self.ground = np.fromfile(terrain, "<f4").reshape(side, side)
        self.shapes = [
            shapely.Polygon([(x, -z) for x, z in b["points"]])
            for b in self.town["buildings"]
        ]
        self.index = shapely.STRtree(self.shapes)

    def settle(self):
        buildings = {building["id"]: building for building in self.town["buildings"]}
        for (key, edge), shape in self.shapes_by_wall.items():
            building = buildings.get(key)
            if not building or building["gable"] or building["shell"] or building.get("eave"):
                continue
            points = building["points"]
            after = (edge + 1) % len(points)
            a, b = points[edge], points[after]
            scale = shape["offset"] / (math.dist(a, b) or 1)
            x, z = -(b[1] - a[1]) * scale, (b[0] - a[0]) * scale
            points[edge] = [a[0] + x, a[1] + z]
            points[after] = [b[0] + x, b[1] + z]

    def height_at(self, east, north):
        half, grid = self.town["size"] / 2, self.town["grid"]
        last = self.town["side"] - 1
        row = min(last, max(0, round((half - north) / grid)))
        column = min(last, max(0, round((east + half) / grid)))
        return float(self.ground[row, column])

    def near(self, east, north, radius):
        area = shapely.Point(east, north).buffer(radius)
        result = []
        for number in self.index.query(area, predicate="intersects"):
            building = self.town["buildings"][number]
            corners = [(x, -z) for x, z in building["points"]]
            reach = reach_of(corners)
            for edge, a in enumerate(corners):
                b = corners[(edge + 1) % len(corners)]
                length = math.dist(a, b)
                if length < SHORTEST:
                    continue
                shape = self.shapes_by_wall.get((building["id"], edge))
                top = building["floor"] + building["height"]
                line = crown(building, a, b)
                if line and shape and building["shell"] and level_front(line, shape["outline"]):
                    line = None
                if line or shape:
                    top = max(up for _, up in line or shape["outline"])
                result.append(
                    {
                        "building": int(number),
                        "edge": edge,
                        "start": a,
                        "end": b,
                        "length": length,
                        "reach": reach,
                        "out": ((b[1] - a[1]) / length, -(b[0] - a[0]) / length),
                        "bottom": building["floor"],
                        "eave": building.get("eave") and building["floor"] + building["eave"],
                        "top": top,
                        "crown": line,
                        "line": shape["outline"] if shape else None,
                        "covers": shape["covers"] if shape else [],
                    }
                )
        return result
