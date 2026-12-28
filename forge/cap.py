import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import numpy as np

import pack
import sheet
from body import Body
from field import bump, smoothstep
from hair import Scalp

HERE = Path(__file__).parent
PEOPLE = HERE.parent / 'towns/shared/people'
OUT = Path(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv else HERE.parent / 'game/src/worn'
WIDE, TALL = 1024, 512
GORE = 39
PEAK = 35
LONG = 16
HALF = 5.6
APEX = np.array([0, 183.4, 0.2])
OPEN = 17.5
COLUMNS = [*range(0, 151, 10), 157, 180 - OPEN, 164.5, 168.5, 174, 180]
RINGS = [0, 0.07, 0.2, 0.36, 0.52, 0.68, 0.84]
SIDE = 62


def unit(way):
    return way / (np.linalg.norm(way, axis=-1, keepdims=True) + 1e-20)


def turned(spots):
    return np.stack([spots[..., 0], spots[..., 2], -spots[..., 1]], -1)


class Pile:
    def __init__(self):
        self.spots, self.uv, self.paint, self.faces, self.facing = [], [], [], [], []
        self.count = 0

    def add(self, spots, faces, uv, out, paint=(1, 1, 1, 1), weld=False):
        faces = np.asarray(faces)
        flat = np.cross(spots[faces[:, 1]] - spots[faces[:, 0]], spots[faces[:, 2]] - spots[faces[:, 0]])
        if (flat * out[faces].mean(1)).sum() < 0:
            faces, flat = faces[:, ::-1], -flat
        faces = faces[np.linalg.norm(flat, axis=1) > 1e-7]
        key = np.unique(np.round(spots, 4), axis=0, return_inverse=True)[1].ravel() if weld else np.arange(len(spots))
        flat = np.cross(spots[faces[:, 1]] - spots[faces[:, 0]], spots[faces[:, 2]] - spots[faces[:, 0]])
        total = np.zeros((key.max() + 1, 3))
        for k in range(3):
            np.add.at(total, key[faces[:, k]], flat)
        self.spots.append(spots)
        self.uv.append(uv)
        self.paint.append(np.broadcast_to(paint, (len(spots), 4)).astype(float))
        self.facing.append(unit(total)[key])
        self.faces.append(faces + self.count)
        self.count += len(spots)

    def grid(self, spots, uv, out, paint=(1, 1, 1, 1), loop=False):
        tall, wide = spots.shape[:2]
        at = np.arange(tall * wide).reshape(tall, wide)
        if loop:
            at = np.c_[at, at[:, :1]]
        a, b, c, d = at[:-1, :-1].ravel(), at[:-1, 1:].ravel(), at[1:, 1:].ravel(), at[1:, :-1].ravel()
        self.add(spots.reshape(-1, 3), np.r_[np.c_[a, b, c], np.c_[a, c, d]], uv.reshape(-1, 2), out.reshape(-1, 3), np.asarray(paint, float).reshape(-1, 4) if np.ndim(paint) > 1 else paint)

    def whole(self):
        return [np.concatenate(held) for held in (self.spots, self.uv, self.paint, self.facing, self.faces)]


def rim(angle):
    x, z = 10.15 * np.sin(angle), 0.4 + 11.7 * np.cos(angle)
    return np.stack([x, 170.7 + 0.25 * (z - 0.4), z], -1)


def crown(angle, share):
    foot = rim(angle)
    front = np.cos(angle)
    round_ = 0.7 - 0.12 * smoothstep(0.2, 1, front) + 0.08 * smoothstep(0, 1, -front)
    turn = share * np.pi / 2
    out = np.cos(turn) ** round_
    spots = APEX + (foot - APEX) * out[..., None]
    spots[..., 1] = foot[..., 1] + (APEX[1] - foot[..., 1]) * np.sin(turn) ** 0.96
    swell = 0.16 * np.abs(np.sin(3 * angle)) * np.cos(turn) * smoothstep(0, 0.2, share)
    return spots + unit((spots - APEX) * [1, 0, 1]) * swell[..., None]


def begun(angle):
    away = np.abs(np.abs(np.degrees(angle)) - 180)
    high = 4.1 * np.sqrt(np.clip(1 - (away / OPEN) ** 2, 0, 1))
    foot = rim(angle)[..., 1]
    return np.arcsin((high / (APEX[1] - foot)) ** (1 / 0.96)) * 2 / np.pi


def width(share):
    return HALF * np.sin(np.clip(share, 0, 1) * np.pi / 2)


def gore(share, side):
    return np.stack([(8 + share * LONG * GORE) / WIDE, (228 + side * width(share) * GORE) / TALL], -1)


def tape(along, over):
    return np.stack([(8 + np.clip(along, 0, 15.9) * GORE) / WIDE, (458 + np.clip(over, 0, 1.7) * 28) / TALL], -1)


def visor(spots):
    return np.stack([(660 + np.abs(spots[..., 0]) * PEAK) / WIDE, (8 + (spots[..., 2] - 5.4) * 34) / TALL], -1)


def edge(run):
    far = np.sin(np.abs(run) * np.pi / 2)
    corner = rim(np.radians(SIDE))
    x = (corner[0] + far * (1 - far)) * far
    z = corner[2] + (19.0 - corner[2]) * np.clip(1 - far ** 2.5, 0, 1) ** 0.62
    y = 172.7 + (corner[1] - 172.7) * far ** 2 - 5.2 * far ** 2 * (1 - far ** 2)
    return np.stack([np.sign(run) * x, y, z], -1)


def lifted(spots, hair, skin, least):
    shape = spots.shape
    for _ in range(5):
        flat = spots.reshape(-1, 3)
        push = np.zeros_like(flat)
        for solid, used in ((hair, np.ones(len(flat), bool)), (skin, flat[:, 2] > 4.5)):
            near, facing, _, _ = solid.nearest(flat)
            short = least - ((flat - near) * facing).sum(1)
            close = np.linalg.norm(flat - near, axis=1) < 3
            push = np.where((used & close & (short > np.linalg.norm(push, axis=1)))[:, None], facing * short[:, None], push)
        push = push.reshape(shape)
        around = [np.roll(push, way, 1) for way in (1, -1)] + [np.concatenate([push[:1], push[:-1]]), np.concatenate([push[1:], push[-1:]])]
        spots = spots + np.where(np.linalg.norm(push, axis=2, keepdims=True) > 0.02, push, sum(around) / 4 * 0.6)
    return spots


def capped(hair, skin):
    pile = Pile()
    angles = np.radians([*COLUMNS, *(-angle for angle in COLUMNS[-2:0:-1])])
    start = begun(angles)
    shares = start + (1 - start) * np.array(RINGS)[:, None]
    spots = lifted(crown(np.broadcast_to(angles, shares.shape), shares), hair, skin, 0.42)
    fine = np.linspace(0, 1, 60)
    arc = np.zeros((60, len(angles)))
    for i, angle in enumerate(angles):
        walk = crown(np.full(60, angle), fine)
        arc[1:, i] = np.cumsum(np.linalg.norm(np.diff(walk, axis=0), axis=1))
    far = np.stack([1 - np.interp(shares[:, i], fine, arc[:, i]) / arc[-1, i] for i in range(len(angles))], 1)
    degrees = np.degrees(angles) % 360
    pieces, faces, uv, count = [], [], [], 0
    for k in range(6):
        held = np.nonzero((degrees >= 60 * k - 1e-6) & (degrees <= 60 * k + 60 + 1e-6))[0]
        held = held[np.argsort(degrees[held])]
        side = (degrees[held] - 60 * k - 30) / 30
        if k == 5:
            held, side = np.r_[held, 0], np.r_[side, 1]
        across = len(held)
        grid = spots[:, held]
        pages = gore(far[:, held], np.broadcast_to(side, (len(RINGS), across)))
        tops = np.repeat(APEX[None], across - 1, 0)
        pieces += [grid.reshape(-1, 3), tops]
        uv += [pages.reshape(-1, 2), gore(np.zeros(across - 1), np.zeros(across - 1))]
        at = count + np.arange(grid.shape[0] * across).reshape(-1, across)
        a, b, c, d = at[:-1, :-1].ravel(), at[:-1, 1:].ravel(), at[1:, 1:].ravel(), at[1:, :-1].ravel()
        end = count + at.size
        faces += [np.c_[a, b, c], np.c_[a, c, d], np.c_[at[-1, :-1], at[-1, 1:], end + np.arange(across - 1)]]
        count = end + across - 1
    pieces, uv = np.concatenate(pieces), np.concatenate(uv)
    pile.add(pieces, np.concatenate(faces), uv, pieces - APEX * [1, 0.93, 1], weld=True)

    foot = spots[0]
    out = unit((foot - APEX) * [1, 0, 1])
    lip = np.stack([foot, foot - out * 0.16 - [0, 0.08, 0], foot - out * 0.34 + [0, 0.12, 0], foot - out * 0.5 + [0, 1.3, 0]])
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(foot, axis=0), axis=1))] % 15
    pile.grid(lip, tape(np.broadcast_to(run, (4, len(run))), np.array([0, 0.2, 0.6, 1.6])[:, None] * np.ones(len(run))), np.stack([out - [0, 1, 0], -out * 0.2 - [0, 1, 0], -out - [0, 0.4, 0], -out]), loop=True)

    arch = np.nonzero(np.abs(degrees - 180) <= OPEN + 0.01)[0]
    arch = arch[np.argsort(degrees[arch])]
    line, above = spots[0, arch], spots[1, arch]
    out = unit((line - APEX) * [1, 0, 1])
    inward = unit(np.array([0, 168.6, 0]) - line * [1, 1, 0])
    band = np.stack([line - inward * 0.5 + out * 0.03, line - inward * 0.42 + out * 0.1, line - inward * 0.02 + out * 0.1, line + inward * 0.05 - out * 0.1])
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    pile.grid(band, tape(np.broadcast_to(along, (4, len(along))), np.array([0, 0.15, 1.4, 1.7])[:, None] * np.ones(len(along))), np.stack([out - inward * 0.3, out, out, out + inward]))

    turn = np.radians(180 + np.linspace(-1, 1, 11) * (OPEN + 4))
    low = rim(turn)
    round_ = np.stack([np.interp(np.degrees(turn), degrees[:len(angles)][np.argsort(degrees)], spots[0, np.argsort(degrees), k]) for k in (0, 2)], -1)
    ways = unit(np.stack([low[:, 0], 0 * low[:, 0], low[:, 2]], -1))
    base = np.stack([round_[:, 0], low[:, 1], round_[:, 1]], -1)
    chord = np.sqrt(np.clip(1 - (np.linspace(-1, 1, 11)) ** 2, 0, 1))
    base = base + ways * (0.44 * np.sqrt(chord) - 0.22)[:, None]
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(base, axis=0), axis=1))]
    up = np.array([0, 1, 0])
    strap = np.stack([base - ways * 0.2 + up * 0.12, base + up * 0.12, base + up * 1.75, base - ways * 0.2 + up * 1.75])
    pile.grid(strap, tape(np.broadcast_to(along, (4, 11)), np.array([0, 0.05, 1.65, 1.7])[:, None] * np.ones(11)), np.stack([-up + ways * 0.2, ways - up * 0.4, ways + up * 0.4, up + ways * 0.2]))
    middle = np.array([-1.5, -0.35])
    mid = np.stack([np.interp(middle, base[:, 0][np.argsort(base[:, 0])], base[np.argsort(base[:, 0]), k]) for k in range(3)], -1)
    plate = np.stack([mid - up * 0.12, mid - up * 0.12 + ways[5] * 0.2, mid + up * 1.92 + ways[5] * 0.2, mid + up * 1.92])
    pile.grid(plate, np.full((4, 2, 2), 0.985), np.stack([np.repeat(way[None], 2, 0) for way in (ways[5] - up, ways[5] - up, ways[5] + up, ways[5] + up)]), (0.09, 0.09, 0.1, 1))

    run = np.linspace(-1, 1, 19)
    outer = edge(run)
    inner = np.stack([np.interp(np.radians(SIDE * run), np.r_[angles[len(COLUMNS):], angles[:len(COLUMNS)]], np.r_[spots[0, len(COLUMNS):, k], spots[0, :len(COLUMNS), k]]) for k in range(3)], -1)
    inner = inner - unit(inner * [1, 0, 1]) * 0.25 + [0, 0.12, 0]
    steps = np.array([0, 0.3, 0.62, 0.95])[:, None, None]
    top = inner + (outer - inner) * steps
    top[..., 1] += (0.35 * steps * (1 - steps) * 4)[..., 0]
    lid = np.concatenate([top, outer[None] - [0, 0.1, 0]])
    pile.grid(lid, visor(lid), np.broadcast_to([0, 1, 0.2], lid.shape))
    under = np.stack([outer - [0, 0.1, 0], *(top[k] - [0, 0.3, 0] for k in (3, 1, 0))])
    pile.grid(under, visor(under), np.broadcast_to([0, -1, 0], under.shape))

    turn = np.arange(10) * np.pi / 5
    ring = np.stack([np.cos(turn), 0 * turn, np.sin(turn)], -1)
    button = np.stack([APEX + ring * far + [0, high, 0] for far, high in ((0.72, -0.12), (0.62, 0.18), (0.3, 0.32), (0.001, 0.34))])
    pile.grid(button, gore(0.7 + button[..., 0] * 0.03, (button[..., 2] - APEX[2]) * 0.1), button - APEX + [0, 0.05, 0], loop=True)
    return pile


def stitched(off, along, step=0.32, wide=0.05):
    return bump(off, wide) * smoothstep(0.12, 0.3, np.abs(((along / step) % 1) - 0.5) * -1 + 0.5)


def rough(shape, cell, seed):
    chance = np.random.default_rng(seed)
    tall, wide = shape
    held = chance.normal(0, 1, (int(tall / cell) + 3, int(wide / cell) + 3))
    y, x = np.mgrid[0:tall, 0:wide] / cell
    a, b = y.astype(int), x.astype(int)
    t, u = (part * part * (3 - 2 * part) for part in (y - a, x - b))
    return (held[a, b] * (1 - u) + held[a, b + 1] * u) * (1 - t) + (held[a + 1, b] * (1 - u) + held[a + 1, b + 1] * u) * t


def cloth():
    y, x = np.mgrid[0:TALL, 0:WIDE] + 0.5
    shape = (TALL, WIDE)
    twill = np.sin((x + y) * 2 * np.pi / 4.6)
    fuzz = rough(shape, 1.6, 1)
    height = 0.0035 * twill + 0.004 * fuzz
    tone = 0.84 + 0.035 * twill + 0.03 * fuzz + 0.03 * rough(shape, 40, 2)

    share = (x - 8) / (LONG * GORE)
    side = (y - 228) / GORE
    off = width(share) - np.abs(side)
    along = share * LONG
    foot = LONG - along
    hole = np.hypot(along - 7.2, side)
    ripple = rough(shape, 14, 3)
    high = -0.09 * bump(off, 0.07) + 0.045 * bump(off - 0.34, 0.22) + 0.018 * ripple * bump(off - 0.2, 0.5) + 0.035 * rough(shape, 75, 4) + 0.016 * rough(shape, 32, 5)
    seams = [stitched(off - 0.3, along), stitched(foot - 0.45, side), stitched(foot - 1.0, side)]
    ring = bump(hole - 0.3, 0.09)
    high = high + 0.03 * sum(seams) + 0.05 * ring - 0.12 * smoothstep(0.24, 0.16, hole) - 0.025 * (bump(off - 0.3, 0.09) + bump(foot - 0.45, 0.09) + bump(foot - 1.0, 0.09))
    shade = -0.3 * bump(off, 0.08) - 0.09 * bump(off - 0.3, 0.1) + 0.13 * sum(seams) + 0.06 * bump(foot, 0.15) - 0.08 * bump(foot - 0.45, 0.1) - 0.08 * bump(foot - 1.0, 0.1) + 0.05 * ring * np.sin(np.arctan2(side, along - 7.2) * 22)
    part = (x < 645) & (y < 452)
    height += np.where(part, high, 0)
    tone = np.where(part, (tone + shade) * (1 - 0.86 * smoothstep(0.25, 0.17, hole)), tone)

    across, deep = (x - 660) / PEAK, (y - 8) / 34 + 5.4
    line = edge(np.linspace(0, 1, 260))[:, [0, 2]]
    part = x > 652
    spots = np.stack([across[part], deep[part]], -1)
    near = np.empty(len(spots))
    owner = np.empty(len(spots), int)
    for at in range(0, len(spots), 20000):
        gaps = np.hypot(spots[at:at + 20000, None, 0] - line[None, :, 0], spots[at:at + 20000, None, 1] - line[None, :, 1])
        owner[at:at + 20000], near[at:at + 20000] = gaps.argmin(1), gaps.min(1)
    run = np.r_[0, np.cumsum(np.hypot(*np.diff(line, axis=0).T))][owner]
    high, shade = np.zeros(len(spots)), 0.07 * bump(near, 0.14)
    for row in np.arange(6) * 0.95 + 0.5:
        sewn = stitched(near - row, run, wide=0.055)
        high += 0.03 * sewn - 0.035 * bump(near - row, 0.11)
        shade += 0.12 * sewn - 0.1 * bump(near - row, 0.11)
    height[part] += high + 0.02 * rough(shape, 60, 6)[part]
    tone[part] += shade

    part = (x < 645) & (y >= 452)
    along, over = (x - 8) / GORE, (y - 458) / 28
    sewn = stitched(over - 0.35, along) + stitched(over - 1.35, along)
    dent = bump(over - 0.35, 0.1) + bump(over - 1.35, 0.1)
    height += np.where(part, 0.03 * sewn - 0.03 * dent, 0)
    tone += np.where(part, 0.12 * sewn - 0.09 * dent, 0)
    slope = [np.gradient(height, axis=axis) * GORE for axis in (1, 0)]
    normal = unit(np.stack([-slope[0], -slope[1], np.ones(shape)], -1)) * 0.5 + 0.5
    tone = np.clip(tone, 0, 1).reshape(TALL // 2, 2, WIDE // 2, 2).mean((1, 3))
    return normal, tone


def bridged(points, ways, sizes, count=6):
    turn = (np.arange(count) + 0.5) * 2 * np.pi / count
    ahead = unit(np.gradient(points, axis=0))
    side = unit(np.cross(ways, ahead))
    over = np.cross(ahead, side)
    lump = lambda value: np.sign(value) * np.abs(value) ** 0.6
    return points[:, None] + side[:, None] * (lump(np.cos(turn))[None] * sizes[:, :1])[..., None] + over[:, None] * (lump(np.sin(turn))[None] * sizes[:, 1:])[..., None]


def spectacles(hair, skin):
    pile = Pile()
    dark = np.array([0.028, 0.018, 0.013, 1])
    bow = lambda x, y: 13.05 - 0.02 * x ** 2 - 0.06 * (170 - y)

    def shape(turn, grow, top=0.0):
        c, s = np.cos(turn), np.sin(turn)
        x, y = np.sign(c) * np.abs(c) ** 0.6 * 2.55, np.sign(s) * np.abs(s) ** 0.72 * 1.8
        x = x * (1 + 0.05 * y)
        y = y + 0.07 * x * (y > 0)
        far = np.stack([c, s * (1 + top * (s > 0))], -1)
        return np.stack([x + 3.35, y + 168.35], -1) + far * grow

    turn = np.arange(18) * 2 * np.pi / 18
    for side in (1, -1):
        put = lambda flat, lift: np.stack([flat[:, 0] * side, flat[:, 1], bow(flat[:, 0], flat[:, 1]) + lift], -1)
        ring = np.stack([put(shape(turn, 0.36, 0.45), -0.32), put(shape(turn, 0.36, 0.45), 0.04), put(shape(turn, 0.27, 0.45), 0.14), put(shape(turn, 0.06), 0.14), put(shape(turn, -0.02), 0.04), put(shape(turn, -0.02), -0.3)])
        middle = np.array([3.35 * side, 168.35, 0])
        way = unit(ring[0] * [1, 1, 0] - middle)
        ahead = np.array([0, 0, 1])
        pile.grid(ring, np.zeros((*ring.shape[:2], 2)), np.stack([way, way + ahead * 0.4, ahead + way * 0.4, ahead - way * 0.4, ahead * 0.4 - way, -way]), dark, loop=True)
        temple = np.array([[6.35, 169.95, bow(6.35, 170) - 0.12], [7.35, 170.0, bow(7.35, 170) - 0.55], [7.75, 169.95, 10.6], [8.2, 169.7, 7.6], [8.55, 169.4, 4.4], [8.75, 169.1, 1.2], [8.8, 168.8, -1.6], [8.7, 167.8, -3.6], [8.55, 166.4, -4.6]]) * [side, 1, 1]
        for _ in range(3):
            for solid, least in ((skin, 0.2), (hair, 0.12)):
                near, facing, _, _ = solid.nearest(temple[2:5])
                close = np.linalg.norm(temple[2:5] - near, axis=1) < 1.5
                temple[2:5, 0] += side * close * np.clip(least - ((temple[2:5] - near) * facing).sum(1), 0, 1.5)
        sizes = np.array([[0.2, 0.36], [0.2, 0.36], [0.15, 0.33], [0.13, 0.28], [0.12, 0.25], [0.12, 0.24], [0.13, 0.26], [0.13, 0.28], [0.1, 0.18]])
        tube = bridged(temple, np.array([[0, 1.0, 0]] * 7 + [[0, 0.7, 0.7]] * 2), sizes)
        pile.grid(tube, np.zeros((*tube.shape[:2], 2)), tube - temple[:, None], dark, loop=True)
    x = np.linspace(-0.95, 0.95, 5)
    y = 169.2 + 0.2 * (1 - (x / 0.95) ** 2)
    line = np.stack([x, y, bow(x, y)], -1)
    tube = bridged(line, np.array([[0, 1.0, 0]] * 5), np.stack([np.full(5, 0.16), 0.3 + 0.1 * (x / 0.95) ** 2], -1))
    pile.grid(tube, np.zeros((*tube.shape[:2], 2)), tube - line[:, None], dark, loop=True)
    for side in (1, -1):
        rows = []
        for far in (1, 0.5, 0.001):
            flat = np.array([3.35, 168.35]) + (shape(turn, 0.03) - [3.35, 168.35]) * far
            rows.append(np.stack([flat[:, 0] * side, flat[:, 1], bow(flat[:, 0], flat[:, 1]) - 0.06 + 0.16 * (1 - far ** 2)], -1))
        rows = np.stack(rows)
        low = smoothstep(170, 166.4, rows[..., 1])[..., None]
        paint = np.concatenate([np.array([0.012, 0.012, 0.014]) + low * [0.022, 0.017, 0.012], 0.985 - 0.09 * low], -1)
        pile.grid(rows, np.zeros((*rows.shape[:2], 2)), np.broadcast_to([0, 0, 1.0], rows.shape), paint, loop=True)
    return pile


def shipped(name, pile, pictures, shade=None):
    spots, uv, paint, facing, faces = pile.whole()
    if shade:
        paint[:, :3] *= shade(spots, facing, faces)[:, None]
    part = {'position': spots, 'normal': facing, 'uv': np.stack([uv[:, 0], 1 - uv[:, 1]], 1), 'trait': np.clip(paint, 0, 1), 'index': faces.ravel()}
    sheet.ship(OUT / f'{name}.glb', {name: part}, pictures, {})
    print(name, len(faces), 'triangles', len(spots), 'spots', spots.min(0).round(1), spots.max(0).round(1), (OUT / f'{name}.glb').stat().st_size, 'bytes', flush=True)


def main():
    start = time.time()
    pack.clear()
    scalp = Scalp(Body(PEOPLE / 'player.fbx'))
    held, _, faces, _, _ = scalp.cap()
    held = turned(held)
    hair, skin = sheet.Solid(held, faces), sheet.Solid(turned(scalp.spots), scalp.faces)
    print(round(time.time() - start), 'head', flush=True)

    def shade(spots, facing, own):
        whole = sheet.Solid(np.concatenate([spots, held, skin.spots]), np.concatenate([own, faces + len(spots), skin.faces + len(spots) + len(held)]))
        return 0.35 + 0.65 * whole.shut(spots + facing * 0.05, facing, 3.5, 40)

    normal, tone = cloth()
    shipped('cap', capped(hair, skin), {'color': sheet.webp('tone', np.repeat(tone[:, :, None], 3, 2), 88), 'normal': sheet.webp('normal', normal, 92)}, shade)
    shipped('shades', spectacles(hair, skin), {})
    print(round(time.time() - start), 'done', flush=True)


if __name__ == '__main__':
    main()
