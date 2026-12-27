import heapq

import numpy as np
import shapely
from scipy.spatial import cKDTree

from seen import camera_of
from walls import FARTHEST, NEAREST, SAMPLES, STEEPEST

LIKELY = 60
TRIED = 24
AHEAD = 0.5
FRAMED = 0.55
SPREAD = (9, 5)
PER_TRIP = 2
MIDDLES = [min(range(len(SAMPLES)), key=lambda at: abs(SAMPLES[at] - along)) for along in (0.15, 0.5, 0.85)]


def detail(wall, photo):
    toward = np.subtract((photo["east"], photo["north"]), np.add(wall["start"], wall["end"]) / 2)
    away = float(np.hypot(*toward))
    facing = float(toward @ np.asarray(wall["out"])) / away
    widest = max(photo["size"])
    return (widest / (2 * np.pi) if photo["around"] else photo["lens"][0] * widest) * facing / away, facing


def framed(wall, photo):
    across, up = ((np.arange(count) + 0.5) / count for count in SPREAD)
    across, up = (axis.ravel() for axis in np.meshgrid(across, up))
    ground = np.asarray(wall["start"], float) + across[:, None] * np.subtract(wall["end"], wall["start"])
    points = np.column_stack([ground, wall["bottom"] + up * (wall["top"] - wall["bottom"])])
    width, height = photo["size"]
    x, y = camera_of(photo).pixels(points, width, height)
    inside = np.isfinite(x) & np.isfinite(y) & (y >= 0) & (y < height)
    return float((inside if photo["around"] else inside & (x >= 0) & (x < width)).mean())


class Album:
    def __init__(self, photos, index):
        self.photos = [photo for photo in photos if photo["url"]]
        self.index = index
        self.spots = np.array([(photo["east"], photo["north"]) for photo in self.photos], float).reshape(-1, 2)
        self.tree = cKDTree(self.spots)
        compass = np.radians([photo["compass"] for photo in self.photos])
        self.heading = np.column_stack([np.sin(compass), np.cos(compass)])
        self.around = np.array([photo["around"] for photo in self.photos], bool)
        age = np.maximum(0, [photo["age"] for photo in self.photos])
        self.worth = (0.5 + 0.5 * 0.5 ** (age / 6)) * (0.5 + np.array([photo["quality"] for photo in self.photos]) / 2)

    def scores(self, wall):
        middle = np.add(wall["start"], wall["end"]) / 2
        near = np.array(self.tree.query_ball_point(middle, FARTHEST), int)
        toward = self.spots[near] - middle
        away = np.maximum(np.hypot(*toward.T), 1e-6)
        facing = toward @ np.asarray(wall["out"]) / away
        ahead = -(toward * self.heading[near]).sum(axis=1) / away
        fits = (away >= NEAREST) & (facing >= STEEPEST) & (self.around[near] | (ahead >= AHEAD))
        near, away, facing = near[fits], away[fits], facing[fits]
        closeness = np.exp(-(np.log(away / max(7, wall["length"] * 0.7)) ** 2))
        return near, facing**2 * closeness * self.worth[near]

    def openings(self, wall, near):
        start, end = np.asarray(wall["start"], float), np.asarray(wall["end"], float)
        spots = start + np.array(SAMPLES)[:, None] * (end - start) + np.asarray(wall["out"]) * 0.4
        lines = np.empty((len(near), len(SAMPLES), 2, 2))
        lines[:, :, 0] = spots
        lines[:, :, 1] = self.spots[near][:, None]
        sights = shapely.linestrings(lines.reshape(-1, 2, 2))
        blocked = np.zeros(len(sights), bool)
        blocked[self.index.query(sights, predicate="intersects")[0]] = True
        return ~blocked.reshape(len(near), len(SAMPLES))

    def seeing(self, walls, keys):
        chosen = np.array([photo["id"] in keys for photo in self.photos], bool)
        found = {}
        for wall in walls:
            near, _ = self.scores(wall)
            near = near[chosen[near]]
            if len(near):
                for at in near[self.openings(wall, near)[:, MIDDLES].all(axis=1)]:
                    found.setdefault(self.photos[at]["id"], []).append(wall)
        return found

    def ranked(self, wall):
        near, scores = self.scores(wall)
        order = np.argsort(-scores, kind="stable")[:LIKELY]
        near, scores = near[order], scores[order]
        if not len(near):
            return []
        sight = self.openings(wall, near)
        clear = sight[:, MIDDLES].all(axis=1)
        near, scores, sight = near[clear], scores[clear], sight[clear].mean(axis=1)
        order = np.argsort(-scores * sight**2, kind="stable")[:TRIED]
        found = []
        for at in order:
            photo = self.photos[near[at]]
            share = framed(wall, photo)
            if share >= FRAMED:
                found.append((float(scores[at] * share**3 * sight[at] ** 2), float(sight[at]), photo))
        return sorted(found, key=lambda one: -one[0])


def best(ranked, most):
    picked, trips = [], {}
    for _, sight, photo in ranked:
        if len(picked) == most:
            break
        if trips.get(photo["trip"], 0) < PER_TRIP:
            picked.append((sight, photo))
            trips[photo["trip"]] = trips.get(photo["trip"], 0) + 1
    return picked


def companions(ranked, trip, most):
    return [photo for _, _, photo in ranked if photo["trip"] == trip][:most]


def shared(lists, most, near_enough=0.6):
    wants, seeing = [], {}
    for wall, ranked in enumerate(lists):
        top = ranked[0][0] if ranked else 0
        wants.append({photo["id"]: value / top for value, _, photo in ranked if value >= near_enough * top})
        for key in wants[-1]:
            seeing.setdefault(key, []).append(wall)
    trip = {photo["id"]: photo["trip"] for ranked in lists for _, _, photo in ranked}
    picked = [[] for _ in lists]

    def use(key):
        return sum(wants[wall][key] for wall in seeing[key] if open_to(wall, key))

    def open_to(wall, key):
        return len(picked[wall]) < most[wall] and key not in picked[wall] and sum(trip[one] == trip[key] for one in picked[wall]) < PER_TRIP

    queue = [(-use(key), key) for key in seeing]
    heapq.heapify(queue)
    while queue:
        value, key = heapq.heappop(queue)
        now = use(key)
        if now <= 0:
            continue
        if queue and -queue[0][0] > now + 1e-9:
            heapq.heappush(queue, (-now, key))
            continue
        for wall in seeing[key]:
            if open_to(wall, key):
                picked[wall].append(key)
    return [[one for one in ranked if one[2]["id"] in chosen] for ranked, chosen in zip(lists, map(set, picked))]
