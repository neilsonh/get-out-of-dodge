from collections import defaultdict

import numpy as np
import shapely

SPACING = 10
END = 8
FAR = 18
HALF_WALK = 1.5
CLEAR = 2.5
ENOUGH = 3
NARROWEST = 5
WIDEST = 30
FINE = 0.5


def reach(line, along, side, walks, others, lawn):
    before, after = line.interpolate(along - 1), line.interpolate(along + 1)
    length = np.hypot(after.x - before.x, after.y - before.y)
    if not length:
        return None
    middle = line.interpolate(along)
    out = -(after.y - before.y) / length * side, (after.x - before.x) / length * side
    ray = shapely.LineString([(middle.x, middle.y), (middle.x + out[0] * FAR, middle.y + out[1] * FAR)])
    hit = ray.intersection(walks)
    if hit.is_empty:
        return None
    walk = hit.distance(middle)
    beyond = shapely.LineString([ray.interpolate(1), ray.interpolate(max(walk, 1.1))])
    if beyond.intersects(others):
        return None
    edge = walk - HALF_WALK
    for step in np.arange(CLEAR, edge, FINE):
        if lawn(middle.x + out[0] * step, middle.y + out[1] * step):
            return step
    return edge


def measure(roads, walks, lawn):
    if not walks:
        return [None] * len(roads)
    lines = [line for line, _ in roads]
    tree = shapely.STRtree(lines)
    near = shapely.STRtree(walks)
    own, shared = [], defaultdict(list)
    for spot, (line, street) in enumerate(roads):
        area = line.buffer(FAR)
        beside = shapely.union_all([walks[i] for i in near.query(area)])
        others = shapely.union_all([lines[i] for i in tree.query(area) if i != spot])
        found = []
        for along in np.arange(END, line.length - END, SPACING):
            sides = [reach(line, along, side, beside, others, lawn) for side in (1, -1)]
            if None not in sides:
                found.append(sum(sides))
        own.append(found)
        if street[0]:
            shared[street] += found
    result = []
    for found, (_, street) in zip(own, roads):
        used = found if len(found) >= ENOUGH else shared[street] if street[0] else []
        result.append(
            round(float(np.clip(np.median(used), NARROWEST, WIDEST)), 1) if len(used) >= ENOUGH else None
        )
    return result
