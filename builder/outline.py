import numpy as np
import shapely
from rasterio import features
from rasterio.transform import from_origin
from scipy.ndimage import binary_dilation, binary_opening, label, maximum_filter, minimum_filter

CELL = 0.5
REACH = 2.5
LOWEST = 2.2
ROUGH = 1.2
AGREE = 0.6
FARTHEST = 2.5
STEADY = 0.6
CUT = 0.6
ARC = 5
FOLLOW = 0.75
WIDEST = 4.5
SMALLEST = 0.75
LARGEST = 1.3
ABOVE = 2
HIDDEN = 0.5


def window(height, bounds, polygon):
    left, bottom, right, top = polygon.buffer(REACH + 1).bounds
    first = max(0, int((bounds.top - top) / CELL))
    last = min(height.shape[0], int((bounds.top - bottom) / CELL) + 1)
    start = max(0, int((left - bounds.left) / CELL))
    end = min(height.shape[1], int((right - bounds.left) / CELL) + 1)
    place = from_origin(bounds.left + start * CELL, bounds.top - first * CELL, CELL, CELL)
    return height[first:last, start:end], place


def roof_cells(patch, floor, ceiling):
    patch = np.nan_to_num(patch.astype("f4"), nan=0)
    tall = (patch > floor) & (patch < ceiling)
    spread = maximum_filter(patch, 3) - minimum_filter(patch, 3)
    even = binary_opening(tall & (spread < ROUGH), np.ones((3, 3), bool))
    return binary_dilation(even, np.ones((3, 3), bool), iterations=2) & tall


def offset(start, end, normal, found):
    spots = start + np.linspace(0.2, 0.8, 9)[:, None] * (end - start)
    gaps = []
    for spot in spots:
        probe = shapely.LineString([spot - normal * FARTHEST, spot + normal * FARTHEST])
        crossing = probe.intersection(found.exterior)
        if crossing.is_empty:
            continue
        points = np.array([[part.x, part.y] for part in shapely.get_parts(shapely.extract_unique_points(crossing))])
        along = (points - spot) @ normal
        gaps.append(along[np.argmin(np.abs(along))])
    if len(gaps) < 6:
        return 0.0
    low, middle, high = np.percentile(gaps, [25, 50, 75])
    return float(middle) if high - low < STEADY else 0.0


def meet(first, second, corner):
    (a, along, was), (b, across, stood) = first, second
    turn = along[0] * across[1] - along[1] * across[0]
    if abs(turn) < 0.05:
        return corner + (a - was) / 2 + (b - stood) / 2
    step = ((b[0] - a[0]) * across[1] - (b[1] - a[1]) * across[0]) / turn
    return a + along * step


def rounded(before, corner, after, found, covered):
    back, ahead = before - corner, after - corner
    reach = min(np.hypot(*back), np.hypot(*ahead)) / 2
    back, ahead = back / np.hypot(*back), ahead / np.hypot(*ahead)
    half = np.arccos(np.clip(back @ ahead, -1, 1)) / 2
    gap = found.distance(shapely.Point(corner))
    if gap < CUT or not 0.5 < half < 1.2:
        return [corner]
    options = []
    across = gap / np.cos(half)
    if covered(shapely.Polygon([corner, corner + back * across, corner + ahead * across])) > HIDDEN:
        return [corner]
    if across < reach and gap < WIDEST:
        options.append([corner + back * across, corner + ahead * across])
    radius = gap / (1 / np.sin(half) - 1)
    reach = min(reach, radius / np.tan(half))
    radius = reach * np.tan(half)
    if radius < WIDEST:
        middle = (back + ahead) / np.hypot(*(back + ahead))
        center = corner + middle * radius / np.sin(half)
        first, last = corner + back * reach, corner + ahead * reach
        begin = np.arctan2(*(first - center)[::-1])
        sweep = (np.arctan2(*(last - center)[::-1]) - begin + np.pi) % (2 * np.pi) - np.pi
        options.append([center + radius * np.array([np.cos(begin + sweep * part), np.sin(begin + sweep * part)]) for part in np.linspace(0, 1, ARC)])

    def stray(option):
        line = shapely.LineString(option)
        spots = [line.interpolate(part, normalized=True) for part in np.linspace(0, 1, 9)]
        return max(found.exterior.distance(spot) for spot in spots)

    best = min(options, key=stray, default=None)
    return best if best is not None and stray(best) < FOLLOW else [corner]


def fitted(mapped, found, others, covered):
    ring = np.array(mapped.exterior.coords)[:-1]
    count = len(ring)
    shared = shapely.union_all(others).buffer(AGREE) if others else shapely.Polygon()
    lines, open_edge = [], []
    for index in range(count):
        start, end = ring[index], ring[(index + 1) % count]
        along = (end - start) / max(1e-9, np.hypot(*(end - start)))
        normal = np.array([along[1], -along[0]])
        free = not shared.contains(shapely.Point((start + end) / 2))
        move = offset(start, end, normal, found) if free and np.hypot(*(end - start)) > 2 else 0.0
        lines.append((start + normal * move, along, start))
        open_edge.append(free)
    corners = [meet(lines[index - 1], lines[index], ring[index]) for index in range(count)]
    result = []
    for index in range(count):
        if open_edge[index - 1] and open_edge[index]:
            result.extend(rounded(corners[index - 1], corners[index], corners[(index + 1) % count], found, covered))
        else:
            result.append(corners[index])
    return shapely.Polygon(result)


def trace(height, bounds, mapped, others):
    patch, place = window(height, bounds, mapped)
    if patch.size == 0:
        return mapped
    inside = features.geometry_mask([mapped.buffer(-1)], patch.shape, place, invert=True)
    if inside.sum() < 8 or not np.isfinite(patch[inside]).any():
        return mapped
    floor = max(LOWEST, float(np.nanmedian(patch[inside])) * 0.7)
    room = mapped.buffer(REACH)
    if others:
        room = room.difference(shapely.union_all(others))
    if room.is_empty:
        return mapped
    allowed = features.geometry_mask([room], patch.shape, place, invert=True)
    ceiling = float(np.nanpercentile(patch[inside], 95)) + ABOVE
    groups, _ = label(roof_cells(patch, floor, ceiling) & allowed)
    kept = np.isin(groups, np.unique(groups[inside & (groups > 0)]))
    if not kept.any():
        return mapped
    pieces = [shapely.geometry.shape(shape) for shape, value in features.shapes(kept.astype("uint8"), kept, transform=place) if value]
    found = max(pieces, key=lambda piece: piece.area)
    found = shapely.Polygon(found.exterior).buffer(CELL).buffer(-CELL).simplify(0.2)
    if found.geom_type != "Polygon" or found.is_empty:
        return mapped

    def covered(area):
        cells = features.geometry_mask([area], patch.shape, place, invert=True, all_touched=True)
        return float((np.nan_to_num(patch[cells], nan=0) >= ceiling).mean()) if cells.any() else 0.0

    shaped = fitted(mapped, found, others, covered)
    if not shaped.is_valid or not SMALLEST < shaped.area / mapped.area < LARGEST:
        return mapped
    return shapely.orient_polygons(shaped)
