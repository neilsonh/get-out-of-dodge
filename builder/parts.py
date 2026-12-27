import numpy as np
import shapely
import shapely.ops

STORY = 3.5
SMALLEST = 1.5
OVERLAP = 0.5
COVERED = 0.85
ABOVE = 1
LOWEST_WALL = 3
SPIRE = 1.5
SLENDER = 3
STEEPEST = 1 / 3
DOME_STEPS = 6
VIVID = 0.55
DULLED = 0.45
DARKEST, BRIGHTEST = 40, 240
PITCHED = {"pyramidal", "dome", "gabled", "hipped", "skillion"}


def painted(color):
    if not color or color[0] != "#" or len(color) not in (4, 7):
        return None
    digits = color[1:] if len(color) == 7 else "".join(digit * 2 for digit in color[1:])
    bands = np.array([int(digits[at : at + 2], 16) for at in (0, 2, 4)], float)
    top = max(bands.max(), 1)
    strong = (top - bands.min()) / top
    if strong > VIVID:
        bands = (top - (top - bands) * VIVID / strong) * (1 - DULLED * (strong - VIVID))
    return "#%02x%02x%02x" % tuple(int(band) for band in bands.clip(DARKEST, BRIGHTEST))


def dressed(color, material, parts):
    standing_parts = [part for part in parts if not part[2]] or parts

    def usual(spot):
        shares = {}
        for part in standing_parts:
            if part[spot]:
                shares[part[spot]] = shares.get(part[spot], 0) + part[0].length
        return max(shares, key=shares.get, default=None)

    return color or usual(-2), material or usual(-1)


def across(polygon):
    corners = np.array(polygon.minimum_rotated_rectangle.exterior.coords)
    sides = np.diff(corners[:3], axis=0)
    lengths = np.hypot(*sides.T)
    longest = int(np.argmax(lengths))
    return sides[longest] / lengths[longest], float(lengths.min())


def usual_rise(polygon, shape, height):
    _, width = across(polygon)
    if shape == "pyramidal" and height > SLENDER * width:
        return width * SPIRE
    return min(width / 2, height * STEEPEST)


def levels(polygon, height, floors, shape, rise):
    if not height and not floors:
        return None
    if shape not in PITCHED:
        height = height or floors * STORY
        return height, height
    rise = rise or usual_rise(polygon, shape, height or floors * STORY)
    peak = height or floors * STORY + rise
    return max(min(LOWEST_WALL, peak), peak - rise), peak


def body_height(footprint, solids):
    for wall in sorted({wall for _, wall in solids}, reverse=True):
        standing = shapely.union_all([shape for shape, own in solids if own >= wall])
        if standing.intersection(footprint).area >= COVERED * footprint.area:
            return wall
    return None


def cone(polygon, wall, peak, steps):
    ring = np.array(polygon.exterior.coords)[:-1]
    center = np.array(polygon.centroid.coords[0])
    count = len(ring)
    points, heights, faces = [ring], [np.full(count, wall)], []
    turns = np.linspace(0, np.pi / 2, steps + 1)
    for step, turn in enumerate(turns[1:-1], 1):
        points.append(center + (ring - center) * np.cos(turn))
        heights.append(np.full(count, wall + (peak - wall) * np.sin(turn)))
        low, high = (step - 1) * count, step * count
        for one in range(count):
            after = (one + 1) % count
            faces += [(low + one, low + after, high + after), (low + one, high + after, high + one)]
    last, top = (steps - 1) * count, steps * count
    faces += [(last + one, last + (one + 1) % count, top) for one in range(count)]
    return np.vstack([*points, center]), np.append(np.concatenate(heights), peak), np.array(faces)


def slanted(polygon, wall, peak, shape, facing):
    middle = np.array(polygon.minimum_rotated_rectangle.centroid.coords[0])
    pieces = [polygon]
    if shape == "skillion":
        angle = np.radians(facing)
        down = np.array([np.sin(angle), np.cos(angle)])
    else:
        along, width = across(polygon)
        down = np.array([along[1], -along[0]])
        ridge = shapely.LineString([middle - along * 1000, middle + along * 1000])
        pieces = [part for part in shapely.get_parts(shapely.ops.split(polygon, ridge)) if part.area > 0.01]
        polygon = shapely.Polygon(with_points(np.array(polygon.exterior.coords)[:-1], ridge))
    ring = np.array(polygon.exterior.coords)[:-1]
    reach = ring @ down
    low, high = reach.max(), reach.min()

    def height(spots):
        if shape == "skillion":
            return wall + (peak - wall) * (low - spots @ down) / max(low - high, 0.01)
        return wall + (peak - wall) * np.clip(1 - np.abs((spots - middle) @ down) / (width / 2), 0, 1)

    faces, points = [], [ring]
    count = len(ring)
    for piece in pieces:
        for triangle in shapely.get_parts(shapely.constrained_delaunay_triangles(piece)):
            points.append(np.array(triangle.exterior.coords)[:3])
            faces.append((count, count + 1, count + 2))
            count += 3
    points = np.vstack(points)
    return points, height(points), np.array(faces), len(ring)


def with_points(ring, line):
    result = []
    for start, end in zip(ring, np.roll(ring, -1, axis=0)):
        result.append(start)
        crossing = shapely.LineString([start, end]).intersection(line)
        if crossing.geom_type == "Point":
            spot = np.array(crossing.coords[0])
            if min(np.hypot(*(spot - start)), np.hypot(*(spot - end))) > 0.05:
                result.append(spot)
    return result


def roof(polygon, wall, peak, shape, facing):
    if peak - wall < 0.3 or shape not in PITCHED:
        return None
    if shape == "skillion" and facing is None:
        return None
    if shape in ("gabled", "skillion"):
        return slanted(polygon, wall, peak, shape, facing)
    points, heights, faces = cone(polygon, wall, peak, DOME_STEPS if shape == "dome" else 1)
    return points, heights, faces, len(polygon.exterior.coords) - 1


def standing(footprint, parts):
    solids, found = [], []
    for polygon, height, base, floors, shape, rise, facing, *look in parts:
        if polygon.area < SMALLEST or polygon.intersection(footprint).area < OVERLAP * polygon.area:
            continue
        polygon = shapely.orient_polygons(shapely.Polygon(polygon.exterior).simplify(0.2))
        level = levels(polygon, height, floors, shape, rise)
        if level is None:
            continue
        wall, peak = level
        if not base:
            solids.append((polygon, wall))
        found.append((polygon, base or 0, max(wall, base or 0), peak, shape, facing, *look))
    return solids, found


def belongs(footprint, parts):
    return any(part[0].intersection(footprint).area >= OVERLAP * part[0].area for part in parts)


def assemble(footprint, parts, mapped, measured=None):
    solids, found = standing(footprint, parts)
    body = measured or body_height(footprint, solids) or mapped
    if not body:
        return None, []
    tops = []
    for polygon, base, wall, peak, shape, facing, *look in found:
        if peak <= body + ABOVE:
            continue
        base, wall = max(base, body), max(wall, body)
        shell = roof(polygon, wall, peak, shape, facing)
        tops.append((polygon, base, wall if shell else peak, shell, *look))
    return body, tops
