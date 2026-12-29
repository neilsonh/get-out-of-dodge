import numpy as np
import shapely
import shapely.ops

from parts import with_points

SLOPES = np.arange(0.2, 2.1, 0.15)
SHIFTS = np.linspace(-0.3, 0.3, 9)
WORST = 2
MOST = 500
NARROW = 3
WINDOW = 4
PEAKS = 3
DEEP = 3
FEWEST = 40
GAIN = 0.12
SHARE = 0.75
PLAIN = 0.1
LOWEST = 2.5
RISES = 1.2
STEPS = 1.5
CLOSE = 0.6
KNOWN = 0.5
SMALL = 8
WRONG = 0.12
BETTER = 0.75
SAME = 0.6
RIM = 0.6
PART = 0.25


class Roof:
    def __init__(self, level, slope=0, down=(1, 0), middle=0):
        self.level, self.slope, self.down, self.middle = float(level), float(slope), np.array(down, float), float(middle)
        self.low = LOWEST

    def at(self, spots):
        return self.level - self.slope * np.abs(np.asarray(spots) @ self.down - self.middle)

    def packed(self):
        return {"level": round(self.level, 2), "slope": round(self.slope, 2), "down": [round(float(way), 4) for way in self.down], "middle": round(self.middle, 2)}


def unpacked(roof):
    return Roof(roof["level"], roof["slope"], roof["down"], roof["middle"])


def cost(high, level):
    return float(np.minimum(np.abs(high - level), WORST).mean())


def fitted(spots, high, axes):
    flat = Roof(np.median(high))
    best = cost(high, flat.level), flat
    if len(high) > MOST:
        pick = np.linspace(0, len(high) - 1, MOST).astype(int)
        spots, high = spots[pick], high[pick]
    limit = best[0] - PLAIN
    for down in axes:
        across = spots @ down
        low, wide = across.min(), np.ptp(across)
        middles = low + wide * (0.5 + SHIFTS)
        away = np.abs(across[None] - middles[:, None])
        levels = high + SLOPES[:, None, None] * away
        peaks = np.median(levels, axis=2)
        costs = np.minimum(np.abs(levels - peaks[..., None]), WORST).mean(axis=2)
        slope, middle = np.unravel_index(costs.argmin(), costs.shape)
        if costs[slope, middle] < min(limit, best[0]):
            best = float(costs[slope, middle]), Roof(peaks[slope, middle], SLOPES[slope], down, middles[middle])
    return best


def jumps(spots, high, axis):
    along = spots @ axis
    ends = np.arange(np.floor(along.min()), np.ceil(along.max()) + 0.5, 0.5)
    slots = np.digitize(along, ends)
    ordered = high[np.lexsort((high, slots))]
    first, last = (np.searchsorted(np.sort(slots), np.arange(1, len(ends)), side) for side in ("left", "right"))
    count = last - first
    levels = np.full(len(count), np.nan)
    known = count > 2
    levels[known] = (ordered[(first + (count - 1) // 2)[known]] + ordered[(first + count // 2)[known]]) / 2
    found = []
    for at in range(NARROW * 2, len(levels) - NARROW * 2):
        before, after = levels[at - WINDOW : at], levels[at : at + WINDOW]
        before, after = before[np.isfinite(before)], after[np.isfinite(after)]
        if len(before) > 1 and len(after) > 1:
            found.append((abs(before[-2:].mean() - after[:2].mean()), ends[at]))
    kept = []
    for size, where in sorted(found, reverse=True):
        if size > SAME and all(abs(where - other) > 2 for other in kept):
            kept.append(where)
        if len(kept) == PEAKS:
            break
    return kept


def divided(spots, high, axes, depth=0):
    whole, roof = fitted(spots, high, axes)
    everywhere = np.ones(len(high), bool)
    if depth == DEEP or whole < PLAIN * 2:
        return whole, [(everywhere, roof, [])]
    best = None
    for axis in axes:
        for where in jumps(spots, high, axis):
            first = spots @ axis < where
            if min(first.sum(), (~first).sum()) < FEWEST:
                continue
            total = sum(fitted(spots[side], high[side], axes)[0] * side.mean() for side in (first, ~first))
            if best is None or total < best[0]:
                best = total, first, axis, where
    if best is None or best[0] > whole - GAIN or best[0] > SHARE * whole:
        return whole, [(everywhere, roof, [])]
    _, first, axis, where = best
    total, result = 0, []
    for side, way in ((first, 1), (~first, -1)):
        share, found = divided(spots[side], high[side], axes, depth + 1)
        total += share * side.mean()
        for part, roof, cuts in found:
            mask = np.zeros(len(high), bool)
            mask[np.flatnonzero(side)[part]] = True
            result.append((mask, roof, [(axis * way, where * way), *cuts]))
    return total, result


def half(axis, where):
    across = np.array([-axis[1], axis[0]])
    line = axis * where
    return shapely.Polygon([line + across * 500, line - across * 500, line - across * 500 - axis * 1000, line + across * 500 - axis * 1000])


def shell_of(polygon, roof):
    along = np.array([-roof.down[1], roof.down[0]])
    middle = roof.down * roof.middle
    ridge = shapely.LineString([middle - along * 1000, middle + along * 1000])
    ring = np.array(with_points(np.array(polygon.exterior.coords)[:-1], ridge))
    points, faces, count = [ring], [], len(ring)
    for piece in shapely.get_parts(shapely.ops.split(polygon, ridge)):
        for triangle in shapely.get_parts(shapely.constrained_delaunay_triangles(piece)):
            points.append(np.array(triangle.exterior.coords)[:3])
            faces += [count, count + 1, count + 2]
            count += 3
    points = np.vstack(points)
    heights = [round(float(high), 2) for high in np.maximum(roof.at(points), roof.low)]
    return {"points": points.round(2).tolist(), "heights": heights, "faces": faces, "rim": heights[: len(ring)]}


def settled(roof, spots):
    roof.low = max(LOWEST, float(np.percentile(roof.at(spots), 5)) - roof.slope * RIM)
    return roof


def guessed(building, spots):
    corners = np.array(building["gable"], float)
    long, short = sorted((corners[1] - corners[0], corners[2] - corners[1]), key=lambda side: -np.hypot(*side))
    half, wall = np.hypot(*short) / 2, building["height"]
    away = np.abs((spots - corners.mean(axis=0)) @ short) / (2 * half) / half
    return wall + ((building["ridge"] or wall + 1.6) - wall) * np.clip(1 - away, 0, 1)


def shaped(spots, high, outline, axes, everything, guess=None):
    if len(high) < max(FEWEST, KNOWN * everything):
        return None
    miss, found = divided(spots, high, axes)
    if miss > CLOSE:
        return None
    if guess is not None:
        drawn = cost(high, guess)
        if miss > drawn - WRONG or miss > BETTER * drawn:
            return None
    sections = []
    for mask, roof, cuts in found:
        settled(roof, spots[mask])
        piece = outline
        for axis, where in cuts:
            piece = piece.intersection(half(axis, where))
        for part in shapely.get_parts(piece):
            if part.geom_type == "Polygon" and part.area > 0.5:
                sections.append((shapely.Polygon(part.exterior), roof))
    big = [section for section in sections if section[0].area > SMALL]
    if not big:
        return None
    pitched = any(section[1].slope * np.ptp(np.array(section[0].exterior.coords) @ section[1].down) / 2 > RISES for section in big)
    levels = [section[1].level for section in big]
    return sections if guess is not None or pitched or max(levels) - min(levels) > STEPS else None


def shape(building, sections):
    whole = sum(polygon.area for polygon, _ in sections)
    main = max(sections, key=lambda section: section[0].area)
    body = min([roof.low for polygon, roof in sections if polygon.area > PART * whole] or [main[1].low])
    building["drawn"] = {key: building[key] for key in ("height", "ridge", "gable")}
    building |= {"height": round(body, 2), "ridge": None, "gable": None}
    tops = []
    for polygon, roof in sections:
        packed = roof.packed()
        if not roof.slope:
            if roof.level < body + 0.3:
                continue
            tops.append({"points": np.array(polygon.exterior.coords)[:-1].round(2).tolist(), "height": packed["level"], "shell": None})
        elif roof.level > body + 0.3:
            shell = shell_of(polygon, roof)
            shell["heights"] = [max(high, building["height"]) for high in shell["heights"]]
            shell["rim"] = shell["heights"][: len(shell["rim"])]
            tops.append({"points": shell["points"][: len(shell["rim"])], "height": min(shell["rim"]), "shell": shell})
        else:
            continue
        tops[-1] |= {"base": building["height"], "wall": None, "material": None, "scanned": True, "section": packed}
    building["tops"] = tops
    if tops:
        building["eave"] = round(main[1].low, 2)


def roofline(building, a, b, step=0.5):
    sections = [(shapely.Polygon(top["points"]), unpacked(top["section"])) for top in building.get("tops") or [] if top.get("section")]
    if not sections:
        return None
    a, b = np.array(a, float), np.array(b, float)
    length = np.hypot(*(b - a))
    inward = np.array([(b - a)[1], -(b - a)[0]]) / length * 0.4
    middle = shapely.Polygon(building["points"])
    if not middle.contains(shapely.Point((a + b) / 2 + inward)):
        inward = -inward
    line = []
    for far in np.linspace(0, length, max(2, int(length / step) + 1)):
        spot = a + (b - a) * np.clip(far / length, 0.02, 0.98) + inward
        level = max([float(roof.at(spot)) for polygon, roof in sections if polygon.contains(shapely.Point(spot))], default=0)
        line.append([round(float(far), 2), round(building["floor"] + max(level, building["height"]), 2)])
    return line
