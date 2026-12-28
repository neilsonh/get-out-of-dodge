import math

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt

FAR = 3.4


def tone(code):
    held = np.array([int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(held <= 0.04045, held / 12.92, ((held + 0.055) / 1.055) ** 2.4)


def curve(points):
    x, y = (np.array(part, float) for part in zip(*points))
    if len(x) == 1:
        return lambda at: np.full(np.shape(at), y[0])
    step, slope = np.diff(x), np.diff(y) / np.diff(x)
    lean = np.zeros(len(x))
    lean[0], lean[-1] = slope[0], slope[-1]
    for i in range(1, len(x) - 1):
        if slope[i - 1] * slope[i] > 0:
            a, b = 2 * step[i] + step[i - 1], step[i] + 2 * step[i - 1]
            lean[i] = (a + b) / (a / slope[i - 1] + b / slope[i])

    def value(at):
        at = np.asarray(at, float)
        held = np.clip(at, x[0], x[-1])
        i = np.clip(np.searchsorted(x, held, side='right') - 1, 0, len(x) - 2)
        t = (held - x[i]) / step[i]
        inside = (2 * t ** 3 - 3 * t ** 2 + 1) * y[i] + (t ** 3 - 2 * t ** 2 + t) * step[i] * lean[i] + (3 * t ** 2 - 2 * t ** 3) * y[i + 1] + (t ** 3 - t ** 2) * step[i] * lean[i + 1]
        return inside + np.minimum(at - x[0], 0) * lean[0] + np.maximum(at - x[-1], 0) * lean[-1]

    return value


def soft(a, b, reach):
    share = np.maximum(reach - np.abs(a - b), 0) / reach
    return np.maximum(a, b) + share * share * reach * 0.25


def step(value, low, high):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def lengths(line):
    return np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])


def spaced(line, gap, bend=0.0):
    line = np.asarray(line, float)
    along = lengths(line)
    weight = np.ones(len(line))
    if bend and len(line) > 2:
        ways = np.diff(line, axis=0) / np.maximum(np.diff(along), 1e-9)[:, None]
        turn = np.linalg.norm(np.diff(ways, axis=0), axis=1) / np.maximum((along[2:] - along[:-2]) / 2, 1e-6)
        weight[1:-1] += np.minimum(turn, 40) * bend
    grown = np.concatenate([[0], np.cumsum(np.diff(along) * (weight[1:] + weight[:-1]) / 2)])
    count = max(1, math.ceil(grown[-1] / gap - 0.01))
    at = np.linspace(0, grown[-1], count + 1)
    return np.stack([np.interp(at, grown, line[:, k]) for k in range(line.shape[1])], axis=1)


def loop(points, gap, round_=0.0):
    line = np.asarray(points, float)
    line = np.concatenate([line, line[:1]])
    if not round_:
        return np.concatenate([spaced(line[i:i + 2], gap)[:-1] for i in range(len(line) - 1)])
    fine = spaced(line, 0.004)[:-1]
    reach = max(1, int(round_ / 0.004))
    kernel = np.hanning(reach * 2 + 3)[1:-1]
    kernel /= kernel.sum()
    size = len(kernel) // 2
    smooth = np.stack([np.convolve(np.concatenate([fine[-size:, k], fine[:, k], fine[:size, k]]), kernel, 'valid') for k in range(2)], axis=1)
    return spaced(np.concatenate([smooth, smooth[:1]]), gap, 0.05)[:-1]


def area(polygon):
    x, y = polygon[:, 0], polygon[:, 1]
    return 0.5 * np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y)


def grown(polygon, by):
    polygon = np.asarray(polygon, float)
    way = np.roll(polygon, -1, axis=0) - np.roll(polygon, 1, axis=0)
    way /= np.maximum(np.linalg.norm(way, axis=1), 1e-9)[:, None]
    return polygon + np.stack([way[:, 1], -way[:, 0]], axis=1) * by * (1 if area(polygon) > 0 else -1)


def within(points, polygon):
    x, y = points[:, 0], points[:, 1]
    inside = np.zeros(len(points), bool)
    for (ax, ay), (bx, by) in zip(polygon, np.roll(polygon, -1, axis=0)):
        crossing = (ay > y) != (by > y)
        if crossing.any():
            inside ^= crossing & (x < (bx - ax) * (y - ay) / ((by - ay) or 1e-12) + ax)
    return inside


def beside(points, line, closed=False):
    line = np.asarray(line, float)
    ends = np.roll(line, -1, axis=0) if closed else line[1:]
    starts = line if closed else line[:-1]
    best = np.full(len(points), np.inf)
    for a, b in zip(starts, ends):
        way = b - a
        t = np.clip(((points - a) @ way) / max(way @ way, 1e-12), 0, 1)
        best = np.minimum(best, np.linalg.norm(points - a - t[:, None] * way, axis=1))
    return best


class Shell:
    AXES = {'side': (2, 1, 0), 'top': (2, 0, 1), 'front': (0, 1, 2), 'rear': (0, 1, 2)}

    def __init__(self, form, bottom, ahead, behind, middle=0.0, floor=0.0):
        self.form, self.bottom, self.ways = form, bottom, {'front': ahead, 'rear': behind}
        self.middle, self.floor = middle, floor
        self.seam()

    def solve(self, face, u, v):
        u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float))
        a, b, out = self.AXES[face]
        near = {'side': 0.0, 'top': self.floor, 'front': self.middle, 'rear': self.middle}[face]
        far = {'side': 1.6, 'top': 2.6, 'front': FAR, 'rear': -FAR}[face]
        low, high = np.full(u.shape, near, float), np.full(u.shape, far, float)
        spot = [None] * 3
        spot[a], spot[b] = u, v
        for _ in range(38):
            half = (low + high) / 2
            spot[out] = half
            outside = self.form(*spot) > 0
            high, low = np.where(outside, half, high), np.where(outside, low, half)
        spot[out] = (low + high) / 2
        return np.stack(spot, axis=-1)

    def normal(self, points):
        e = 1e-4
        slope = np.stack([self.form(*(points + np.eye(3)[k] * e).T) - self.form(*(points - np.eye(3)[k] * e).T) for k in range(3)], axis=-1)
        return slope / np.maximum(np.linalg.norm(slope, axis=1), 1e-12)[:, None]

    def ridge(self, fixed, held, across, span, weights, face):
        low, high = (np.full(len(held), float(edge)) for edge in span)
        near = {'side': (0, 0.0), 'front': (2, self.middle), 'rear': (2, self.middle)}[face]
        a, b, _ = self.AXES[face]
        for count in (90, 30, 30, 30):
            share = np.linspace(0, 1, count)
            tried = low[:, None] + (high - low)[:, None] * share
            spot = {fixed: np.repeat(held[:, None], count, 1), across: tried}
            points = self.solve(face, spot[a], spot[b])
            inside = points.copy()
            inside[..., near[0]] = near[1]
            score = points @ weights
            score[self.form(inside[..., 0], inside[..., 1], inside[..., 2]) > 0] = -99
            best = score.argmax(axis=1)
            width = (high - low) / (count - 1)
            middle = tried[np.arange(len(held)), best]
            low, high = np.maximum(middle - width, low), np.minimum(middle + width, high)
        spot = {fixed: held, across: (low + high) / 2}
        return self.solve(face, spot[a], spot[b])

    def seam(self):
        self.lines = {}
        for end in ('front', 'rear'):
            weights = self.ways[end]
            x0, x1, y0, y1 = 0.0, 1.1, self.floor, 2.4
            for _ in range(5):
                x, y = np.meshgrid(np.linspace(x0, x1, 60), np.linspace(y0, y1, 60))
                points = self.solve(end, x, y)
                score = points @ weights
                score[self.form(x, y, np.full(x.shape, self.middle)) > 0] = -99
                j, i = np.unravel_index(score.argmax(), score.shape)
                dx, dy = (x1 - x0) / 59 * 2, (y1 - y0) / 59 * 2
                x0, x1, y0, y1 = max(0, x[j, i] - dx), x[j, i] + dx, y[j, i] - dy, y[j, i] + dy
            corner = points[j, i]
            low = float(self.bottom(FAR if end == 'front' else -FAR))
            flat = weights * np.array([1, 0, 1])
            heights = np.linspace(low, corner[1], 200)
            post = self.ridge(1, heights, 0, (0, 1.2), flat, end)
            post[-1] = corner
            brow = self.ridge(0, np.linspace(0, corner[0], 200), 1, (corner[1] - 0.25, corner[1] + 0.25), weights * np.array([0, 1, 1]), end)
            brow[-1] = corner
            brow[0, 0] = 0
            self.lines[end] = {'corner': corner, 'post': post, 'brow': brow}
        back, ahead = self.lines['rear']['corner'], self.lines['front']['corner']
        along = np.linspace(back[2], ahead[2], 500)
        rail = self.ridge(2, along, 1, (self.floor, 2.4), self.ways['front'] * np.array([1, 1, 0]), 'side')
        rail[0], rail[-1] = back, ahead
        self.lines['rail'] = rail
        ends = [self.lines[end]['post'][0, 2] for end in ('rear', 'front')]
        zs = np.linspace(*ends, 500)
        sill = self.solve('side', zs, self.bottom(zs))
        sill[0], sill[-1] = self.lines['rear']['post'][0], self.lines['front']['post'][0]
        self.lines['sill'] = sill
        self.shared = {}

    def edge(self, name, gap):
        end, _, part = name.partition(' ')
        line = self.lines[end] if not part else self.lines[end][part]
        return self.shared.setdefault((name, gap), spaced(line, gap, 0.12))

    def domain(self, face, gap):
        middle = lambda a, b: np.stack([np.zeros(k := max(2, math.ceil(np.linalg.norm(b - a) / gap)) + 1), np.linspace(a[1], b[1], k), np.linspace(a[2], b[2], k)], axis=1)
        if face == 'side':
            parts = [self.edge('sill', gap), self.edge('front post', gap), self.edge('rail', gap)[::-1], self.edge('rear post', gap)[::-1]]
        elif face == 'top':
            back, front = self.edge('rear brow', gap), self.edge('front brow', gap)
            zs = np.linspace(back[0, 2], front[0, 2], math.ceil((front[0, 2] - back[0, 2]) / gap) + 1)
            keel = self.solve('top', zs, np.zeros(len(zs)))
            keel[0], keel[-1] = back[0], front[0]
            parts = [keel, front, self.edge('rail', gap)[::-1], back[::-1]]
        else:
            post, brow = self.edge(f'{face} post', gap), self.edge(f'{face} brow', gap)
            xs = np.linspace(0, post[0, 0], math.ceil(post[0, 0] / gap) + 1)
            foot = self.solve(face, xs, np.full(len(xs), post[0, 1]))
            foot[-1] = post[0]
            ys = np.linspace(brow[0, 1], foot[0, 1], math.ceil((brow[0, 1] - foot[0, 1]) / gap) + 1)
            keel = self.solve(face, np.zeros(len(ys)), ys)
            keel[0], keel[-1] = brow[0], foot[0]
            parts = [foot, post, brow[::-1], keel]
        return np.concatenate([part[:-1] for part in parts])

    def panel(self, face, gap, marks=(), lines=(), fine=(1.0, 1.0)):
        a, b, _ = self.AXES[face]
        rim = self.domain(face, gap)
        flat = rim[:, [a, b]]
        spots, edges = [flat], [[i, (i + 1) % len(flat)] for i in range(len(flat))]
        total = len(flat)
        for polygon in [polygon for _, polygon in marks]:
            edges += [[total + i, total + (i + 1) % len(polygon)] for i in range(len(polygon))]
            spots.append(polygon)
            total += len(polygon)
        for line in lines:
            edges += [[total + i, total + i + 1] for i in range(len(line) - 1)]
            spots.append(np.asarray(line, float))
            total += len(line)
        low, high = flat.min(axis=0), flat.max(axis=0)
        size = np.array(fine) * gap
        grid = np.stack(np.meshgrid(*[np.linspace(low[k], high[k], max(2, math.ceil((high[k] - low[k]) / size[k])) + 1) for k in (0, 1)]), axis=-1).reshape(-1, 2)
        grid = grid[within(grid, flat)]
        near = np.full(len(grid), np.inf)
        for line, closed in [(flat, True), *[(polygon, True) for _, polygon in marks], *[(line, False) for line in lines]]:
            near = np.minimum(near, beside(grid / size, np.asarray(line) / size, closed))
        spots.append(grid[near > 0.4])
        spots = np.concatenate(spots)
        found, _, faces, origin, _, _ = delaunay_2d_cdt([Vector(spot) for spot in spots.tolist()], edges, [], 0, 1e-7)
        found = np.array([spot[:] for spot in found])
        faces = np.array(faces)
        middles = found[faces].mean(axis=1)
        faces = faces[within(middles, flat)]
        middles = found[faces].mean(axis=1)
        names = np.full(len(faces), 'paint', object)
        for name, polygon in marks:
            names[within(middles, polygon)] = name
        points = self.solve(face, found[:, 0], found[:, 1])
        for i, known in enumerate(origin):
            first = min((k for k in known if k < len(flat)), default=None)
            if first is not None:
                points[i] = rim[first]
        loose = np.array([not any(k < len(flat) for k in known) for known in origin])
        touching = np.flatnonzero(loose & (beside(found, flat, True) < 2e-6))
        for i in touching:
            for k in range(len(flat)):
                one, two = flat[k], flat[(k + 1) % len(flat)]
                way = two - one
                t = np.clip((found[i] - one) @ way / max(way @ way, 1e-12), 0, 1)
                if np.linalg.norm(one + way * t - found[i]) < 3e-6:
                    points[i] = rim[k] * (1 - t) + rim[(k + 1) % len(flat)] * t
                    break
        normals = self.normal(points)
        if face in ('front', 'rear', 'top'):
            centered = points[:, 0] < 1e-6
            normals[centered, 0] = 0
        out = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]])
        flipped = np.einsum('ij,ij->i', out, normals[faces].mean(axis=1)) < 0
        faces[flipped] = faces[flipped][:, ::-1]
        return {'points': points, 'normals': normals, 'faces': faces, 'names': names, 'flat': found}


class Heap:
    def __init__(self):
        self.parts = {}

    def add(self, kind, points, normals, faces, color=(1, 1, 1), surface=(0.6, 0.0), both=False, spots=None, clear=None):
        points, normals, faces = np.asarray(points, float), np.asarray(normals, float), np.asarray(faces, int).reshape(-1, 3)
        if not len(faces):
            return
        used, faces = np.unique(faces, return_inverse=True)
        faces = faces.reshape(-1, 3)
        points, normals = points[used], normals[used]
        color, surface = np.asarray(color, float), np.asarray(surface, float)
        color = np.broadcast_to(color[used] if color.ndim > 1 else color, (len(points), 3))
        surface = np.broadcast_to(surface[used] if surface.ndim > 1 else surface, (len(points), 2))
        spots = surface if spots is None else np.asarray(spots)[used]
        veil = np.full(len(points), 1.0 if clear is None else clear)
        for side in (1, -1) if both else (1,):
            flip = np.array([side, 1, 1])
            self.parts.setdefault(kind, []).append((points * flip, normals * flip, faces if side > 0 else faces[:, ::-1], np.column_stack([color, veil]), spots))

    def merged(self, kind):
        held = self.parts.get(kind, [])
        if not held:
            return None
        shift, faces = 0, []
        for points, _, corners, _, _ in held:
            faces.append(corners + shift)
            shift += len(points)
        points, normals, _, colors, spots = (np.concatenate([part[k] for part in held]) if k != 2 else None for k in range(5))
        return {'points': points, 'normals': normals, 'faces': np.concatenate(faces), 'colors': colors, 'spots': spots}


def smoothed(points, faces, angle=40):
    points, faces = np.asarray(points, float), np.asarray(faces, int)
    way = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]])
    size = np.linalg.norm(way, axis=1)
    kept = size > 1e-12
    faces, way, size = faces[kept], way[kept], size[kept]
    unit = way / size[:, None]
    keys = np.round(points * 20000).astype(np.int64)
    _, group = np.unique(keys, axis=0, return_inverse=True)
    group = group.reshape(-1)
    around = {}
    for i, corners in enumerate(faces):
        for corner in corners:
            around.setdefault(group[corner], []).append(i)
    least = math.cos(math.radians(angle))
    spots, normals, corners, known = [], [], [], {}
    for i, face in enumerate(faces):
        row = []
        for corner in face:
            near = np.array(around[group[corner]])
            near = near[unit[near] @ unit[i] >= least]
            total = way[near].sum(axis=0)
            total /= max(np.linalg.norm(total), 1e-12)
            key = (group[corner], *np.round(total * 60).astype(int))
            if key not in known:
                known[key] = len(spots)
                spots.append(points[corner])
                normals.append(total)
            row.append(known[key])
        corners.append(row)
    return np.array(spots), np.array(normals), np.array(corners)


def rings(rows, closed=True, caps=(True, True)):
    rows = [np.asarray(row, float) for row in rows]
    count = len(rows[0])
    points = np.concatenate(rows)
    faces = []
    for i in range(len(rows) - 1):
        for k in range(count if closed else count - 1):
            a, b = i * count + k, i * count + (k + 1) % count
            faces += [[a, b, b + count], [a, b + count, a + count]]
    extra = []
    for end, (row, wanted) in enumerate(zip((0, len(rows) - 1), caps)):
        if not wanted:
            continue
        middle = len(points) + len(extra)
        extra.append(rows[row].mean(axis=0))
        for k in range(count):
            a, b = row * count + k, row * count + (k + 1) % count
            faces.append([middle, b, a] if end == 0 else [middle, a, b])
    if extra:
        points = np.concatenate([points, extra])
    faces = np.array(faces)
    solid = np.einsum('ij,ij->i', points[faces[:, 0]] - points.mean(axis=0), np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]])).sum()
    return points, faces if solid > 0 else faces[:, ::-1]


def box(center, size, bevel=0.0, turn=None):
    half = np.array(size, float) / 2
    bevel = min(bevel, half.min() * 0.98)
    if not bevel:
        points = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]) * half
        faces = np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]])
    else:
        rows = []
        inner = half - bevel
        ring = lambda x, y, z: [[a * x if m else a * inner[0], b * y if not m else b * inner[1], z] for a, b, m in ((1, -1, 1), (1, 1, 1), (1, 1, 0), (-1, 1, 0), (-1, 1, 1), (-1, -1, 1), (-1, -1, 0), (1, -1, 0))]
        rows = [ring(inner[0], inner[1], -half[2]), ring(half[0], half[1], -inner[2]), ring(half[0], half[1], inner[2]), ring(inner[0], inner[1], half[2])]
        points, faces = rings(rows)
    if turn is not None:
        points = points @ np.asarray(turn).T
    return points + np.asarray(center, float), faces


def spun(axis, angle):
    c, s = math.cos(angle), math.sin(angle)
    return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis])


def lathe(line, sides, at=(0, 0, 0), axis='x', caps=(False, False)):
    angles = np.arange(sides) / sides * math.tau
    rows = []
    for along, radius in line:
        ring = np.stack([np.full(sides, along), np.cos(angles) * radius, np.sin(angles) * radius], axis=1)
        rows.append({'x': ring, 'z': ring[:, [1, 2, 0]], 'y': ring[:, [2, 0, 1]]}[axis])
    points, faces = rings(rows, caps=caps)
    return points + np.asarray(at, float), faces


def tube(path, radius, sides=6, up=(0, 1, 0), flat=1.0, caps=True):
    path = np.asarray(path, float)
    radius = np.broadcast_to(np.asarray(radius, float), len(path))
    rows = []
    for i, spot in enumerate(path):
        way = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
        way /= max(np.linalg.norm(way), 1e-9)
        side = np.cross(way, up)
        side /= max(np.linalg.norm(side), 1e-9)
        over = np.cross(side, way)
        angles = (np.arange(sides) + 0.5) / sides * math.tau
        rows.append(spot + np.outer(np.cos(angles) * radius[i], side) + np.outer(np.sin(angles) * radius[i] * flat, over))
    return rings(rows, caps=(caps, caps))


def hidden(heaps, blockers, lifts, reach=1.1, rays=40, ground=-0.02):
    points = np.concatenate([part['points'] for part in blockers])
    shift, faces = 0, []
    for part in blockers:
        faces.append(part['faces'] + shift)
        shift += len(part['points'])
    wide = 6.0
    points = np.concatenate([points, [[-wide, ground, -wide], [wide, ground, -wide], [wide, ground, wide], [-wide, ground, wide]]])
    faces = np.concatenate([*faces, [[shift, shift + 2, shift + 1], [shift, shift + 3, shift + 2]]])
    tree = BVHTree.FromPolygons(points.tolist(), faces.tolist())
    k = np.arange(rays) + 0.5
    high = np.sqrt(1 - k / rays)
    flat = np.sqrt(k / rays)
    turn = k * 2.39996323
    local = np.stack([np.cos(turn) * flat, np.sin(turn) * flat, high], axis=1)
    for part, lift in zip(heaps, lifts):
        keys, back = np.unique(np.round(np.column_stack([part['points'] * 500, part['normals'] * 8])).astype(int), axis=0, return_inverse=True)
        first = np.zeros(len(keys), int)
        first[back.reshape(-1)] = np.arange(len(part['points']))
        open_ = np.empty(len(keys))
        for j, i in enumerate(first):
            normal = part['normals'][i]
            side = np.cross(normal, (0, 1, 0) if abs(normal[1]) < 0.9 else (1, 0, 0))
            side /= max(np.linalg.norm(side), 1e-9)
            ways = local @ np.stack([side, np.cross(normal, side), normal])
            start = Vector(part['points'][i] + normal * lift)
            shut = 0.0
            for way in ways.tolist():
                _, _, _, away = tree.ray_cast(start, Vector(way), reach)
                if away is not None:
                    shut += 1 - (away / reach) ** 0.8
            open_[j] = 1 - shut / rays
        part['open'] = open_[back.reshape(-1)]
