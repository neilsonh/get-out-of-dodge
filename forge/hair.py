import sys
import tempfile
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import bpy
import numpy as np

import pack
import sheet
from body import Body
from field import noise, smoothstep

HERE = Path(__file__).parent
PEOPLE = HERE.parent / 'towns/shared/people'
OUT = HERE.parent / 'game/src/worn/hair.glb'
SIDE = 1024
KNOT = np.array([0.1, 10.0, 160.7])
BROW = np.array([0.0, -9.0, 164.0])
TAIL = np.array([[0.1, 9.6, 160.8], [0.1, 11.8, 160.2], [0.2, 13.6, 158.0], [0.3, 14.6, 154.4], [0.3, 15.2, 150.2], [0.1, 15.8, 146.4], [-0.1, 16.0, 143.0]])
TIE = (4.5, 9.5)
THICK = [0.9, 1.7, 2.45, 2.6, 2.3, 1.7, 0.7]
TILES = {'full': (0.004, 0.236, 230, 0.8), 'other': (0.244, 0.476, 210, 0.72), 'loose': (0.484, 0.676, 90, 0), 'fine': (0.684, 0.876, 64, 0), 'wisp': (0.884, 0.958, 7, 0)}
SOLID = (0.965, 0.996)
chance = np.random.default_rng(7)


def unit(way):
    return way / (np.linalg.norm(way, axis=-1, keepdims=True) + 1e-20)


def pixels(path):
    image = bpy.data.images.load(str(path))
    image.colorspace_settings.name = 'Non-Color'
    return pack.pixels(image)[:, :, :3]


def rounded(spots, faces, uv, strength=0.75):
    flat = np.cross(spots[faces[:, 1]] - spots[faces[:, 0]], spots[faces[:, 2]] - spots[faces[:, 0]])
    way = np.zeros_like(spots)
    for k in range(3):
        np.add.at(way, faces[:, k], flat)
    way = unit(way)
    ends, back = np.unique(np.sort(np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]]), 1), axis=0, return_inverse=True)
    a, b = spots[ends[:, 0]], spots[ends[:, 1]]
    middle = (a + b) / 2
    lift = lambda end: way[ends[:, end]] * ((middle - spots[ends[:, end]]) * way[ends[:, end]]).sum(1)[:, None] * strength / 2
    xy, yz, zx = back.reshape(3, -1) + len(spots)
    x, y, z = faces.T
    u, v, w = uv[:, 0], uv[:, 1], uv[:, 2]
    uv_, vw, wu = (u + v) / 2, (v + w) / 2, (w + u) / 2
    split = np.concatenate([np.stack(tri, 1) for tri in ((x, xy, zx), (xy, y, yz), (zx, yz, z), (xy, yz, zx))])
    page = np.concatenate([np.stack(tri, 1) for tri in ((u, uv_, wu), (uv_, v, vw), (wu, vw, w), (uv_, vw, wu))])
    return np.concatenate([spots, middle - lift(0) - lift(1)]), split, page


class Scalp:
    def __init__(self, body):
        spots = body.spots * 100
        kinds = pixels(PEOPLE / 'm017_head_detail.webp')
        middle = spots[body.faces].mean(1)
        head = (body.paint == np.bincount(body.paint[middle[:, 2] > 165]).argmax()) & (middle[:, 2] > 150) & (np.abs(middle[:, 1] + 10.4) + np.abs(middle[:, 2] - 168.6) > 0)
        page = body.uv.mean(1)
        head &= ~((page[:, 0] > 0.523) & (page[:, 1] < 0.36) & (middle[:, 1] > 7)) & ~((page[:, 1] < 0.45) & (page[:, 0] < 0.45))
        spots, faces, uv = rounded(spots, body.faces[head], body.uv[head])
        size = np.linalg.norm(np.cross(spots[faces[:, 1]] - spots[faces[:, 0]], spots[faces[:, 2]] - spots[faces[:, 0]]), axis=1)
        pick = chance.choice(len(faces), 60000, p=size / size.sum())
        a, b = chance.random((2, 60000))
        flip = a + b > 1
        a, b = np.where(flip, 1 - a, a), np.where(flip, 1 - b, b)
        share = np.stack([1 - a - b, a, b], 1)
        self.at = (spots[faces[pick]] * share[:, :, None]).sum(1)
        place = (uv[pick] * share[:, :, None]).sum(1)
        side = len(kinds)
        own = kinds[np.clip((place[:, 1] * side).astype(int), 0, side - 1), np.clip((place[:, 0] * side).astype(int), 0, side - 1)]
        self.haired = own[:, 2] > 0.5
        corner = kinds[np.clip((uv[:, :, 1] * side).astype(int), 0, side - 1), np.clip((uv[:, :, 0] * side).astype(int), 0, side - 1), 2]
        self.solid = sheet.Solid(spots, faces[corner.mean(1) > 0.3])
        self.whole = sheet.Solid(spots, faces)
        self.spots, self.faces, self.corner = spots, faces, corner
        self.skin = self.at[~self.haired]
        self.hair = self.at[self.haired]
        self.rim = self.apart(self.hair, self.skin)

    def apart(self, spots, others):
        return np.array([np.sqrt(((others - spot) ** 2).sum(1).min()) for spot in spots])

    def cap(self):
        used, faces = np.unique(self.faces[self.corner.max(1) > 0.3], return_inverse=True)
        faces = faces.reshape(-1, 3)
        spots = self.spots[used]
        rim = self.apart(spots, self.skin) - self.apart(spots, self.hair)
        ends = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
        ends = np.unique(np.sort(ends, 1), axis=0)
        rise = 0.05 + 0.42 * smoothstep(0.1, 3.2, rim)
        spots = spots + sheet.Solid(self.spots, self.faces).facing[used] * rise[:, None]
        for push in (0.5, -0.52) * 6:
            total, near = np.zeros_like(spots), np.zeros(len(spots))
            for one, other in (ends.T, ends.T[::-1]):
                np.add.at(total, one, spots[other])
                np.add.at(near, one, 1)
            spots = spots + (total / near[:, None] - spots) * (push * smoothstep(0.3, 1.5, rim))[:, None]
        pole = unit(KNOT - BROW)
        out = spots - (KNOT + BROW) / 2
        facing = sheet.Solid(spots, faces).facing
        facing *= np.sign((facing * out).sum(1).mean())
        along = pole - unit(out) * (unit(out) @ pole)[:, None]
        along = unit(along - facing * (along * facing).sum(1)[:, None])
        return spots, facing, faces, along, rim

    def land(self, spots, whole=False):
        near, facing, _, _ = (self.whole if whole else self.solid).nearest(spots)
        return near, facing

    def walk(self, start, long=99.0, whole=False, step=0.7):
        at = self.land(start[None], whole)[0][0]
        path, sway = [at], chance.normal(0, 0.05)
        way = None
        while len(path) * step < long and np.linalg.norm(at - KNOT) > 1.5 and len(path) < 70:
            facing = self.land(at[None], whole)[1][0]
            goal = KNOT + [0, 0, 22 * smoothstep(-2, -9, at[1])] - at
            goal = unit(goal - facing * (goal @ facing))
            side = np.cross(facing, goal)
            goal = unit(goal + side * sway * smoothstep(3, 8, np.linalg.norm(at - KNOT)))
            way = goal if way is None else unit(way * 0.55 + goal * 0.45)
            fresh = self.land((at + way * step)[None], whole)[0][0]
            if np.linalg.norm(fresh - at) < step * 0.2:
                break
            at = fresh
            path.append(at)
        return np.array(path)


def spaced(spots, gap, count, held=()):
    held = list(held)
    out = []
    for i in chance.permutation(len(spots)):
        if len(out) == count:
            break
        if not held or np.sqrt(((np.array(held) - spots[i]) ** 2).sum(1).min()) > gap:
            held.append(spots[i])
            out.append(spots[i])
    return np.array(out)


def walked(path, count):
    far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    at = np.linspace(0, far[-1], count)
    return np.stack([np.interp(at, far, path[:, k]) for k in range(3)], 1), far[-1]


def smoothed(path, rounds):
    for _ in range(rounds):
        path = path.copy()
        path[1:-1] = (path[:-2] + 2 * path[1:-1] + path[2:]) / 4
    return path


class Sheaf:
    def __init__(self):
        self.parts = []

    def card(self, path, facing, wide, tile, ends=(0, 1), round_=0.26, hang=0.0, shade=1.0):
        ahead = unit(np.gradient(path, axis=0))
        side = unit(np.cross(ahead, facing))
        wide = np.reshape(wide, (-1, 1))
        low, high = TILES[tile][:2]
        flip = chance.random() < 0.5
        spots, normals, uv, along = [], [], [], []
        for k in (0, 1):
            way = k * 2 - 1
            spots.append(path + side * wide * way / 2)
            normals.append(unit(facing + side * way * round_))
            uv.append(np.stack([np.full(len(path), high if (k == 1) != flip else low), np.linspace(*ends, len(path))], 1))
            along.append(ahead)
        count = len(path)
        i = np.arange(count - 1)
        faces = np.concatenate([np.stack([i, i + count, i + 1], 1), np.stack([i + 1, i + count, i + count + 1], 1)])
        self.add(np.concatenate(spots), np.concatenate(normals), np.concatenate(uv), np.concatenate(along), faces, hang=np.tile(np.broadcast_to(hang, count), 2), shade=shade)

    def add(self, spots, normals, uv, along, faces, rim=None, hang=0.0, shade=1.0):
        a, b, c = (spots[faces[:, k]] for k in range(3))
        flat = np.cross(b - a, c - a)
        if (flat * normals[faces].mean(1)).sum() < 0:
            faces = faces[:, ::-1]
        trait = np.ones((len(spots), 4))
        trait[:, 0] = rim is not None
        trait[:, 1] = 1 if rim is None else np.clip(rim / 4, 0, 1)
        trait[:, 2] = hang
        trait[:, 3] = shade
        self.parts.append((spots, normals, uv, along, trait, faces))

    def joined(self):
        shift = np.cumsum([0] + [len(part[0]) for part in self.parts])
        held = [np.concatenate([part[k] for part in self.parts]) for k in range(5)]
        return *held, np.concatenate([part[5] + at for part, at in zip(self.parts, shift)])


def tube(sheaf, path, thick, sides, tile, repeat=1, rim=None, hang=0.0):
    ahead = unit(np.gradient(path, axis=0))
    across = unit(np.cross(ahead, [1.0, 0, 0]))
    over = np.cross(ahead, across)
    turn = np.linspace(0, 2 * np.pi, sides + 1)
    ways = across[:, None] * np.cos(turn)[None, :, None] + over[:, None] * np.sin(turn)[None, :, None]
    spots = path[:, None] + ways * np.reshape(thick, (-1, 1, 1))
    low, high = tile
    u = low + (high - low) * np.abs((turn / (2 * np.pi) * repeat * 2) % 2 - 1)
    uv = np.stack(np.meshgrid(u, np.linspace(0.25, 0.8, len(path))), -1)
    count = sides + 1
    i, k = (held.ravel() for held in np.meshgrid(np.arange(len(path) - 1), np.arange(sides), indexing='ij'))
    a = i * count + k
    faces = np.concatenate([np.stack([a, a + 1, a + count], 1), np.stack([a + 1, a + count + 1, a + count], 1)])
    sheaf.add(spots.reshape(-1, 3), ways.reshape(-1, 3), uv.reshape(-1, 2), np.repeat(ahead, count, 0), faces, rim and np.full(len(path) * count, rim), np.repeat(np.broadcast_to(hang, len(path)), count))


def gathered(sheaf, spots, facing, faces, goal, ahead, sides=28):
    solid = sheet.Solid(spots, faces)
    pole = unit(KNOT - BROW)
    across = unit(np.cross(pole, [0.0, 0, 1]))
    over = np.cross(across, pole)
    turn = np.linspace(0, 2 * np.pi, sides + 1)
    ways = across * np.cos(turn)[:, None] + over * np.sin(turn)[:, None]
    base = solid.nearest(KNOT[None])[0][0]
    rings, normals = [], []
    for share in np.linspace(0, 1, 9):
        wide = 4.4 * (1 - share) + 0.9 * share
        near, way, _, _ = solid.nearest(base + ways * wide)
        end = goal + (ways - (ways @ ahead)[:, None] * ahead) * 0.95
        pull = share ** 2.4
        rings.append((near + way * 0.03) * (1 - pull) + end * pull)
        normals.append(way)
    rings.append(rings[-1] + ahead * 1.0)
    normals.append(way)
    rings = np.array(rings)
    down = np.gradient(rings, axis=0)
    around = np.gradient(rings, axis=1)
    around[:, 0] = around[:, -1] = (rings[:, 1] - rings[:, -2]) / 2
    face = unit(np.cross(around, down))
    normals = np.array(normals)
    face *= np.sign((face * normals)[:4].sum(-1).mean())
    blend = smoothstep(0, 0.8, np.linspace(0, 1.125, 10))[:, None, None]
    face = unit(normals * (1 - blend) + face * blend)
    count = sides + 1
    i, k = (held.ravel() for held in np.meshgrid(np.arange(9), np.arange(sides), indexing='ij'))
    a = i * count + k
    index = np.concatenate([np.stack([a, a + 1, a + count], 1), np.stack([a + 1, a + count + 1, a + count], 1)])
    rim = np.repeat(np.linspace(0, 1.125, 10) * 8, count)
    sheaf.add(rings.reshape(-1, 3), face.reshape(-1, 3), np.tile([np.mean(SOLID), 0.5], (len(rim), 1)), unit(down).reshape(-1, 3), index, rim)


def grown(scalp):
    sheaf = Sheaf()
    hair, rim = scalp.hair, scalp.rim
    clear = np.linalg.norm(hair - KNOT, axis=1)
    ear = (np.abs(hair[:, 0]) > 7.2) & (hair[:, 1] > -5.2) & (hair[:, 1] < 2.4) & (hair[:, 2] < 170.5)
    spots, facing, faces, along, deep = scalp.cap()
    solid = np.tile([np.mean(SOLID), 0.5], (len(spots), 1))
    sheaf.add(spots, facing, solid, along, faces, deep)

    def laid(start, lift, long, count, soft):
        path = scalp.walk(start, long, True)
        if len(path) < 4:
            return None
        path, far = walked(smoothed(path, soft), count)
        path, facing = scalp.land(path, True)
        share = np.linspace(0, 1, count)
        path = path + facing * (0.04 + lift * smoothstep(0, 0.22, share))[:, None]
        return smoothed(path, 1), unit(smoothed(facing, 2)), share

    front = hair[(rim < 0.22) & (clear > 6) & ~ear]
    for start in spaced(front, 0.62, 100):
        near = scalp.skin[((scalp.skin - start) ** 2).sum(1).argmin()]
        made = laid(start + (near - start) * chance.uniform(0.2, 2.1), chance.uniform(0.05, 0.2), chance.uniform(3.2, 5.6), 5, 2)
        if made is None:
            continue
        path, facing, share = made
        sheaf.card(path, facing, chance.uniform(1.1, 1.7) * (1 - 0.3 * share), 'fine', (0, 0.42), 0.2)

    line = walked(smoothed(np.stack([np.interp(np.linspace(0, 6, 61), np.arange(7), TAIL[:, k]) for k in range(3)], 1), 30), 61)[0]
    thick = smoothed(np.interp(np.linspace(0, 6, 61), np.arange(7), THICK)[:, None], 25)[:, 0]
    thick *= 0.6 + 0.4 * smoothstep(6, 17, np.arange(61))
    down = lambda at: np.clip((np.asarray(at) - TIE[1]) / (60 - TIE[1]), 0, 1)
    core = np.linspace(6, 47, 9)
    pick = lambda at, held: np.stack([np.interp(at, np.arange(61), held[:, k]) for k in range(3)], -1)
    tube(sheaf, pick(core, line), np.interp(core, np.arange(61), thick) * 0.8 * (1 - 0.75 * smoothstep(30, 47, core)), 10, TILES['full'][:2], 2, hang=down(core))
    ahead = unit(np.gradient(line, axis=0))
    across = unit(np.cross(ahead, [1.0, 0, 0]))
    over = np.cross(ahead, across)
    for i in range(46):
        turn = i * 2.39996 + chance.normal(0, 0.2)
        outer = 0.86 + 0.2 * chance.random()
        first, last = (7, chance.integers(48, 61)) if i % 3 else (chance.integers(8, 22), 60)
        at = np.linspace(first, last, 9)
        share = at / 60
        twist = turn + 0.5 * share + 0.25 * np.sin(share * 5 + i)
        way = unit(pick(at, across) * np.cos(twist)[:, None] + pick(at, over) * np.sin(twist)[:, None])
        path = pick(at, line) + way * (np.interp(at, np.arange(61), thick) * outer)[:, None]
        path[-1] += [chance.normal(0, 0.5), chance.normal(0, 0.5), chance.uniform(-2.6, 0.5)]
        width = np.interp(at, np.arange(61), thick) * 0.85 * chance.uniform(0.8, 1.15) + 0.15
        sheaf.card(path, way, width, ('loose', 'full', 'other')[i % 3], (0.1 if first == 7 else 0.0, 1), hang=down(at), shade=chance.uniform(0.45, 1))
    for i in range(16):
        turn = i * 2.39996 + chance.normal(0, 0.4)
        first, last = chance.uniform(8, 30), chance.uniform(42, 60)
        at = np.linspace(first, last, 7)
        share = np.linspace(0, 1, 7)
        way = unit(pick(at, across) * np.cos(turn + share * 0.7)[:, None] + pick(at, over) * np.sin(turn + share * 0.7)[:, None])
        off = np.interp(at, np.arange(61), thick) + chance.uniform(0.25, 1.1) * np.sin(share * np.pi * chance.uniform(0.6, 0.95))
        sheaf.card(pick(at, line) + way * off[:, None], way, chance.uniform(0.7, 1.4), 'wisp', hang=down(at))
    for start in spaced(hair[(rim > 0.1) & (clear > 5) & ~ear], 2.0, 44):
        made = laid(start, 0.42, chance.uniform(4, 9), 6, 2)
        if made is None:
            continue
        path, way, share = made
        side = np.cross(way, unit(np.gradient(path, axis=0)))
        lift = chance.uniform(0.12, 0.6) * np.sin(share * np.pi * chance.uniform(0.55, 1))
        sheaf.card(path + way * lift[:, None] + side * (chance.normal(0, 0.45) * share ** 2)[:, None], way, chance.uniform(0.6, 1.2), 'wisp')
    gathered(sheaf, spots, facing, faces, pick(TIE[0], line), pick(TIE[0], ahead))
    where = np.linspace(*TIE, 6)
    tube(sheaf, pick(where, line), np.array([0.85, 1.24, 1.4, 1.42, 1.34, 1.1]), 16, SOLID, 5)
    return sheaf.joined()


def strands():
    fine = 2
    wide, tall = SIDE * fine, SIDE
    tone, cover = np.full((tall, wide), 0.42), np.zeros((tall, wide))
    rows = np.arange(tall)
    v = (rows + 0.5) / tall
    for name, (low, high, count, base) in TILES.items():
        a, b = low * wide, high * wide
        if base:
            columns = np.arange(int(a), int(b))
            u = (columns - a) / (b - a)
            ragged = noise(np.stack([u * 60, 0 * u, 0 * u], 1), 1.0, 5) * 0.3
            ragged2 = noise(np.stack([u * 50, 0 * u + 9, 0 * u], 1), 1.0, 6) * 0.2
            side = np.minimum(u, 1 - u)
            fill = smoothstep(0.04 + ragged, 0.08 + ragged, v[:, None]) * smoothstep(1 - ragged2, 0.93 - ragged2, v[:, None]) * smoothstep(0.1, 0.17, side)
            cover[:, columns] = fill * base
            tone[:, columns] = 0.34
        locks = np.sort(chance.random(max(3, count // 14)))
        for i in range(count):
            root = chance.random()
            lock = locks[np.abs(locks - root).argmin()]
            start, end = chance.random() ** 1.3 * 0.22, 1 - chance.random() ** 1.5 * 0.3
            if name == 'fine':
                start, end = chance.random() * 0.14, chance.uniform(0.2, 0.42)
            pull = smoothstep(0, 1, v) * chance.uniform(0.1, 0.75)
            line = root + (lock - root) * pull + 0.012 * np.sin(v * chance.uniform(4, 13) + chance.random() * 6) + 0.05 * (chance.random() - 0.5) * v
            line = np.clip(line, 0.02, 0.98)
            line = a + line * (b - a)
            thin = chance.uniform(0.9, 1.7) * (0.5 if name in ('fine', 'wisp') else 1)
            body = smoothstep(start, start + 0.05, v) * smoothstep(end, end - 0.12, v)
            half = thin * fine * 0.62 * (0.35 + 0.65 * body)
            color = np.clip(chance.normal(0.62, 0.17), 0.25, 1) * (0.78 + 0.22 * smoothstep(0, 0.2, v))
            for k in range(-4, 5):
                column = np.floor(line).astype(int) + k
                off = np.abs(column + 0.5 - line)
                held = np.clip(half + 0.5 - off, 0, 1) * (body > 0.01) * np.minimum(1, body * 1.6)
                column = np.clip(column, 0, wide - 1)
                tone[rows, column] = tone[rows, column] * (1 - held) + color * (1 - 0.3 * (off / (half + 0.5)) ** 2) * held
                cover[rows, column] = np.maximum(cover[rows, column], held)
    band = slice(int(SOLID[0] * wide), wide)
    run = np.arange(wide)[band]
    tone[:, band] = 0.2 + 0.12 * (0.5 + 0.5 * np.cos(rows[:, None] * 0.35 + run * 0.4))
    cover[:, band] = 1
    halve = lambda held: held.reshape(tall, SIDE, fine).mean(2)
    solid = halve(cover)
    tone = halve(tone * (cover + 0.002)) / (solid + 0.002)
    return tone, solid


def flowing():
    wide, tall = 1024, 512
    run, down = np.arange(wide) / wide, (np.arange(tall) + 0.5) / tall
    bend = lambda t: t * t * (3 - 2 * t)

    def layer(across, long):
        held = chance.normal(0, 1, (long + 1, across))
        y, x = down * long, run * across
        a, b = np.floor(y).astype(int), np.floor(x).astype(int)
        t, u = bend(y - a)[:, None], bend(x - b)[None]
        pick = lambda j, i: held[np.minimum(j, long)][:, i % across]
        return (pick(a, b) * (1 - u) + pick(a, b + 1) * u) * (1 - t) + (pick(a + 1, b) * (1 - u) + pick(a + 1, b + 1) * u) * t

    drift = layer(6, 5) * 0.006 + layer(24, 7) * 0.0016
    height = sum(share * layer(across, long) for across, long, share in ((26, 2, 0.2), (80, 3, 0.35), (210, 4, 0.8), (512, 5, 0.9)))
    at = (run[None] + drift) % 1 * wide
    low = np.floor(at).astype(int)
    rows = np.arange(tall)[:, None]
    height = height[rows, low % wide] * (1 - at + low) + height[rows, (low + 1) % wide] * (at - low)
    return np.clip(0.55 + height / height.std() * 0.125, 0.08, 1)


def webp(tone, cover, quality):
    folder = Path(tempfile.mkdtemp())
    image = bpy.data.images.new('hair', SIDE, SIDE, alpha=True)
    image.colorspace_settings.name = 'Non-Color'
    image.alpha_mode = 'CHANNEL_PACKED'
    image.pixels.foreach_set(np.dstack([tone, tone, tone, cover]).astype(np.float32).ravel())
    settings = bpy.context.scene.render.image_settings
    settings.file_format, settings.quality, settings.color_mode = 'WEBP', quality, 'RGBA'
    image.filepath_raw, image.file_format = str(folder / 'image.webp'), 'WEBP'
    image.save(filepath=str(folder / 'image.webp'), quality=quality)
    data = (folder / 'image.webp').read_bytes()
    (folder / 'image.webp').unlink()
    folder.rmdir()
    return data


def main():
    start = time.time()
    pack.clear()
    scalp = Scalp(Body(PEOPLE / 'player.fbx'))
    print(round(time.time() - start), len(scalp.hair), 'scalp', flush=True)
    spots, normals, uv, along, trait, faces = grown(scalp)
    trait[:, 3] *= sheet.Solid(spots, faces).shut(spots, unit(normals), 2.2, 24, 0.3)
    turned = lambda held: np.stack([held[:, 0], held[:, 2], -held[:, 1]], 1)
    part = {'position': turned(spots), 'normal': turned(unit(normals)), 'tangent': np.c_[turned(unit(along)), np.ones(len(spots))], 'trait': trait, 'uv': np.stack([uv[:, 0], 1 - uv[:, 1]], 1), 'index': faces.ravel()}
    sheet.ship(OUT, {'hair': part}, {'color': webp(*strands(), 82), 'normal': sheet.webp('flowing', np.repeat(flowing()[:, :, None], 3, 2), 90)}, {})
    print(round(time.time() - start), len(faces), 'triangles', trait[:, 0].sum(), 'cap', len(spots), 'spots', OUT.stat().st_size, 'bytes', flush=True)


if __name__ == '__main__':
    main()
