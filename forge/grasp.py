import json
import struct
from pathlib import Path

import numpy as np
import torch
from scipy import ndimage

HERE = Path(__file__).parent
FORGED = HERE.parent / 'game/src/arsenal/forged'
CELL = 0.0015
MARGIN = 0.012
JOINTS = ('', '1', '2')
SLIM = (0.9, 0.9)
KINDS = {5120: np.int8, 5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
SIZES = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def opened(path):
    data = Path(path).read_bytes()
    size = struct.unpack('<I', data[12:16])[0]
    sheet = json.loads(data[20:20 + size])
    return sheet, data[28 + size:]


def column(sheet, blob, number):
    spec = sheet['accessors'][number]
    view = sheet['bufferViews'][spec['bufferView']]
    kind, wide = KINDS[spec['componentType']], SIZES[spec['type']]
    start = view.get('byteOffset', 0) + spec.get('byteOffset', 0)
    step = view.get('byteStride') or wide * np.dtype(kind).itemsize
    rows = np.ndarray((spec['count'], wide), kind, blob, start, (step, np.dtype(kind).itemsize))
    return rows.copy()


def parts(name):
    sheet, blob = opened(FORGED / f'{name}.glb')
    found, marks = {}, {}
    for node in sheet['nodes']:
        shift = np.array(node.get('translation', [0, 0, 0]))
        marks[node['name']] = shift
        if 'mesh' not in node:
            continue
        for piece in sheet['meshes'][node['mesh']]['primitives']:
            spots = column(sheet, blob, piece['attributes']['POSITION']).astype(float) + shift
            found.setdefault(node['name'], []).append(spots[column(sheet, blob, piece['indices']).ravel().astype(int)].reshape(-1, 3, 3))
    return {key: np.concatenate(rows) for key, rows in found.items()}, marks


def sprinkled(faces, step):
    a, b, c = faces[:, 0], faces[:, 1], faces[:, 2]
    long = np.max([np.linalg.norm(b - a, axis=1), np.linalg.norm(c - b, axis=1), np.linalg.norm(a - c, axis=1)], 0)
    normal = np.cross(b - a, c - a)
    area = np.linalg.norm(normal, axis=1)
    normal = normal / np.maximum(area, 1e-15)[:, None]
    rows = np.maximum(1, np.ceil(long / step)).astype(int)
    out, facing = [], []
    for count in np.unique(rows):
        pick = (rows == count) & (area > 1e-12)
        if not pick.any():
            continue
        u, v = np.meshgrid(np.arange(count + 1), np.arange(count + 1), indexing='ij')
        keep = u + v <= count
        u, v = u[keep] / count, v[keep] / count
        spots = a[pick, None] + (b - a)[pick, None] * u[None, :, None] + (c - a)[pick, None] * v[None, :, None]
        out.append(spots.reshape(-1, 3))
        facing.append(np.repeat(normal[pick], len(u), 0))
    return np.concatenate(out), np.concatenate(facing)


class Solid:
    def __init__(self, faces, low, high):
        low, high = np.asarray(low, float), np.asarray(high, float)
        near = (faces.max(1) > low - MARGIN).all(1) & (faces.min(1) < high + MARGIN).all(1)
        spots, facing = sprinkled(faces[near], CELL * 0.6)
        inside = ((spots > low) & (spots < high)).all(1)
        spots, facing = spots[inside], facing[inside]
        shape = np.ceil((high - low) / CELL).astype(int) + 1
        cell = np.round((spots - low) / CELL).astype(int)
        flat = np.ravel_multi_index(cell.T, shape)
        off = np.linalg.norm((spots - low) / CELL - cell, axis=1)
        order = np.lexsort((off, flat))
        first = order[np.unique(flat[order], return_index=True)[1]]
        held = np.full(shape, -1)
        held.ravel()[flat[first]] = first
        wall = held >= 0
        nearest = ndimage.distance_transform_edt(~wall, return_distances=False, return_indices=True)
        grid = np.stack(np.meshgrid(*[np.arange(n) for n in shape], indexing='ij'), -1) * CELL + low
        best = np.full(shape, np.inf)
        owner = np.zeros(shape, int)
        for shift in np.stack(np.meshgrid(*[[-1, 0, 1]] * 3, indexing='ij'), -1).reshape(-1, 3):
            at = [np.clip(nearest[k] + shift[k], 0, shape[k] - 1) for k in range(3)]
            one = held[tuple(at)]
            far = np.where(one >= 0, np.linalg.norm(grid - spots[one], axis=-1), np.inf)
            closer = far < best
            best[closer], owner[closer] = far[closer], one[closer]
        behind = ((grid - spots[owner]) * facing[owner]).sum(-1) < -0.5 * best
        label, count = ndimage.label(~wall)
        edge = np.zeros(count + 1, bool)
        for axis in range(3):
            for end in (0, -1):
                edge[np.unique(label.take(end, axis))] = True
        edge[0] = False
        shut = (label > 0) & ~edge[label]
        walls = sum((np.flip(np.maximum.accumulate(np.flip(wall, axis), axis), axis) if way else np.maximum.accumulate(wall, axis)).astype(int) for axis in range(3) for way in (0, 1))
        within = shut | (behind & ((walls >= 5) | (best < CELL)))
        label, count = ndimage.label(~within)
        edge = np.zeros(count + 1, bool)
        for axis in range(3):
            for end in (0, -1):
                edge[np.unique(label.take(end, axis))] = True
        within |= ~edge[label]
        self.low, self.shape = torch.tensor(low, dtype=torch.float32), torch.tensor(shape - 1, dtype=torch.float32)
        self.field = torch.tensor(np.where(within, -best, best), dtype=torch.float32)[None, None]

    def far(self, spots):
        at = (spots - self.low) / CELL / self.shape * 2 - 1
        inside = at.clamp(-1, 1)
        flat = inside.reshape(1, 1, 1, -1, 3).flip(-1)
        value = torch.nn.functional.grid_sample(self.field, flat, align_corners=True).reshape(spots.shape[:-1])
        return value + ((at - inside) * self.shape * CELL / 2).norm(dim=-1)


def turned(axis, angle):
    half = angle / 2
    zero = torch.zeros_like(half)
    row = [torch.cos(half), zero, zero, zero]
    row[axis + 1] = torch.sin(half)
    return torch.stack(row, -1)


def times(a, b):
    w, x, y, z = a.unbind(-1)
    p, q, r, s = b.unbind(-1)
    return torch.stack([w * p - x * q - y * r - z * s, w * q + x * p + y * s - z * r, w * r - x * s + y * p + z * q, w * s + x * r - y * q + z * p], -1)


def spun(q):
    w, x, y, z = torch.nn.functional.normalize(q, dim=-1).unbind(-1)
    return torch.stack([1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)], -1).reshape(*q.shape[:-1], 3, 3)


def quaternion(turn):
    from scipy.spatial.transform import Rotation
    x, y, z, w = Rotation.from_matrix(turn).as_quat()
    return np.array([w, x, y, z])


class Hand:
    def __init__(self, rig, side):
        self.side, self.flip = side, 1 if side == 'L' else -1
        names = rig['names']
        keep = [i for i, name in enumerate(names) if name.startswith(side)]
        position, normal = (np.array(rig[key]).reshape(-1, 3) for key in ('position', 'normal'))
        which, weight = np.array(rig['skinIndex']).reshape(-1, 4), np.array(rig['skinWeight']).reshape(-1, 4)
        whole = np.zeros((len(position), len(names)), np.float32)
        for k in range(4):
            np.add.at(whole, (np.arange(len(position)), which[:, k]), weight[:, k])
        mine = whole[:, keep].sum(1) > 0.5
        self.mine = np.nonzero(mine)[0]
        self.names = [names[i][1:] for i in keep]
        self.weight = whole[mine][:, keep]
        inverse = [np.array(rig['inverses'][i]).reshape(4, 4).T for i in keep]
        self.home = [np.linalg.inv(one) for one in inverse]
        root = inverse[self.names.index('Hand')]
        self.bind = (np.c_[position[mine], np.ones(mine.sum())] @ root.T)[:, :3]
        self.facing = normal[mine] @ np.linalg.inv(root[:3, :3])
        self.facing /= np.linalg.norm(self.facing, axis=1, keepdims=True)
        own = np.full(len(position), -1)
        own[mine] = np.arange(mine.sum())
        faces = own[np.array(rig['index']).reshape(-1, 3)]
        self.faces = faces[(faces >= 0).all(1)]
        self.uv = np.array(rig['uv']).reshape(-1, 2)[mine]
        self.into = {name: torch.tensor(np.linalg.inv(root @ np.linalg.inv(inverse[i])), dtype=torch.float32) for i, name in enumerate(self.names)}
        self.at, self.rest, self.bound = [], [], []
        for digit in range(5):
            above = 'Hand'
            for joint in JOINTS:
                name = f'Finger{digit}{joint}'
                spec = rig['rest'][side + name]
                self.at.append([value * (SLIM[0] if name == 'Finger02' else 1) for value in spec['at']])
                x, y, z, w = spec['turn']
                self.rest.append([w, x, y, z])
                local = inverse[self.names.index(above)] @ self.home[self.names.index(name)]
                self.bound.append(quaternion(local[:3, :3] / np.cbrt(np.linalg.det(local[:3, :3]))))
                above = name
        self.at, self.rest, self.bound = (torch.tensor(np.array(rows), dtype=torch.float32) for rows in (self.at, self.rest, self.bound))
        self.sort()

    def sort(self):
        fixed = self.weight[:, [self.names.index(name) for name in ('Twist1', 'Twist2')]].sum(1)
        self.skin = fixed < 0.35
        self.pads = {}
        spots = np.c_[self.bind, np.ones(len(self.bind))]
        for digit in range(5):
            for joint, tail in enumerate(JOINTS):
                name = f'Finger{digit}{tail}'
                local = spots @ self.into[name].numpy().T
                normal = self.facing @ self.into[name].numpy()[:3, :3].T
                share = self.weight[:, self.names.index(name)] + self.weight[:, self.names.index(name + 'Mid')]
                long = 2.5 if joint == 2 else float(self.at[digit * 3 + joint + 1][0])
                low, high = (0.25, 0.75) if joint < 2 else (0.25, 0.8)
                pick = (share > 0.5) & (normal[:, 1] > 0.8) & (local[:, 0] > long * low) & (local[:, 0] < long * high)
                self.pads[(digit, joint)] = np.nonzero(pick)[0]
        x, y, z = self.bind.T
        z = z * self.flip
        palmar = (self.facing[:, 1] > 0.6) & self.skin & (self.weight[:, self.names.index('Hand')] > 0.4)
        self.pads['mounts'] = np.nonzero(palmar & (x > 6.6) & (x < 10.2) & (z > -2.8) & (z < 3.6))[0]
        self.pads['middle'] = np.nonzero(palmar & (x > 3.8) & (x < 6.6) & (z > -1.2) & (z < 2.2))[0]
        self.pads['heel'] = np.nonzero(palmar & (x > 0.8) & (x < 5.6) & (z > 1.6))[0]
        self.pads['ball'] = np.nonzero(palmar & (x > 0.8) & (x < 5.0) & (z < -1.2))[0]
        self.pads['web'] = np.nonzero(self.skin & (x > 4.6) & (x < 7.6) & (z < -2.6) & (self.facing[:, 2] * self.flip < -0.3))[0]

        for k in range(6):
            joint, half = divmod(k, 2)
            name = f'Finger0{JOINTS[joint]}'
            local = spots @ self.into[name].numpy().T
            share = self.weight[:, self.names.index(name)] + self.weight[:, self.names.index(name + 'Mid')]
            long = TIPS[0] if joint == 2 else float(self.at[joint + 1][0])
            self.pads[f'thumb{k}'] = np.nonzero((share > 0.5) & (local[:, 0] > long * half / 2) & (local[:, 0] < long * (half + 1) / 2))[0]

    def digits(self, angles):
        bend, spread, roll = angles[..., 0], angles[..., 1], angles[..., 2]
        return times(times(times(self.rest.expand(*angles.shape[:-1], 4), turned(2, bend)), turned(1, spread)), turned(0, roll))

    def bones(self, angles):
        many = angles.shape[0]
        turn = self.digits(angles)
        sign = (turn * self.bound).sum(-1, keepdim=True).sign()
        half = turn * sign + self.bound
        full, mid = spun(turn), spun(half)
        slim = torch.diag(torch.tensor([*SLIM, SLIM[1], 1.0]))
        out = {name: torch.eye(4).expand(many, 4, 4) for name in ('Hand',)}
        row = torch.tensor([0.0, 0, 0, 1]).expand(many, 1, 4)
        for digit in range(5):
            above = out['Hand']
            for joint, tail in enumerate(JOINTS):
                k = digit * 3 + joint
                at = self.at[k].expand(many, 3)[..., None]
                name = f'Finger{digit}{tail}'
                out[name + 'Mid'] = above @ torch.cat([torch.cat([mid[:, k], at], -1), row], 1)
                above = out[name] = above @ torch.cat([torch.cat([full[:, k], at], -1), row], 1)
        for name in ('Finger01', 'Finger01Mid', 'Finger02', 'Finger02Mid'):
            out[name] = out[name] @ slim
        return out

    def posed(self, angles, pick, fore=None):
        bones = self.bones(angles)
        for name in ('Twist1', 'Twist2'):
            home = torch.linalg.inv(self.into[name])
            bones[name] = (home if fore is None else fore[0] @ home).expand(len(angles), 4, 4)
        stack = torch.stack([bones[name] @ self.into[name] for name in self.names], 1)
        weight = torch.tensor(self.weight[pick])
        spots = torch.tensor(np.c_[self.bind[pick], np.ones(len(pick))], dtype=torch.float32)
        blend = torch.einsum('vb,nbij->nvij', weight, stack)
        return torch.einsum('nvij,vj->nvi', blend, spots)[..., :3] / 100, bones


LEAST = torch.tensor([[-0.6, -0.55, -0.5], [-0.2, 0, 0], [-0.35, 0, 0]] + [[-0.45, -0.22, 0], [-0.25, 0, 0], [-0.25, 0, 0]] * 4)
MOST = torch.tensor([[0.6, 0.55, 0.5], [0.75, 0, 0], [0.95, 0, 0]] + [[1.25, 0.22, 0], [1.6, 0, 0], [0.95, 0, 0]] * 4)
FREE = torch.tensor([[1.0, 1, 1], [1, 0, 0], [1, 0, 0]] + [[1.0, 1, 0], [1, 0, 0], [1, 0, 0]] * 4)
GIRTHS = ((1.05, 0.88, 0.81), (0.95, 0.86, 0.8), (0.97, 0.88, 0.82), (0.92, 0.83, 0.77), (0.82, 0.74, 0.68))
TIPS = (2.07, 1.9, 2.0, 1.9, 1.6)


def unit(way):
    return np.asarray(way, float) / np.linalg.norm(way)


def frame(along, across):
    x = unit(along)
    z = unit(np.cross(x, across))
    return np.stack([x, np.cross(z, x), z], 1)


def facing(hand, along, across):
    first, middle, last = (hand.at[k * 3].numpy() for k in (1, 2, 4))
    return frame(along, across) @ frame(middle, first - last).T


def rodrigues(way):
    angle = (way * way).sum(-1, keepdim=True).add(1e-12).sqrt()
    x, y, z = (way / angle).unbind(-1)
    zero = torch.zeros_like(x)
    cross = torch.stack([zero, -z, y, z, zero, -x, -y, x, zero], -1).reshape(-1, 3, 3)
    angle = angle[..., None]
    return torch.eye(3) + torch.sin(angle) * cross + (1 - torch.cos(angle)) * cross @ cross


STRIPS = [f'thumb{k}' for k in range(6)]
PADS = {'mounts': 1.0, 'middle': 0.5, 'heel': 0.6, 'ball': 0.6, 'web': 0.0, **dict.fromkeys(STRIPS, 0.0)}
SPREAD = {0: (0.0, 0.5, 1.2), 1: (0.5, 0.8, 1.3), 2: (0.5, 0.8, 1.3), 3: (0.5, 0.8, 1.3), 4: (0.4, 0.7, 1.2)}


class Fit:
    def __init__(self, hand, solid, spec, count=24, seed=1, only=None, pose=None):
        self.hand, self.solid, self.spec, self.only = hand, solid, spec, only
        maker = torch.Generator().manual_seed(seed)
        turn = facing(hand, spec['along'], spec['across'])
        self.turn = torch.tensor(turn, dtype=torch.float32)
        if pose is not None:
            self.turn = torch.tensor(pose['turn'], dtype=torch.float32)
        middle = hand.at[6].numpy()
        self.palm = torch.tensor(unit(middle) * 0.08, dtype=torch.float32)
        self.centre = torch.tensor(np.array(spec['palm']) / 1000, dtype=torch.float32)
        if pose is not None:
            self.centre = torch.tensor(pose['at'] + pose['turn'] @ (unit(middle) * 0.08), dtype=torch.float32)
        loose = 0 if only else spec.get('loose', 1.0)
        noise = torch.randn(count, 6, generator=maker) * torch.tensor([0.008, 0.008, 0.008, 0.14, 0.14, 0.14]) * loose
        noise[0] = 0
        self.shift, self.lean = noise[:, :3].clone().requires_grad_(), noise[:, 3:].clone().requires_grad_()
        start = torch.tensor(spec.get('digits', [[0, 0, 0], [0.1, 0, 0], [0.1, 0, 0]] + [[0.3, 0, 0], [0.4, 0, 0], [0.2, 0, 0]] * 4), dtype=torch.float32)
        jitter = torch.randn(count, 15, 3, generator=maker) * 0.15
        jitter[:, :3] *= 2.5
        jitter[0] = 0
        if only:
            start = torch.tensor(pose['digits'], dtype=torch.float32)
            keep = [k for k in range(15) if k // 3 not in only]
            jitter = jitter * 2
            jitter[:, keep] = 0
        self.start = start
        self.angles = (start + jitter * FREE).clamp(LEAST, MOST).clone().requires_grad_()
        self.free = FREE.clone()
        if only:
            self.free[keep] = 0
        rng = np.random.default_rng(3)
        body = np.nonzero(hand.skin)[0]
        self.pads = {**hand.pads}
        used = np.unique(np.concatenate([rng.choice(body, min(900, len(body)), False), *self.pads.values()]))
        self.used = used
        place = {vert: i for i, vert in enumerate(used)}
        self.where = {key: torch.tensor([place[vert] for vert in row]) for key, row in self.pads.items()}

    def world(self, spots):
        turn = self.turn @ rodrigues(self.lean)
        wrist = self.centre + self.shift - torch.einsum('nij,j->ni', turn, self.palm)
        return torch.einsum('nij,nvj->nvi', turn, spots) + wrist[:, None], turn, wrist

    def beads(self, bones):
        out = []
        for digit in range(5):
            row = []
            for joint, tail in enumerate(JOINTS):
                long = TIPS[digit] if joint == 2 else float(self.hand.at[digit * 3 + joint + 1][0])
                shares = (0.35, 0.7, 1.0) if joint == 0 and digit else (0.0, 0.33, 0.67, 1.0)
                base = bones[f'Finger{digit}{tail}']
                for share in shares:
                    row.append(torch.cat([base[:, :3, 3] + base[:, :3, 0] * long * share, torch.full((len(base), 1), GIRTHS[digit][joint])], -1))
            out.append(torch.stack(row, 1))
        return out

    def cost(self, sink=1.0):
        spec, hand = self.spec, self.hand
        spots, bones = hand.posed(self.angles, self.used)
        world, turn, wrist = self.world(spots)
        far = self.solid.far(world)
        near = [far]
        deep = torch.relu(-far - 0.0006)
        total = (deep ** 2).sum(1) * 9e4 * sink + deep.max(1).values * 180 * sink
        pads = {**PADS, **spec.get('pads', {})}
        spread = {**SPREAD, **spec.get('fingers', {})}
        for key, row in self.where.items():
            weight = pads[key] if isinstance(key, str) else spread[key[0]][key[1]]
            if not weight:
                continue
            gap = torch.relu(far[:, row] - 0.0004)
            if key in STRIPS:
                total = total + weight * gap.topk(4, 1, False).values.mean(1) * 100
                continue
            close = gap.topk(max(3, len(row) // 3), 1, False).values.mean(1)
            total = total + weight * (gap.mean(1) * 28 + close * 90)
        beads = self.beads(bones)
        for a in range(5):
            for b in range(a + 1, 5):
                if a and b - a > 1:
                    continue
                apart = (beads[a][:, :, None, :3] - beads[b][:, None, :, :3]).norm(dim=-1)
                room = (beads[a][:, :, None, 3] + beads[b][:, None, :, 3]) * 0.93
                total = total + (torch.relu(room - apart) ** 2).sum((1, 2)) * 1.2
        for a in range(1, 4):
            if self.only or (a == 1 and hand.side == 'R' and not spec.get('joined')):
                continue
            apart = (beads[a][:, 4:, None, :3] - beads[a + 1][:, None, 4:, :3]).norm(dim=-1).min(2).values
            total = total + (torch.relu(apart - (GIRTHS[a][1] + GIRTHS[a + 1][1]) - 0.15) ** 2).sum(1) * spec.get('snug', 0.8)
        bend = self.angles[..., 0]
        over = torch.relu(LEAST - self.angles) + torch.relu(self.angles - MOST)
        total = total + (over ** 2).sum((1, 2)) * 60
        fingers = bend[:, 3:].reshape(-1, 4, 3)
        total = total + ((fingers[:, :, 2] - 0.55 * fingers[:, :, 1]) ** 2).sum(1) * 0.5
        total = total + ((fingers[:, 1:, :2] - fingers[:, :-1, :2]) ** 2).sum((1, 2)) * spec.get('even', 0.35)
        total = total + (self.angles[:, 3:, 1] ** 2).sum(1) * 1.5 + (self.angles[:, :3] ** 2).sum((1, 2)) * 0.12
        total = total + (self.shift ** 2).sum(1) * spec.get('stay', 1500) + (self.lean ** 2).sum(1) * spec.get('firm', 1.2)
        arm = torch.tensor(unit(spec['arm']), dtype=torch.float32)
        way = torch.einsum('nji,j->ni', turn, arm)
        flex, side = torch.atan2(way[:, 1], way[:, 0]), torch.atan2(way[:, 2] * hand.flip, way[:, 0])
        most, lean = spec.get('wrist', (0.45, 0.3))
        total = total + torch.relu(flex.abs() - most) ** 2 * 30 + torch.relu(side.abs() - lean) ** 2 * 30
        if 'thumb' in spec:
            total = total + ((bend[:, :3] - torch.tensor(spec['thumb'])) ** 2).sum(1) * 4
        for digit, goal, pull in spec.get('goals', []):
            name = f'Finger{digit}2'
            tip = bones[name][:, :3, 3] + bones[name][:, :3, 0] * TIPS[digit] * 0.75 + bones[name][:, :3, 1] * GIRTHS[digit][2] * 0.8
            at = self.world(tip[:, None] / 100)[0][:, 0]
            total = total + (at - torch.tensor(goal, dtype=torch.float32) / 1000).norm(dim=1) * pull
        return total

    def run(self, steps=420):
        groups = [{'params': [self.shift], 'lr': 0.0009}, {'params': [self.lean], 'lr': 0.014}, {'params': [self.angles], 'lr': 0.03}]
        adam = torch.optim.Adam(groups)
        for step in range(steps):
            share = step / steps
            for group, base in zip(adam.param_groups, (0.0012, 0.018, 0.035)):
                group['lr'] = base * (1 if share < 0.55 else max(0.04, (1 - share) / 0.45))
            adam.zero_grad()
            self.cost(0.04 if share < 0.2 else 0.25 if share < 0.45 else 1.0).sum().backward()
            self.angles.grad *= self.free
            if self.only:
                self.shift.grad *= 0
                self.lean.grad *= 0
            adam.step()
        with torch.no_grad():
            final = self.cost()
        self.order = final.argsort()
        return final[self.order]

    def pose(self, rank=0):
        k = int(self.order[rank])
        with torch.no_grad():
            turn = (self.turn @ rodrigues(self.lean))[k].numpy()
            wrist = (self.centre + self.shift[k]).numpy() - turn @ self.palm.numpy()
        return {'at': wrist, 'turn': turn, 'digits': self.angles[k].detach().numpy().copy()}


def swung(hand, turn, arm):
    way = torch.tensor(turn.T @ unit(arm), dtype=torch.float32)
    axis = torch.linalg.cross(torch.tensor([1.0, 0, 0]), way)
    size = axis.norm()
    angle = torch.atan2(size, way[0])
    whole = torch.eye(4)
    whole[:3, :3] = rodrigues((axis / size.clamp_min(1e-6) * angle)[None])[0]
    return whole[None]


def shaped(hand, pose, arm=None):
    pick = np.arange(len(hand.bind))
    with torch.no_grad():
        spots, bones = hand.posed(torch.tensor(pose['digits'], dtype=torch.float32)[None], pick, None if arm is None else swung(hand, pose['turn'], arm))
    return spots[0].numpy() @ pose['turn'].T + pose['at'], {name: bone[0].numpy() for name, bone in bones.items()}


def measured(hand, solid, pose, keys):
    spots, _ = shaped(hand, pose)
    far = solid.far(torch.tensor(spots, dtype=torch.float32)).numpy() * 1000
    gaps = {(key if isinstance(key, str) else 'TIMRL'[key[0]] + str(key[1] + 1)): round(float(np.sort(far[hand.pads[key]])[:3].mean()), 1) for key in keys}
    deep = np.where(hand.skin, -far, -99)
    worst = int(deep.argmax())
    owner = hand.names[int(hand.weight[worst].argmax())]
    return gaps, round(float(deep.max()), 1), owner
