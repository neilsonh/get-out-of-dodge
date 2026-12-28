import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import numpy as np

import pack
import sheet
from body import Body
from field import bump, noise, smoothstep

HERE = Path(__file__).parent
PEOPLE = HERE.parent / 'towns/shared/people'
OUT = HERE.parent / 'game/src/worn/belt.glb'
BONES = ('Pelvis', 'LThigh', 'RThigh', 'Spine')
WIDE, TALL = 512, 256
RING, STRAP, POUCH, INNER, METAL = (0.01, 0.2), (0.22, 0.33), (0.35, 0.86), (0.88, 0.93), (0.95, 0.99)
HIGH, LOW, HUNG = 83.6, 67.0, 81.5
SHAPE = (
    (0.6, -2.6, 7.6, 2.6), (1.6, -3.8, 7.8, 2.8), (2.7, -4.3, 7.9, 2.85), (4.2, -4.6, 7.9, 2.9), (6, -5.1, 7.9, 2.85), (8.2, -5.8, 7.9, 2.6), (10.2, -6.1, 7.9, 2.35),
    (12.2, -5.8, 7.9, 2.3), (14, -3.9, 8, 2.25), (16.2, -1.2, 8, 2.2), (19, 0.1, 8.05, 2.15), (22.4, 0.7, 8.05, 2.05), (23, 0.8, 7.95, 1.95),
)
LEATHER, BRASS = np.array([0.085, 0.045, 0.024]), np.array([0.62, 0.52, 0.32])


def unit(way):
    return way / (np.linalg.norm(way, axis=-1, keepdims=True) + 1e-20)


def girth(solid, middle, high, count, ease, tilt=0.0):
    turn = np.arange(count) / count * 2 * np.pi
    ways = np.stack([np.sin(turn), -np.cos(turn), 0 * turn], 1)
    far = np.zeros(count)
    for k, way in enumerate(ways):
        for lift in (-2, 0, 2):
            start = np.array([*middle, high + lift + tilt * way[1]])
            hit = solid.tree.ray_cast(tuple(start + way * 40), tuple(-way), 40)[3]
            far[k] = max(far[k], 0 if hit is None else 40 - hit)
    for _ in range(3):
        far = np.maximum(far, (np.roll(far, 1) + np.roll(far, -1)) / 2)
    for _ in range(4):
        far = (np.roll(far, 1) + 2 * far + np.roll(far, -1)) / 4
    return np.array([*middle, high]) + ways * (far + ease)[:, None] + np.stack([0 * turn, 0 * turn, tilt * ways[:, 1]], 1), ways


def woven(rows, page, closed=True):
    rows = np.asarray(rows)
    if closed:
        rows = np.concatenate([rows, rows[:, :1]], 1)
    long, wide = rows.shape[:2]
    i, k = np.meshgrid(np.arange(long - 1), np.arange(wide - 1), indexing='ij')
    at = lambda a, b: ((i + a) * wide + k + b).ravel()
    index = np.concatenate([np.stack([at(0, 0), at(0, 1), at(1, 1)], 1), np.stack([at(0, 0), at(1, 1), at(1, 0)], 1)])
    down = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(rows, axis=0), axis=2).mean(1))])
    flat = np.stack(np.meshgrid(np.linspace(0.004, 0.996, wide), page[0] + (page[1] - page[0]) * down / down[-1]), -1).reshape(-1, 2)
    return rows.reshape(-1, 3), index, flat, (long, wide)


def facings(spots, index, shape=None):
    a, b, c = (spots[index[:, k]] for k in range(3))
    out = np.zeros_like(spots)
    for k in range(3):
        np.add.at(out, index[:, k], np.cross(b - a, c - a))
    if shape:
        grid = out.reshape(*shape, 3)
        grid[:, 0] = grid[:, -1] = grid[:, 0] + grid[:, -1]
    return unit(out)


def block(middle, frame, size):
    corners = np.array([[a, b, c] for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)], float)
    spots, ways = [], []
    for axis in range(3):
        for sign in (-1, 1):
            spots += list(corners[corners[:, axis] == sign])
            ways += [np.eye(3)[axis] * sign] * 4
    spots, ways = np.array(spots), np.array(ways)
    index = np.concatenate([[[k, k + 1, k + 2], [k + 1, k + 3, k + 2]] for k in range(0, 24, 4)])
    turned = (np.cross(spots[index[:, 1]] - spots[index[:, 0]], spots[index[:, 2]] - spots[index[:, 0]]) * ways[index[:, 0]]).sum(1) < 0
    index[turned] = index[turned][:, ::-1]
    return middle + (spots * size) @ frame, ways @ frame, index


def main():
    pack.clear()
    body = Body(PEOPLE / 'player.fbx')
    middle = body.spots[body.faces].mean(1) * 100
    legs = body.faces[(middle[:, 2] < 112) & (np.abs(middle[:, 0]) < 24)]
    solid = sheet.Solid(body.spots * 100, legs)
    parts = []

    def held(spots):
        split = body.split(spots / 100, body.nearest(spots / 100)[0])
        out = np.zeros((len(spots), 4))
        for i, name in enumerate(body.names):
            goal = 1 if name in ('LThigh', 'LKnee', 'LCalf') else 2 if name in ('RThigh', 'RKnee', 'RCalf') else 3 if name.startswith('Spine') else 0
            out[:, goal] += split[:, i]
        return out

    line, ways = girth(solid, (0, -1.0), HIGH, 72, 0.25, -0.6)
    line = line + ways * 0.8 * np.clip(ways @ [0.8, 0.6, 0], 0, 1)[:, None] ** 5
    up = np.array([0, 0, 1])
    rows = [line + ways * out + up * high for out, high in ((-0.5, -1.95), (0.3, -1.95), (0.42, -1.75), (0.42, 1.75), (0.3, 1.95), (-0.5, 1.95))]
    points, index, flat, shape = woven(rows, RING)
    weights = np.array([held(np.array([solid.tree.find_nearest(tuple(spot))[0] for spot in row])) for row in rows])
    weights = (np.roll(weights, 1, 1) + 2 * weights + np.roll(weights, -1, 1)) / 4
    weights = np.concatenate([weights, weights[:, :1]], 1).reshape(-1, 4)
    parts.append((points, index, flat, weights, facings(points, index, shape), ways))

    front = line[0]
    pelvis = lambda count: np.tile([1.0, 0, 0, 0], (count, 1))
    for shift, high, size in ((-2.6, 0, (0.28, 0.24, 2.5)), (2.6, 0, (0.28, 0.24, 2.5)), (0, 2.3, (2.8, 0.24, 0.28)), (0, -2.3, (2.8, 0.24, 0.28)), (0.9, 0, (1.8, 0.16, 0.16))):
        points, facing, index = block(front + [shift, -0.75, high], np.eye(3), np.array(size))
        parts.append((points, index, np.tile([0.5, np.mean(METAL)], (24, 1)), pelvis(24), facing, None))

    girt = sum(len(part[1]) for part in parts)
    side = solid.tree.ray_cast((-40, 0.5, HUNG - 9), (1, 0, 0), 40)[0]
    down = unit(np.array([-0.03, -0.05, -1.0]))
    ahead = unit(np.array([0, -1.0, 0.05]) - down * (np.array([0, -1.0, 0.05]) @ down))
    across = np.cross(ahead, down)
    frame = np.stack([across, ahead, down])
    origin = np.array([side[0] - 3.3, -1.0, HUNG]) + ahead * -3.6
    rows = []
    turn = np.arange(28) / 28 * 2 * np.pi
    corner = lambda value: np.sign(value) * np.abs(value) ** 0.62
    for z, low, high, half in SHAPE:
        tilt = -1.6 * smoothstep(3, -1, z)
        loop = np.stack([half * corner(np.cos(turn)), (low + high) / 2 + (high - low) / 2 * corner(np.sin(turn)), z + tilt * np.sin(turn)], 1)
        rows.append(origin + loop @ frame)
    rows = np.array(rows)
    points, index, flat, shape = woven(rows, POUCH)
    thigh = lambda count: np.tile([0, 0, 1.0, 0], (count, 1))
    centre = rows.mean(1, keepdims=True)
    outward = lambda grid, middle: unit(grid - middle)
    parts.append((points, index, flat, thigh(len(points)), facings(points, index, shape), outward(rows, centre)))
    for ring, deep in ((0, 1), (-1, -1)):
        lip = np.array([rows[ring], rows[ring] - down * 0.12 * deep, rows[ring] + (centre[ring] - rows[ring]) * 0.07 - down * 0.08 * deep, rows[ring] + (centre[ring] - rows[ring]) * 0.09 + down * 3.0 * deep])
        points, index, flat, shape = woven(lip, INNER)
        facing = facings(points, index, shape)
        parts.append((points, index, flat, thigh(len(points)), facing, 'lip' if deep > 0 else 'end'))

    near = lambda at: line[np.linalg.norm(line - at, axis=1).argmin()]
    for shift in (1.4, 4.9):
        foot = origin + ahead * shift + across * 1.9 + down * 5
        top = near(foot) + [0, 0, 2.3]
        out = np.array([-1.0, 0, 0])
        path = np.array([foot, foot * [0, 1, 1] + [top[0] - 0.75, 0, -(foot[2] - HIGH) - 2.4], top + out * 0.75 - up * 1.0, top + out * 0.7, top - out * 0.4 + up * 0.1])
        rows = np.array([path + ahead * a + out * o for a, o in ((-1.1, 0), (-1.0, 0.18), (1.0, 0.18), (1.1, 0))])
        points, index, flat, _ = woven(rows, STRAP, False)
        share = np.clip((points[:, 2] - foot[2]) / (HIGH - 2 - foot[2]), 0, 1)
        weights = np.stack([share * 0.8, 0 * share, 1 - share * 0.8, 0 * share], 1)
        parts.append((points, index, flat, weights, facings(points, index), np.tile(out, (len(points), 1)).reshape(*rows.shape)))

    leg = legs[solid.spots[legs].mean(1)[:, 0] < -0.5]
    limb = sheet.Solid(solid.spots, leg)
    ring = limb.spots[np.unique(leg)]
    ring = ring[np.abs(ring[:, 2] - LOW) < 6]
    line, ways = girth(limb, tuple((ring.min(0) + ring.max(0))[:2] / 2), LOW, 40, 0.45)
    rows = [line + ways * out + up * high for out, high in ((-0.4, -1.1), (0.28, -1.05), (0.28, 1.05), (-0.4, 1.1))]
    points, index, flat, shape = woven(rows, STRAP)
    parts.append((points, index, flat, thigh(len(points)), facings(points, index, shape), ways))

    shift = np.cumsum([0] + [len(part[0]) for part in parts])
    tris, sides = [], []
    for part, at in zip(parts, shift):
        points, index, _, _, facing, wanted = part
        if isinstance(wanted, np.ndarray):
            grid = wanted.reshape(-1, 3)
            grid = grid if len(grid) == len(points) else np.tile(np.concatenate([wanted, wanted[:1]]), (len(points) // (len(wanted) + 1), 1)) if wanted.ndim == 2 else np.concatenate([wanted, wanted[:, :1]], 1).reshape(-1, 3)
            flip = (grid * facing).sum() < 0
        elif isinstance(wanted, str):
            half = len(points) // 4
            flip = (facing[half:half * 2] @ (down * (-1 if wanted == 'lip' else 1))).sum() < 0
        else:
            flip = False
        tris.append((index[:, ::-1] if flip else index) + at)
        sides.append(-facing if flip else facing)
    points, facing, index = np.concatenate([part[0] for part in parts]), np.concatenate(sides), np.concatenate(tris)
    page, weights = np.concatenate([part[2] for part in parts]), np.concatenate([part[3] for part in parts])

    v, u = np.meshgrid((np.arange(TALL) + 0.5) / TALL, (np.arange(WIDE) + 0.5) / WIDE, indexing='ij')
    long = np.where(v < RING[1] + 0.01, 110, np.where(v < STRAP[1] + 0.01, 55, 20))
    spots = np.stack([(u * long).ravel(), (v * np.where(v < STRAP[1] + 0.01, 22, 39)).ravel(), long.ravel()], 1)
    grain, worn = noise(spots, 2.6, 5).reshape(u.shape), noise(spots, 0.45, 8).reshape(u.shape)
    tone = 0.82 + 0.3 * (grain - 0.5) + 0.4 * (worn - 0.5)
    for (low, high), run, inset in ((RING, 130, 0.17), (STRAP, 60, 0.2), (POUCH, 40, 0.06)):
        own = (v >= low - 0.01) & (v <= high + 0.01)
        part = (v - low) / (high - low)
        edge = np.minimum(part, 1 - part)
        stitch = bump(edge - inset, 0.022 if low == POUCH[0] else 0.05) * smoothstep(0.25, 0.45, np.abs((u * run) % 1 - 0.5) * 2)
        tone[own] *= (1 - 0.45 * smoothstep(inset * 0.55, 0, edge) + 1.1 * stitch)[own]
    pouch = (v >= POUCH[0]) & (v <= POUCH[1])
    seam = np.abs(u - 0.75) * 40
    tone[pouch] *= (1 - 0.5 * bump(seam, 0.12) + 1.0 * bump(seam - 0.7, 0.12) * smoothstep(0.25, 0.45, np.abs((v * 60) % 1 - 0.5) * 2))[pouch]
    tone[(v > INNER[0] - 0.01) & (v < INNER[1] + 0.01)] *= 0.5
    color = LEATHER * tone[:, :, None]
    metal = v > METAL[0] - 0.01
    color[metal] = (BRASS * (0.85 + 0.3 * grain[:, :, None]))[metal]
    color = np.clip(color, 0, 1) ** (1 / 2.2)
    share = np.round(weights * 255).astype(int)
    share[:, 0] += 255 - share.sum(1)
    turned = lambda way: np.stack([way[..., 0], way[..., 2], -way[..., 1]], -1)
    rest = np.eye(4)
    rest[:3, :3], rest[:3, 3] = turned(frame).T, turned(origin)
    part = {'position': turned(points), 'normal': turned(facing), 'uv': np.stack([page[:, 0], 1 - page[:, 1]], 1), 'joints': np.where(share > 0, [0, 1, 2, 3], 0), 'weights': share, 'index': index.ravel()}
    sheet.ship(OUT, {'body': part}, {'color': sheet.webp('belt', color, 90)}, {'bones': list(BONES), 'girt': girt, 'rest': rest.T.ravel().round(5).tolist()})
    print(len(index), 'triangles', OUT.stat().st_size, 'bytes', origin, side)


if __name__ == '__main__':
    main()
