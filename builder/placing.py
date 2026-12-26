import itertools

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d, maximum_filter1d

from camera import flatten
from finder import BUILDING, GREEN, SKY

DENSITY = 12
PAD = 6
ABOVE = 9
LOWEST_TOP = 6
SIDE = 0.8
RISE = 1.2
TINT = 45
SOLID = 0.6
TINTED = 0.6
BUILT = 0.8
UNEVEN = 0.8
ROUGH = 1.5
NEAREST = 2
STAY = 0.02
FEWEST = 4
ALIKE = 1.5
WORTH = 0.05
MOVES = np.array(list(itertools.product(np.arange(-3, 5.1, 0.5), np.arange(-4, 4.1, 0.5))))
STILL = int(np.flatnonzero(~MOVES.any(axis=1))[0])


def around(pixels, camera, wall):
    start, end = np.asarray(wall["start"], float), np.asarray(wall["end"], float)
    along = (end - start) / wall["length"]
    top = wall["bottom"] + max(wall["top"] - wall["bottom"], LOWEST_TOP) + ABOVE
    flat = flatten(pixels, camera, start - along * PAD, end + along * PAD, wall["bottom"], top, DENSITY)
    empty = ~np.isfinite(flat).all(axis=2)
    return np.nan_to_num(flat).astype("uint8"), empty, top


def sides(values, reach):
    padded = np.concatenate([np.full((reach, *values.shape[1:]), np.nan), values, np.full((reach, *values.shape[1:]), np.nan)])
    windows = np.lib.stride_tricks.sliding_window_view(padded, reach, axis=0)
    left, right = windows[: len(values)], windows[reach : reach + len(values)]
    known = [np.isfinite(side).mean(axis=-1) > 0.5 for side in (left, right)]
    middle = [np.where(good, np.nanmedian(np.where(good[..., None], side, 0), axis=-1), np.nan) for side, good in zip((left, right), known)]
    return np.nan_to_num(np.abs(middle[0] - middle[1]))


def read(picture, empty, kinds, top):
    rows, columns = kinds.shape
    known = ~empty
    solid = known & (kinds != SKY)
    first = np.where(solid.any(axis=0), solid.argmax(axis=0), rows - 1)
    leafy = np.array([(kinds[first[i] : first[i] + 8, i] == GREEN).mean() > 0.5 for i in range(columns)])
    open_above = first > known.argmax(axis=0)
    usable = known.any(axis=0) & ~leafy
    roof = np.where(usable, top - first / DENSITY, np.nan)
    built = known & (kinds == BUILDING)
    band = slice(max(0, rows - 9 * DENSITY), max(1, rows - 3 * DENSITY))
    low = slice(max(0, rows - 6 * DENSITY), max(1, rows - int(1.5 * DENSITY)))
    amount = built[band].sum(axis=0)
    total = (picture[band].astype("f4") * built[band][..., None]).sum(axis=0)
    tint = np.where(amount[:, None] > 0, total / np.maximum(amount, 1)[:, None], np.nan)
    reach = round(SIDE * DENSITY)
    strength = np.maximum.reduce(
        [
            np.minimum(sides(roof, reach) / RISE, 1),
            TINTED * np.minimum(sides(tint, reach).mean(axis=1) / TINT, 1),
            BUILT * np.minimum(sides(built[low].mean(axis=0), reach) / SOLID, 1),
        ]
    )
    strength[:reach] = strength[-reach:] = 0
    return gaussian_filter1d(maximum_filter1d(strength, 3), 2), np.where(open_above, roof, np.nan)


def ends(foot, away, length, move):
    back = away + move[0]
    if back < NEAREST or away < NEAREST:
        return None
    scale = away / back
    return foot - (foot + move[1]) * scale, foot + (length - foot - move[1]) * scale


def cost(found, foot, away, length, move):
    spots = ends(foot, away, length, move)
    if spots is None:
        return 1.0
    strength, roof = found
    first, last = (int((spot + PAD) * DENSITY) for spot in spots)
    hit = sum(strength[at] for at in (first, last) if 0 <= at < len(strength)) / 2
    inner = roof[max(0, first + 4) : max(0, last - 4)]
    seen = inner[np.isfinite(inner)]
    if len(inner) <= 10 or len(seen) < 0.3 * len(inner):
        return -hit
    uneven = np.minimum(np.abs(seen - np.median(seen)), ROUGH).mean() / ROUGH
    return UNEVEN * uneven - hit


def costs(found, wall, camera):
    start, along = np.asarray(wall["start"], float), np.subtract(wall["end"], wall["start"]) / wall["length"]
    spot = camera.position[:2] - start
    foot, away = float(spot @ along), float(spot @ np.asarray(wall["out"]))
    return np.array([cost(found, foot, away, wall["length"], move) for move in MOVES])


def pick(group):
    total = np.mean(group, axis=0) + STAY * np.hypot(*MOVES.T)
    best = int(total.argmin())
    return MOVES[best], float(total[STILL] - total[best])


def nudge(group):
    if len(group) < FEWEST:
        return None
    halves = [pick(group[side::2])[0] for side in (0, 1)]
    move, worth = pick(group)
    return move if np.abs(halves[0] - halves[1]).max() <= ALIKE and worth >= WORTH else None


def look(finder, pixels, camera, wall):
    picture, empty, top = around(pixels, camera, wall)
    return costs(read(picture, empty, finder.kinds(Image.fromarray(picture)), top), wall, camera)
