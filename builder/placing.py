import itertools

import numpy as np
from scipy.ndimage import gaussian_filter1d, maximum_filter1d

from finder import BUILDING, GREEN, SKY
from seen import camera_of, grid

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
FINE = 0.1
MOVES = np.array(list(itertools.product(np.arange(-3, 5.1, 0.5), np.arange(-4, 4.1, 0.5))))
STILL = int(np.flatnonzero(~MOVES.any(axis=1))[0])


def around(seen, wall):
    along = np.subtract(wall["end"], wall["start"]) / wall["length"]
    top = wall["bottom"] + max(wall["top"] - wall["bottom"], LOWEST_TOP) + ABOVE
    points, size = grid(wall["start"] - along * PAD, wall["end"] + along * PAD, wall["bottom"], top, DENSITY)
    x, y = seen.project(points)
    empty = np.isnan(x)
    picture = seen.pixels[np.nan_to_num(y).astype(int), np.nan_to_num(x).astype(int)]
    picture[empty] = 0
    return picture.reshape(*size, 3), empty.reshape(size), seen.at(x, y).reshape(size), top


def sides(values, reach):
    edge = np.full((reach, *values.shape[1:]), np.nan)
    windows = np.lib.stride_tricks.sliding_window_view(np.concatenate([edge, values, edge]), reach, axis=0)
    known = np.isfinite(windows).mean(axis=-1) > 0.5
    middle = np.where(known, np.nanmedian(np.where(known[..., None], windows, 0), axis=-1), np.nan)
    return np.nan_to_num(np.abs(middle[: len(values)] - middle[reach : reach + len(values)]))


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


def ends(foot, away, length, moves):
    out, along = np.asarray(moves, float).T
    back = away + out
    possible = (back >= NEAREST) & (away >= NEAREST)
    scale = away / np.where(possible, back, 1)
    return foot - (foot + along) * scale, foot + (length - foot - along) * scale, possible


def unevenness(roof, first, last):
    known = np.isfinite(roof)
    level = np.zeros(len(roof), int)
    if known.any():
        level[known] = np.round((roof[known] - roof[known].min()) / FINE).astype(int)
    levels = np.arange(level.max() + 1)
    count = np.zeros((len(roof) + 1, len(levels)))
    count[1:] = np.cumsum((level[:, None] == levels) & known[:, None], axis=0)
    first, last = np.clip(first, 0, len(roof)), np.clip(last, 0, len(roof))
    last = np.maximum(first, last)
    inside = count[last] - count[first]
    seen = inside.sum(axis=1)
    middle = (np.cumsum(inside, axis=1) * 2 >= seen[:, None]).argmax(axis=1)
    apart = np.minimum(np.abs(levels[None] - middle[:, None]) * FINE, ROUGH)
    enough = (last - first > 10) & (seen >= 0.3 * (last - first)) & (seen > 0)
    return np.where(enough, (inside * apart).sum(axis=1) / np.maximum(seen, 1) / ROUGH, 0)


def costs(found, wall, camera):
    strength, roof = found
    start, along = np.asarray(wall["start"], float), np.subtract(wall["end"], wall["start"]) / wall["length"]
    spot = camera.position[:2] - start
    left, right, possible = ends(float(spot @ along), float(spot @ np.asarray(wall["out"])), wall["length"], MOVES)
    left, right = (np.trunc((side + PAD) * DENSITY).astype(int) for side in (left, right))
    hit = sum(np.where((side >= 0) & (side < len(strength)), strength[np.clip(side, 0, len(strength) - 1)], 0) for side in (left, right)) / 2
    return np.where(possible, UNEVEN * unevenness(roof, left + 4, right - 4) - hit, 1.0)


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


def look(seen, wall):
    picture, empty, kinds, top = around(seen, wall)
    return costs(read(picture, empty, kinds, top), wall, camera_of(seen.photo))
