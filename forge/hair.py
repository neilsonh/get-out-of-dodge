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
TAIL = np.array([[0.1, 9.6, 160.8], [0.1, 11.7, 160.3], [0.2, 13.2, 158.0], [0.3, 13.9, 154.4], [0.3, 13.6, 150.2], [0.1, 12.7, 146.4], [-0.1, 12.2, 143.0]])
THICK = [0.9, 1.7, 2.45, 2.6, 2.3, 1.7, 0.7]
TILES = {'full': (0.004, 0.236, 230, 0.8), 'other': (0.244, 0.476, 210, 0.72), 'loose': (0.484, 0.676, 90, 0), 'fine': (0.684, 0.876, 64, 0), 'stray': (0.884, 0.956, 9, 0)}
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
        self.skin = self.at[~self.haired]
        self.hair = self.at[self.haired]
        self.rim = self.apart(self.hair, self.skin)

    def apart(self, spots, others):
        return np.array([np.sqrt(((others - spot) ** 2).sum(1).min()) for spot in spots])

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

    def card(self, path, facing, wide, tile, ends=(0, 1), round_=0.26, shade=1.0):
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
        self.add(np.concatenate(spots), np.concatenate(normals), np.concatenate(uv), np.concatenate(along), faces, np.tile(np.broadcast_to(shade, count), 2))

    def add(self, spots, normals, uv, along, faces, shade=None):
        a, b, c = (spots[faces[:, k]] for k in range(3))
        flat = np.cross(b - a, c - a)
        if (flat * normals[faces].mean(1)).sum() < 0:
            faces = faces[:, ::-1]
        self.parts.append((spots, normals, uv, along, np.ones(len(spots)) if shade is None else shade, faces))

    def joined(self):
        shift = np.cumsum([0] + [len(part[0]) for part in self.parts])
        held = [np.concatenate([part[k] for part in self.parts]) for k in range(5)]
        return *held, np.concatenate([part[5] + at for part, at in zip(self.parts, shift)])


def tube(sheaf, path, thick, sides, tile, repeat=1):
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
    sheaf.add(spots.reshape(-1, 3), ways.reshape(-1, 3), uv.reshape(-1, 2), np.repeat(ahead, count, 0), faces)


def grown(scalp):
    sheaf = Sheaf()
    hair, rim = scalp.hair, scalp.rim
    clear = np.linalg.norm(hair - KNOT, axis=1)
    ear = (np.abs(hair[:, 0]) > 7.2) & (hair[:, 1] > -5.2) & (hair[:, 1] < 2.4) & (hair[:, 2] < 170.5)
    edge = spaced(hair[(rim > 0.45) & (rim < 1.1) & (clear > 4) & ~ear], 1.1, 60)
    inner = spaced(hair[(rim > 2.2) & (clear > 4.5) & ~ear], 1.7, 110)

    def eared(path):
        return ((np.abs(path[:, 0]) > 7.4) & (path[:, 1] > -3.6) & (path[:, 1] < 2.3) & (path[:, 2] > 162.5) & (path[:, 2] < 170.4)).any()

    def laid(start, lift, long=99.0, count=11, soft=6, whole=False):
        path = scalp.walk(start, long, whole)
        if len(path) < 4 or eared(path):
            return None
        path, far = walked(smoothed(path, soft), count)
        path, facing = scalp.land(path, whole)
        share = np.linspace(0, 1, count)
        rise = 0.04 + lift * smoothstep(0, 0.22, share) + 0.25 * smoothstep(0.75, 1, share) * (long > 50)
        path = path + facing * rise[:, None]
        return smoothed(path, 1), unit(smoothed(facing, 2)), share, far

    for seeds, lifts, wide, tiles in ((edge, (0.1, 0.32), 1.95, ('full', 'other')), (inner, (0.22, 0.5), 2.1, ('full', 'other', 'loose'))):
        for start in seeds:
            made = laid(start, chance.uniform(*lifts))
            if made is None:
                continue
            path, facing, share, far = made
            end = smoothstep(1, 0, (np.linalg.norm(path - KNOT, axis=1) - 1.2) / 7)
            width = wide * chance.uniform(0.85, 1.2) * (0.75 + 0.25 * smoothstep(0, 0.2, share)) * (1 - 0.68 * end)
            root = 0.75 + 0.25 * smoothstep(0, 0.3, share)
            path[-1] = path[-1] * 0.4 + (KNOT + unit(path[-1] - KNOT) * 0.75) * 0.6
            sheaf.card(path, facing, width, tiles[chance.integers(len(tiles))], (0, min(1, 0.35 + far / 26)), shade=root if seeds is inner else 1)
    front = hair[(rim < 0.22) & (clear > 6) & ~ear]
    for start in spaced(front, 0.72, 84):
        near = scalp.skin[((scalp.skin - start) ** 2).sum(1).argmin()]
        made = laid(start + (near - start) * chance.uniform(0.2, 1.5), chance.uniform(0.05, 0.2), chance.uniform(3.2, 5.6), 5, 2, True)
        if made is None:
            continue
        path, facing, share, far = made
        sheaf.card(path, facing, chance.uniform(1.1, 1.7) * (1 - 0.3 * share), 'fine', (0, 0.42), 0.2)
    for start in spaced(hair[(rim > 0.3) & (clear > 8) & (hair[:, 2] > 168)], 3.2, 18):
        made = laid(start, chance.uniform(0.5, 0.95), chance.uniform(7, 14), 8, 4)
        if made is None:
            continue
        path, facing, share, far = made
        sheaf.card(path + facing * (0.25 * share ** 2)[:, None], facing, 0.9, 'stray', (0, 1), 0.1)

    line = walked(smoothed(np.stack([np.interp(np.linspace(0, 6, 61), np.arange(7), TAIL[:, k]) for k in range(3)], 1), 30), 61)[0]
    thick = smoothed(np.interp(np.linspace(0, 6, 61), np.arange(7), THICK)[:, None], 25)[:, 0]
    tube(sheaf, line[:55:6], thick[:55:6] * 0.8, 10, TILES['full'][:2], 2)
    ahead = unit(np.gradient(line, axis=0))
    across = unit(np.cross(ahead, [1.0, 0, 0]))
    over = np.cross(ahead, across)
    for i in range(46):
        turn = i * 2.39996 + chance.normal(0, 0.2)
        outer = 0.86 + 0.2 * chance.random()
        first, last = (0, chance.integers(48, 61)) if i % 3 else (chance.integers(8, 22), 60)
        at = np.linspace(first, last, 9)
        share = at / 60
        twist = turn + 0.5 * share + 0.25 * np.sin(share * 5 + i)
        pick = lambda held: np.stack([np.interp(at, np.arange(61), held[:, k]) for k in range(3)], 1)
        way = unit(pick(across) * np.cos(twist)[:, None] + pick(over) * np.sin(twist)[:, None])
        path = pick(line) + way * (np.interp(at, np.arange(61), thick) * outer)[:, None]
        path[-1] += [chance.normal(0, 0.35), chance.normal(0, 0.35), chance.uniform(-1.6, 0.2)]
        width = np.interp(at, np.arange(61), thick) * 0.85 * chance.uniform(0.8, 1.15) + 0.15
        sheaf.card(path, way, width, ('full', 'other', 'loose')[i % 3], (0.02 if first == 0 else 0.0, 1))
    out = unit(KNOT - np.array([0, 4, 163.0]))
    tube(sheaf, KNOT + out * np.array([-2.2, -1.3, -0.5, 0.3])[:, None], np.array([3.0, 2.5, 1.5, 0.7]), 12, TILES['full'][:2], 2)
    where = line[4:11:2]
    tube(sheaf, where, np.array([0.99, 1.16, 1.16, 1.0]), 14, SOLID, 5)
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
            if name == 'stray':
                start, end = chance.uniform(0, 0.2), chance.uniform(0.6, 1)
            pull = smoothstep(0, 1, v) * chance.uniform(0.1, 0.75)
            line = root + (lock - root) * pull + 0.012 * np.sin(v * chance.uniform(4, 13) + chance.random() * 6) + 0.05 * (chance.random() - 0.5) * v
            line = np.clip(line, 0.02, 0.98)
            line = a + line * (b - a)
            thin = chance.uniform(0.9, 1.7) * {'fine': 0.5, 'stray': 0.75}.get(name, 1)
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
    spots, normals, uv, along, shade, faces = grown(scalp)
    shut = sheet.Solid(spots, faces).shut(spots, unit(normals), 2.2, 24, 0.12) * shade
    turned = lambda held: np.stack([held[:, 0], held[:, 2], -held[:, 1]], 1)
    part = {'position': turned(spots), 'normal': turned(unit(normals)), 'tangent': np.c_[turned(unit(along)), shut * 2 - 1], 'uv': np.stack([uv[:, 0], 1 - uv[:, 1]], 1), 'index': faces.ravel()}
    sheet.ship(OUT, {'hair': part}, {'color': webp(*strands(), 82)}, {})
    print(round(time.time() - start), len(faces), 'triangles', len(spots), 'spots', OUT.stat().st_size, 'bytes', flush=True)


if __name__ == '__main__':
    main()
