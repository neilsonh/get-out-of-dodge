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
ACROSS = 36
NEAREST = 5
ALONGSIDE = 0.9
CURBS = 1.4
PLAIN = 13
VERGE = 14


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


def beside(line, along, side, others):
    before, after = line.interpolate(max(0, along - 1)), line.interpolate(along + 1)
    length = np.hypot(after.x - before.x, after.y - before.y)
    if not length:
        return None
    ahead = np.array([after.x - before.x, after.y - before.y]) / length
    middle = line.interpolate(along)
    end = middle.x - ahead[1] * side * ACROSS, middle.y + ahead[0] * side * ACROSS
    ray = shapely.LineString([(middle.x, middle.y), end])
    found = []
    for other in others:
        spot = ray.intersection(other)
        if spot.is_empty:
            continue
        spot = spot if spot.geom_type == "Point" else spot.representative_point()
        at = other.project(spot)
        a, b = other.interpolate(max(0, at - 1)), other.interpolate(at + 1)
        way = np.array([b.x - a.x, b.y - a.y])
        gap = middle.distance(spot)
        if gap > NEAREST and way @ ahead < -ALONGSIDE * np.hypot(*way):
            found.append(gap)
    return min(found, default=None)


def twins(roads):
    lines = [line for line, _ in roads]
    tree = shapely.STRtree(lines)
    result = []
    for spot, (line, (name, kind, oneway)) in enumerate(roads):
        others = [
            lines[i]
            for i in tree.query(line.buffer(ACROSS))
            if i != spot and oneway and roads[i][1] == (name, kind, True)
        ]
        found = []
        for along in np.arange(min(END, line.length / 2), line.length, SPACING) if others else ():
            for side in (1, -1):
                gap = beside(line, along, side, others)
                if gap:
                    found.append((along, side, gap))
        result.append(found)
    return result


def grass_edge(line, along, side, lawn):
    before, after = line.interpolate(max(0, along - 1)), line.interpolate(along + 1)
    length = np.hypot(after.x - before.x, after.y - before.y)
    middle = line.interpolate(along)
    out = -(after.y - before.y) / max(length, 1e-6) * side, (after.x - before.x) / max(length, 1e-6) * side
    return next((step for step in np.arange(CLEAR, VERGE, FINE) if lawn(middle.x + out[0] * step, middle.y + out[1] * step)), None)


def half_width(line, found, walks, lawn):
    gap = float(np.median([gap for *_, gap in found]))
    outer = [reach(line, along, -side, walks, shapely.Point(), lawn) for along, side, _ in found]
    outer = [value or grass_edge(line, along, -side, lawn) for value, (along, side, _) in zip(outer, found)]
    outer = [value for value in outer if value]
    inner = (gap - CURBS) / 2
    width = 2 * min(inner, float(np.median(outer))) if len(outer) >= ENOUGH else min(PLAIN, 2 * inner)
    return round(float(np.clip(width, NARROWEST, WIDEST)), 1)


def measure(roads, walks, lawn):
    pairs = twins(roads)
    if not walks:
        return [half_width(line, pair, shapely.Point(), lawn) if pair else None for (line, _), pair in zip(roads, pairs)]
    lines = [line for line, _ in roads]
    tree = shapely.STRtree(lines)
    near = shapely.STRtree(walks)
    own, shared, halves = [], defaultdict(list), []
    for spot, (line, street) in enumerate(roads):
        area = line.buffer(FAR)
        footways = shapely.union_all([walks[i] for i in near.query(area)])
        halves.append(half_width(line, pairs[spot], footways, lawn) if pairs[spot] else None)
        if pairs[spot]:
            own.append([])
            continue
        others = shapely.union_all([lines[i] for i in tree.query(area) if i != spot])
        found = []
        for along in np.arange(END, line.length - END, SPACING):
            sides = [reach(line, along, side, footways, others, lawn) for side in (1, -1)]
            if None not in sides:
                found.append(sum(sides))
        own.append(found)
        if street[0]:
            shared[street] += found
    result = []
    for found, half, (_, street) in zip(own, halves, roads):
        if half:
            result.append(half)
            continue
        used = found if len(found) >= ENOUGH else shared[street] if street[0] else []
        result.append(
            round(float(np.clip(np.median(used), NARROWEST, WIDEST)), 1) if len(used) >= ENOUGH else None
        )
    return result
