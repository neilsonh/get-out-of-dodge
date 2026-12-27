import numpy as np
import shapely

MAIN = {"trunk", "primary", "secondary"}
STREETS = MAIN | {"tertiary", "residential", "unclassified", "living_street"}
WIDE, SPACED = 5, 8
LIVELY, ENOUGH = 35, 14
WORTH, FARTHEST = 60, 320


def start(town):
    spots, main = [], []
    for road in town["roads"]:
        if road["kind"] in STREETS and road["width"] >= WIDE:
            line = shapely.LineString(road["points"])
            steps = np.linspace(0, line.length, int(line.length // SPACED) + 2)
            spots.append(shapely.get_coordinates(shapely.line_interpolate_point(line, steps)))
            main.append(np.full(len(steps), road["kind"] in MAIN))
    if not spots:
        return [0, 0]
    spots, main = np.concatenate(spots), np.concatenate(main)
    solid = shapely.union_all([shapely.Polygon(building["points"]).buffer(0) for building in town["buildings"]])
    shapely.prepare(solid)
    clear = ~shapely.contains_xy(solid, *spots.T)
    if clear.any():
        spots, main = spots[clear], main[clear]
    away = np.hypot(*spots.T)
    close = away <= max(FARTHEST, away.min())
    spots, main, away = spots[close], main[close], away[close]
    places = np.array([place["at"] for place in town["places"]]).reshape(-1, 2)
    lively = (np.hypot(*(spots[:, None] - places[None]).transpose(2, 0, 1)) < LIVELY).sum(axis=1)
    best = np.argmax(ENOUGH * (1 - np.exp(-lively / ENOUGH)) + main - away / WORTH)
    return [round(float(side), 2) for side in spots[best]]
