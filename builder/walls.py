import json
import math

import numpy as np
import shapely

SHORTEST = 2.5
NEAREST = 4
FARTHEST = 32
STEEPEST = 0.45
SAMPLES = [(step + 0.5) / 16 for step in range(16)]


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
            if not building or building["gable"] or building["shell"]:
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
            for edge, a in enumerate(corners):
                b = corners[(edge + 1) % len(corners)]
                length = math.dist(a, b)
                if length < SHORTEST:
                    continue
                shape = self.shapes_by_wall.get((building["id"], edge))
                top = building["floor"] + building["height"]
                if shape:
                    top = max(up for _, up in shape["outline"])
                result.append(
                    {
                        "building": int(number),
                        "edge": edge,
                        "start": a,
                        "end": b,
                        "length": length,
                        "out": ((b[1] - a[1]) / length, -(b[0] - a[0]) / length),
                        "bottom": building["floor"],
                        "top": top,
                    }
                )
        return result

    def open_at(self, wall, east, north, along):
        x = wall["start"][0] + along * (wall["end"][0] - wall["start"][0])
        y = wall["start"][1] + along * (wall["end"][1] - wall["start"][1])
        sight = shapely.LineString([(x + wall["out"][0] * 0.4, y + wall["out"][1] * 0.4), (east, north)])
        return not len(self.index.query(sight, predicate="intersects"))

    def clear(self, wall, east, north):
        return all(self.open_at(wall, east, north, along) for along in (0.15, 0.5, 0.85))

    def open_share(self, wall, east, north):
        return float(np.mean([self.open_at(wall, east, north, along) for along in SAMPLES]))


def score(wall, photo):
    middle = np.add(wall["start"], wall["end"]) / 2
    toward = np.subtract((photo["east"], photo["north"]), middle)
    distance = float(np.hypot(*toward))
    if not NEAREST <= distance <= FARTHEST:
        return 0
    facing = float(np.dot(toward, wall["out"])) / distance
    if facing < STEEPEST:
        return 0
    if not photo["around"]:
        angle = math.radians(photo["compass"])
        ahead = -np.dot(toward, (math.sin(angle), math.cos(angle))) / distance
        if ahead < 0.75:
            return 0
    ideal = max(7, wall["length"] * 0.7)
    closeness = math.exp(-((math.log(distance / ideal)) ** 2))
    fresh = 0.5 ** (max(0, photo["age"]) / 6)
    return facing**2 * closeness * (0.5 + 0.5 * fresh) * (0.5 + photo["quality"] / 2)
