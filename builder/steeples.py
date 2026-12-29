import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from pathlib import Path

import numpy as np
import rasterio
import shapely
from scipy import ndimage

from middles import middles
from sections import guessed, shape, shaped


ROOT = Path(__file__).parent.parent
CELL = 0.5
TEAM = 6
AROUND = 2.5
RISES = 4
STEP = 0.5
EDGE = 0.6
ROW = 2
TOUCHES = 0.6
SIZABLE = 60
COTTAGE = 30
WIDEST = 90
SMALLEST = 3
SWELLS = 1.6
FULL = 0.55
BOXY = 0.7
THIN = 4
SLIVER = 2.5
LEAFY = 0.1
CLEAR = 8
SHAFT = 1.5
NARROWS = 0.8
POINTED = 1.2
STANDS_IN = 0.8
HALFWAY = 0.35
SUNK = 1
NEEDLE = 2.2
TAPERS = 2.8
HOLDS = 3
DRUM, ROUNDS, OVAL, DISK, AHEAD, PAD = 40, 4, 1.25, 0.85, 0.03, 6
SIDES, DRUMMED, TIP = 24, 0.94, 0.8
SHARE = 0.6
BROAD = 12
FINE = 0.9
APART = 1.5
BARE = 0.03
HOLY_RISES = 3
LEAVES = 0.33
CLOSE = 12
WORSHIP = {"temple", "church", "cathedral", "chapel", "religious", "mosque", "synagogue", "monastery", "shrine"}
PLAIN = {"house", "apartments", "residential", "detached", "garage", "roof", "shed", "retail", "commercial", "office", "hotel", "parking"}


def solid(patch):
    known = np.where(np.isfinite(patch) & (patch > 1), patch, np.nan)
    filled = middles(known, 3)
    return np.nan_to_num(np.where(np.isnan(known), filled, known))


def slices(heights, seed, widest, bridged):
    found, runs = [], [0]
    level = heights[seed] - STEP / 2
    while level > 2:
        above = heights >= level
        if bridged:
            above |= ndimage.binary_closing(above, np.ones((3, 3), bool))
        groups, _ = ndimage.label(above)
        here = ndimage.binary_fill_holes(groups == groups[seed])
        size = here.sum() * CELL**2
        if size > widest or (size > WIDEST and compact(here) < BOXY):
            break
        if found and size > SMALLEST * 4 and size > SWELLS * found[-1][1]:
            runs.append(len(found))
        found.append((level, size, here))
        level -= STEP
    while len(runs) > 1 and ((len(found) - runs[-1]) * STEP < HOLDS or compact(found[-1][2]) < FULL):
        found = found[: runs.pop()]
    return found


def compact(here):
    rows, columns = np.nonzero(here)
    spots = np.column_stack([columns, rows]).astype(float)
    box = shapely.MultiPoint(spots).minimum_rotated_rectangle.buffer(0.5, join_style="mitre")
    return len(spots) / max(box.area, 1)


def alike(here, drawn):
    return (here & drawn).sum() / max((here | drawn).sum(), 1)


def rounder(here):
    rows, columns = np.nonzero(here)
    down, over = np.indices((here.shape[0] + 2 * PAD, here.shape[1] + 2 * PAD))
    down, over = down - PAD - rows.mean(), over - PAD - columns.mean()
    here, size = np.pad(here, PAD), here.sum()
    disk = alike(here, down**2 + over**2 <= size / np.pi)
    boxes = []
    for turn in np.radians(np.arange(0, 90, 7.5)):
        one, other = over * np.cos(turn) + down * np.sin(turn), down * np.cos(turn) - over * np.sin(turn)
        boxes.append(alike(here, np.maximum(abs(one), abs(other)) <= size**0.5 / 2))
    return disk, disk - max(boxes)


def domed(found, long):
    slices = [here for _, size, here in found if size >= DRUM]
    if len(slices) < ROUNDS or max(long, 1 / long) > OVAL:
        return False
    disk, ahead = np.median([rounder(here) for here in slices], axis=0)
    return bool(disk >= DISK and ahead >= AHEAD)


def upright(found, peak, rises):
    return bool(found) and found[-1][1] >= THIN and peak - found[-1][0] >= rises * 0.75 and compact(found[-1][2]) >= FULL


def spread(here):
    spots = np.argwhere(here)[:, ::-1].astype(float)
    corners = np.array(shapely.MultiPoint(spots).minimum_rotated_rectangle.buffer(0.5, join_style="mitre").exterior.coords)
    side, across = corners[1] - corners[0], corners[2] - corners[1]
    return side / np.hypot(*side), np.hypot(*side) / np.hypot(*across)


def stages(found):
    widths = [(level, size**0.5) for level, size, _ in reversed(found)]
    result = []
    at = 0
    while at < len(widths):
        base, wide = widths[at]
        end = at
        while end + 1 < len(widths) and widths[end + 1][1] >= (FINE if wide > BROAD else NARROWS) * wide:
            end += 1
        result.append([base, widths[end][0], float(np.median([size for _, size in widths[at : end + 1]]))])
        at = end + 1
    kept = result[:1]
    for low, high, wide in result[1:]:
        if high - low >= SHAFT and wide >= POINTED:
            kept.append([low, high, wide])
    return kept


def needled(levels, peak):
    for spot in range(1, len(levels)):
        if levels[spot][2] < NEEDLE:
            slim = levels[spot - 1][2] <= TAPERS * levels[spot][2]
            return levels[:spot], peak if slim else levels[spot - 1][1]
    return levels, peak


def square(center, along, wide, long=1):
    x, z = center
    across = np.array([-along[1], along[0]])
    half, deep = wide / 2 * long**0.5, wide / 2 / long**0.5
    return np.array([(x, z) + along * a * half + across * b * deep for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])


def capped(low, high, wall, peak):
    count = len(low)
    pairs = [(one, (one + 1) % count) for one in range(count)]
    if high is None:
        points = np.vstack([low, low.mean(0)])
        faces = [(a, b, count) for a, b in pairs]
        heights = [wall] * count + [peak]
    else:
        points = np.vstack([low, high])
        faces = [face for a, b in pairs for face in ((a, b, count + b), (a, count + b, count + a))]
        faces += [(count, count + 1, count + 2), (count, count + 2, count + 3)]
        heights = [wall] * count + [peak] * count
    return {
        "points": points.round(2).tolist(),
        "heights": [round(float(height), 2) for height in heights],
        "faces": [int(corner) for face in faces for corner in face],
        "rim": [round(float(wall), 2)] * count,
    }


def stacked(found, center, along, long, foot):
    levels = stages(found)
    while len(levels) > 1 and levels[0][1] < foot + SHAFT:
        levels.pop(0)
    levels[0][1] = max(levels[0][1], foot + SHAFT)
    levels, peak = needled(levels, max(found[0][0] + STEP / 2, levels[-1][1]))
    tops = []
    for spot, (low, high, wide) in enumerate(levels):
        ring = square(center, along, wide, long)
        after = levels[spot + 1] if spot + 1 < len(levels) else None
        base = foot if not spot else levels[spot - 1][1]
        if after:
            shell = capped(ring, square(center, along, after[2], long), high, max(after[0], high + 0.2))
            after[0] = max(after[0], high + 0.2)
        else:
            shell = capped(ring, None, high, peak) if peak - high > POINTED else None
        if spot:
            base = low
        tops.append(
            {
                "points": ring.round(2).tolist(),
                "base": round(float(base), 2),
                "height": round(float(high if shell else peak), 2),
                "shell": shell,
                "wall": None,
                "material": None,
                "scanned": True,
            }
        )
    return tops


def circle(center, radius):
    turn = np.arange(SIDES) * 2 * np.pi / SIDES
    return np.asarray(center) + radius * np.column_stack([np.cos(turn), np.sin(turn)])


def outward(found):
    radius, result = np.inf, []
    for level, size, _ in reversed(found):
        radius = min(radius, (size / np.pi) ** 0.5)
        result.append((level, radius))
    return result


def dome(found, center, foot):
    profile = outward(found)
    widest = profile[0][1]
    top = found[0][0] + STEP / 2
    drum = max([level for level, radius in profile if radius >= DRUMMED * widest] + [foot + SHAFT])
    rings = [(level, radius) for level, radius in profile if level > drum and radius >= TIP]
    points = [circle(center, widest), *(circle(center, radius) for _, radius in rings), np.array([center])]
    heights = [drum] * SIDES + [level for level, _ in rings for _ in range(SIDES)] + [max(top, drum + 0.2)]
    faces = []
    for ring in range(len(rings)):
        for one in range(SIDES):
            low, after = ring * SIDES + one, ring * SIDES + (one + 1) % SIDES
            faces += [low, after, after + SIDES, low, after + SIDES, low + SIDES]
    last = len(rings) * SIDES
    for one in range(SIDES):
        faces += [last + one, last + (one + 1) % SIDES, last + SIDES]
    shell = {
        "points": np.vstack(points).round(2).tolist(),
        "heights": [round(float(height), 2) for height in heights],
        "faces": faces,
        "rim": [round(float(drum), 2)] * SIDES,
    }
    return [{"points": points[0].round(2).tolist(), "base": round(float(foot), 2), "height": round(float(drum), 2), "shell": shell, "wall": None, "material": None, "scanned": True}]


def facing(outline):
    corners = np.array(outline.minimum_rotated_rectangle.exterior.coords)
    side = corners[1] - corners[0]
    return side / np.hypot(*side)


def gridded(heights, place):
    left, top = place
    rows, columns = heights.shape
    return np.meshgrid(left + (np.arange(columns) + 0.5) * CELL, top + (np.arange(rows) + 0.5) * CELL)


def towers(heights, green, place, outline, others, holy, note=lambda *_: None):
    rises = HOLY_RISES if holy else RISES
    x, z = gridded(heights, place)
    near = shapely.contains_xy(outline.buffer(AROUND), x, z)
    for other in others:
        near &= ~shapely.contains_xy(other, x, z)
    own = shapely.contains_xy(outline, x, z)
    if own.sum() < 20:
        return []
    heights = solid(np.where(near, heights, np.nan))
    ridge = np.percentile(heights[own], 85)
    left_over = heights.copy()
    along = facing(outline)
    result = []
    for _ in range(CLEAR):
        seed = np.unravel_index(np.argmax(left_over), heights.shape)
        if left_over[seed] < ridge + rises:
            break
        widest = WIDEST if holy else max(WIDEST, SHARE * outline.area)
        tries = [slices(heights, seed, widest, bridged) for bridged in (False, True)]
        found = next((one for one in tries if upright(one, heights[seed], rises)), tries[0])
        if not found:
            left_over[ndimage.binary_dilation(heights >= left_over[seed] - STEP, iterations=2)] = 0
            continue
        level, size, here = found[-1]
        left_over[ndimage.binary_dilation(here, iterations=2)] = 0
        rise = heights[seed] - level
        if not upright(found, heights[seed], rises) or green[here].mean() > LEAFY or (green[here] > LEAFY).mean() > LEAVES:
            note(round(float(x[seed])), round(float(z[seed])), "top", round(float(heights[seed]), 1), "ridge", round(float(ridge), 1), "rise", round(float(rise), 1), "size", size, "green", round(float(green[here].mean()), 2), round(float((green[here] > LEAFY).mean()), 2), "full", round(compact(here), 2))
            continue
        if not (here & ndimage.binary_dilation(own, iterations=2)).any():
            continue
        center = np.array([x[here].mean(), z[here].mean()])
        axis, long = spread(here)
        if size <= WIDEST:
            if max(long, 1 / long) > SLIVER:
                note("sliver", center.round(), round(float(long), 1))
                continue
            axis, long = along, 1
        else:
            long = spread(found[len(found) // 2][2])[1] if found[len(found) // 2][1] > WIDEST else long
        if not standing(outline, center, axis, long, found):
            half = stages(found)[0][2] / 2
            if (green[here].mean() > BARE and not standing(outline, center, axis, long, found, HALFWAY)) or any(other.distance(shapely.Point(center)) < half + APART for other in others):
                note("beside", center.round(), round(float(green[here].mean()), 2))
                continue
        result.append((found, center, axis, long))
    return result


def standing(outline, center, along, long, found, share=STANDS_IN):
    wide = stages(found)[0][2]
    return shapely.Polygon(square(center, along, wide, long)).intersection(outline).area > share * wide**2


def footing(building, outline, center, along, long, found):
    return building["height"] - SUNK if standing(outline, center, along, long, found) else 0


def crowned(buildings, outlines, index, places):
    found = {}
    for spot, building in enumerate(buildings):
        if building.get("use") in WORSHIP:
            found[spot] = True
        elif building.get("name") and building.get("use") not in PLAIN:
            found[spot] = False
    for place in places:
        if "worship" in f"{place['what']} {place['kind']}":
            point = shapely.Point(place["at"])
            nearest = int(index.nearest(point))
            if outlines[nearest].distance(point) < CLOSE and buildings[nearest].get("use") not in PLAIN:
                found[nearest] = True
    return found


def measured(building, window, green, place, outline, rising):
    x, z = gridded(window, place)
    inner = shapely.contains_xy(outline.buffer(-EDGE), x, z)
    everything = inner.sum()
    for found, *_ in rising:
        inner &= ~ndimage.binary_dilation(found[-1][2])
    window = np.nan_to_num(window)
    hit = window[inner] > 1
    clear = inner & (green <= LEAFY) & (window > 2)
    along = facing(outline)
    axes = along, np.array([-along[1], along[0]])
    share = hit.mean() if len(hit) else 0
    spots = np.column_stack([x[clear], z[clear]])
    guess = guessed(building, spots) if building["gable"] else None
    return shaped(spots, window[clear], outline, axes, everything * share, guess)


def raised(buildings, scan, aerial, places, note=lambda *_: None, turn=0, turns=1):
    half = scan.shape[0] * CELL / 2
    outlines = [shapely.Polygon(building["points"]).buffer(0) for building in buildings]
    index = shapely.STRtree(outlines)
    red, infrared = aerial[0].astype("f4"), aerial[3].astype("f4")
    for building in buildings:
        building.pop("eave", None)
        building |= building.pop("drawn", {})
        building["tops"] = [top for top in building.get("tops") or [] if not top.get("scanned")]
    special = crowned(buildings, outlines, index, places)
    for spot, (building, outline) in enumerate(zip(buildings, outlines)):
        holy = special.get(spot)
        if spot % turns != turn or building["tops"] or outline.area < (COTTAGE if building["gable"] else SIZABLE):
            continue
        x0, z0, x1, z1 = outline.buffer(AROUND + 1).bounds
        c0, r0 = (max(0, int((value + half) / CELL)) for value in (x0, z0))
        rises = HOLY_RISES if holy else RISES
        c1, r1 = (min(scan.shape[0], int((value + half) / CELL) + 1) for value in (x1, z1))
        if c1 - c0 < 5 or r1 - r0 < 5:
            continue
        window = scan[r0:r1, c0:c1].astype("f4")
        if not np.isfinite(window).any():
            continue
        near = [outlines[other] for other in index.query(outline.buffer(AROUND)) if other != spot]
        ground, leaves = red[r0:r1, c0:c1], infrared[r0:r1, c0:c1]
        green = (leaves - ground) / np.maximum(leaves + ground, 1)
        place = c0 * CELL - half, r0 * CELL - half
        rising = [] if holy is None else towers(window, green, place, outline, near, holy, lambda *why: holy and note(spot, *why))
        if not building["shell"] and len(index.query(outline, predicate="dwithin", distance=TOUCHES)) - 1 < ROW:
            sections = measured(building, window, green, place, outline, rising)
            if sections:
                shape(building, sections)
        for found, center, along, long in rising:
            if not holy and not standing(outline, center, along, long, found):
                continue
            foot = footing(building, outline, center, along, long, found)
            building["tops"] += dome(found, center, foot) if domed(found, long) else stacked(found, center, along, long, foot)
            if holy and not building.get("use"):
                building["use"] = "religious"
    return buildings


def share(name, turn):
    raw = ROOT / "raw" / name
    town = json.loads((ROOT / "towns" / name / "town.json").read_text())
    with rasterio.open(raw / "aerial.tif") as source:
        aerial = source.read()
    return raised(town["buildings"], np.load(raw / "height.npy"), aerial, town["places"], turn=turn, turns=TEAM)[turn::TEAM]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    args = parser.parse_args()
    raw, target = ROOT / "raw" / args.name, ROOT / "towns" / args.name / "town.json"
    if not (raw / "height.npy").exists() or not (raw / "aerial.tif").exists():
        return
    town = json.loads(target.read_text())
    with ProcessPoolExecutor(TEAM) as pool:
        for turn, mine in enumerate(pool.map(partial(share, args.name), range(TEAM))):
            town["buildings"][turn::TEAM] = mine
    target.write_text(json.dumps(town))


if __name__ == "__main__":
    main()
