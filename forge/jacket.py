import json
import struct
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import bpy
import numpy as np
import openvdb

import pack
import sheet
from body import Body
from field import bump, noise, smoothstep

HERE = Path(__file__).parent
PEOPLE = HERE.parent / 'towns/shared/people'
SLEEVES = HERE.parent / 'game/src/worn/sleeves.glb'
OUT = HERE.parent / 'game/src/worn/jacket.glb'
SIDE = 1024
STEP = 1.12
LOW, HIGH = np.array([-38.0, -24, 76]), np.array([38.0, 24, 160])
HEM, BAND, EDGE = 85.5, 90.6, 0.5
ROUNDS = 700
SHUT, CLOSED = 0.85, 119.0
SEAM = 0.8
PANELS, ZIP, KNIT, COLLAR = (0.006, 0.705), (0.722, 0.782), (0.808, 0.894), (0.904, 0.992)
BONES = ('Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'LClavicle', 'LShoulder', 'LUpperArm', 'RClavicle', 'RShoulder', 'RUpperArm', 'LThigh', 'RThigh')


HIGHS = [82, 91, 97, 104, 112, 119, 127, 135]
SIDES = [0.88, 0.87, 0.88, 0.85, 0.88, 0.93, 0.97, 1]
BACKS = [0.92, 0.9, 0.88, 0.83, 0.86, 0.92, 0.97, 1]
FRONTS = [0.93, 0.92, 0.92, 0.91, 0.95, 1, 1, 1]
SPARE = 724
SWELL = 1.0


def opened(high):
    return SHUT + 4.85 * smoothstep(CLOSED, 146, high)


def unit(way):
    return way / (np.linalg.norm(way, axis=-1, keepdims=True) + 1e-20)


def blurred(held, wide):
    reach = int(np.ceil(wide * 3))
    line = np.exp(-(np.arange(-reach, reach + 1) / wide) ** 2 / 2)
    line /= line.sum()
    for axis in range(3):
        padded = np.concatenate([np.repeat(held.take([0], axis), reach, axis), held, np.repeat(held.take([-1], axis), reach, axis)], axis)
        held = sum(part * padded.take(np.arange(held.shape[axis]) + k, axis) for k, part in enumerate(line))
    return held


def ridge(phase):
    return np.abs(np.sin(phase * np.pi)) ** 0.8 - 0.6


def folds(at):
    x, y, high = at.T
    wide, up = np.abs(x), high - BAND
    turn = np.arctan2(x, -(y - 1.0))
    run = turn * 15
    drift = lambda cell, seed: (noise(at, 1 / cell, seed) - 0.5) * 2
    warp = drift(9, 61) * 1.2 + drift(4, 62) * 0.5
    front = smoothstep(9, 6, np.abs(run)) * 0.6
    still = ridge((run + warp * (0.4 + up * 0.09)) / 2.7) * np.exp(-np.maximum(up, 0) / 4) * 0.3 * (0.7 + 0.5 * drift(5, 63))
    still += ridge((run + warp * (0.6 + up * 0.08)) / 5.2) * np.exp(-np.maximum(up, 0) / 10) * 0.34 * (0.6 + 0.6 * drift(8, 64))
    still *= smoothstep(-0.2, 2.2, up) * (1 - front)
    flank = smoothstep(6, 15, wide)
    ray, far = np.arctan2(129.5 - high, np.maximum(17.5 - wide, 0.01)), np.hypot(17.5 - wide, 129.5 - high)
    spray = ridge(ray * 2.5 + warp * 0.24 + drift(6, 65) * 0.5 + np.sign(y) * 0.4) * bump(far - 7.5, 5.2 + 2 * drift(5, 66)) * smoothstep(1.5, 5, far) * (0.8 + 0.8 * drift(4.5, 67))
    slump = ridge((high + 0.38 * wide * np.where(y > 0, 1, -0.7) + warp * 1.7) / 6.4) * bump(high - 105, 8) * (0.35 + 0.65 * flank)
    still += (0.2 * spray + 0.2 * slump) * (1 - front)
    pulled = ridge((high - 0.3 * wide + warp * 1.4) / 5.4) * bump(high - 127, 8) * smoothstep(2, 6, y) * smoothstep(1, 7, wide)
    squeeze = ridge((high + 0.62 * np.abs(y - 1) * flank + 0.2 * wide * (1 - flank) + warp * 1.2) / 4.1) * bump(high - 103, 7) * (0.4 + 0.6 * flank)
    moved = 0.74 * spray + 0.34 * pulled + 0.55 * squeeze * (1 - front * 0.6)
    return still, moved


class Shell:
    def __init__(self, body):
        middle = body.spots[body.faces].mean(1) * 100
        clothed = np.bincount(body.paint[middle[:, 2] < 70]).argmax()
        self.faces = body.faces[(body.paint == clothed) | (middle[:, 1] < 6.4) & (middle[:, 2] < 163)]
        self.solid = sheet.Solid(body.spots * 100, self.faces)
        self.arms = [(body.at(f'{side}UpperArm') * 100, body.at(f'{side}Forearm') * 100) for side in 'LR']
        self.size = np.ceil((HIGH - LOW) / STEP).astype(int) + 1
        spots = LOW + np.stack(np.meshgrid(*[np.arange(n) for n in self.size], indexing='ij'), -1).reshape(-1, 3) * STEP
        whole = spots
        spots = self.loosened(spots)
        near, facing, _, _ = self.solid.nearest(spots)
        away = spots - near
        gap = np.linalg.norm(away, axis=1) * np.where((away * facing).sum(1) < 0, -1, 1)
        gap = np.where((spots[:, 1] < -17.5) | (np.abs(spots[:, 0]) > 22.5) & (spots[:, 2] < 112), np.abs(gap), gap)
        spots = whole
        depth, beside = self.arm(spots)
        high = spots[:, 2]
        ease = 1.45 + 0.7 * bump(high - 96.5, 4.5) - 0.5 * smoothstep(94, 90, high) + 0.45 * smoothstep(-4, -11, spots[:, 1]) * smoothstep(98, 118, high)
        sleeve = smoothstep(0.1, 0.4, depth) * smoothstep(13, 9, beside)
        ease += (0.95 - ease) * sleeve
        ease -= 0.55 * smoothstep(143, 150, high) * (1 - sleeve)
        held = (gap - ease).reshape(self.size)
        self.field = blurred(held, 1.45) * 0.75 + held * 0.25 - 0.12

    def loosened(self, spots):
        depth, beside = self.arm(spots)
        part = 1 - smoothstep(-0.12, 0.12, depth) * smoothstep(14.5, 10.5, beside)
        x, y, high = spots.T
        side, back, front = (1 + (np.interp(high, HIGHS, row) - 1) * part for row in (SIDES, BACKS, FRONTS))
        behind = smoothstep(-4, 4, y - 1)
        return np.stack([x / side, 1 + (y - 1) / (back * behind + front * (1 - behind)), high], 1)

    def arm(self, spots):
        depth, beside = np.full(len(spots), -1.0), np.full(len(spots), 99.0)
        for top, end in self.arms:
            line = end - top
            share = (spots - top) @ line / (line @ line)
            far = np.linalg.norm(spots - top - share[:, None] * line, axis=1)
            nearer = far < beside
            depth, beside = np.where(nearer, share, depth), np.where(nearer, far, beside)
        return depth, beside

    def at(self, spots):
        place = np.clip((spots - LOW) / STEP, 0, self.size - 1.001)
        base = np.floor(place).astype(int)
        part = place - base
        total = np.zeros(len(spots))
        for corner in np.ndindex(2, 2, 2):
            corner = np.array(corner)
            total += np.prod(np.where(corner, part, 1 - part), 1) * self.field[tuple((base + corner).T)]
        return total

    def slope(self, spots):
        ways = np.eye(3) * 0.5
        return unit(np.stack([self.at(spots + way) - self.at(spots - way) for way in ways], 1))

    def land(self, spots, rounds=4):
        for _ in range(rounds):
            spots = spots - self.slope(spots) * np.clip(self.at(spots), -0.6, 0.6)[:, None]
        return spots

    def mesh(self):
        grid = openvdb.FloatGrid(3.0)
        grid.copyFromArray(self.field.astype(np.float32))
        points, quads = grid.convertToQuads(0.0)
        points = LOW + np.asarray(points, float) * STEP
        quads = np.asarray(quads, int)
        faces = np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]])
        return self.land(points), faces

    def ring(self, high, turns):
        ways = np.stack([np.sin(turns), -np.cos(turns), 0 * turns], 1)
        steps = np.arange(30, 6, -0.25)
        spots = np.array([0, 0.5, high]) + ways[:, None] * steps[None, :, None]
        inside = self.at(spots.reshape(-1, 3)).reshape(len(turns), -1) < 0
        first = np.argmax(inside, 1)
        rows = np.arange(len(turns))
        values = self.at(spots.reshape(-1, 3)).reshape(len(turns), -1)
        a, b = values[rows, np.maximum(first - 1, 0)], values[rows, first]
        return steps[first] + 0.25 * np.clip(b / (b - a + 1e-9), 0, 1)


def neckline(body):
    ring = np.array([[0, -6.6, 147.6], [1.9, -6.6, 147.8], [3.6, -6.1, 148.3], [5.4, -4.9, 148.9], [6.8, -3.2, 149.9], [7.9, -1.2, 151.4], [8.2, 1.3, 152.8], [7.3, 3.1, 153.8], [4.9, 4.8, 154.4], [2.9, 6, 154.9], [0, 6.1, 154.8]])
    ring = np.concatenate([ring[::-1] * [-1, 1, 1], ring[1:]])
    turn = np.arctan2(ring[:, 0], -ring[:, 1])
    turn[0], turn[-1] = -np.pi, np.pi
    return lambda at: (np.interp(at, turn, np.hypot(ring[:, 0], ring[:, 1])), np.interp(at, turn, ring[:, 2]))


def cut(spots, faces, value, snap=0.32):
    held = value(spots)
    ends = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
    cross = ends[held[ends[:, 0]] * held[ends[:, 1]] < 0]
    share = np.abs(held[cross[:, 0]]) / (np.abs(held[cross[:, 0]]) + np.abs(held[cross[:, 1]]))
    spots, best = spots.copy(), np.full(len(spots), snap)
    for (a, b), part in zip(cross, share):
        for one, other, far in ((a, b, part), (b, a, 1 - part)):
            if far < best[one]:
                best[one] = far
    old = spots.copy()
    for (a, b), part in zip(cross, share):
        for one, other, far in ((a, b, part), (b, a, 1 - part)):
            if far == best[one] and far < snap:
                spots[one] = old[one] + (old[other] - old[one]) * far
                held[one] = 0
    held[np.abs(held) < 1e-9] = 0
    made, fresh, out = {}, [], []

    def middle(a, b):
        name = (min(a, b), max(a, b))
        if name not in made:
            part = held[name[0]] / (held[name[0]] - held[name[1]])
            made[name] = len(spots) + len(fresh)
            fresh.append(spots[name[0]] + (spots[name[1]] - spots[name[0]]) * part)
        return made[name]

    for tri in faces.tolist():
        signs = [held[i] for i in tri]
        if max(signs) <= 0:
            continue
        if min(signs) >= 0:
            out.append(tri)
            continue
        ring = []
        for k in range(3):
            a, b = tri[k], tri[(k + 1) % 3]
            if held[a] >= 0:
                ring.append(a)
            if held[a] * held[b] < 0:
                ring.append(middle(a, b))
        out += [[ring[0], ring[k - 1], ring[k]] for k in range(2, len(ring))]
    return tidied(np.concatenate([spots, np.array(fresh).reshape(-1, 3)]), np.array(out))


def tidied(spots, faces):
    used = np.unique(faces)
    place = np.zeros(len(spots), int)
    place[used] = np.arange(len(used))
    return spots[used], place[faces]


def largest(spots, faces):
    group = np.arange(len(spots))
    while True:
        low = group[faces].min(1)
        fresh = group.copy()
        np.minimum.at(fresh, faces.ravel(), np.repeat(low, 3))
        if (fresh == group).all():
            break
        group = fresh
    names, count = np.unique(group[faces[:, 0]], return_counts=True)
    return tidied(spots, faces[group[faces[:, 0]] == names[count.argmax()]])


class Net:
    def __init__(self, count, faces):
        self.faces = faces
        ends = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
        flat, back, times = np.unique(np.sort(ends, 1), axis=0, return_inverse=True, return_counts=True)
        self.ends = flat
        self.rim = ends[times[back.ravel()] == 1]
        self.edge = np.zeros(count, bool)
        self.edge[self.rim] = True
        self.near = np.bincount(flat.ravel(), minlength=count)

    def mean(self, values, ends=None):
        ends = self.ends if ends is None else ends
        total, near = np.zeros_like(values), np.zeros(len(values))
        for a, b in ((0, 1), (1, 0)):
            np.add.at(total, ends[:, a], values[ends[:, b]])
            np.add.at(near, ends[:, a], 1)
        return total / np.maximum(near, 1).reshape(-1, *[1] * (values.ndim - 1))

    def soften(self, values, rounds, amount=0.5, rims=True):
        for _ in range(rounds):
            soft = self.mean(values)
            if rims:
                along = self.mean(values, self.rim)
                soft[self.edge] = along[self.edge]
            else:
                soft[self.edge] = values[self.edge]
            values = values + (soft - values) * amount
        return values

    def loops(self):
        after = {}
        for a, b in self.rim.tolist():
            after.setdefault(a, []).append(b)
        out = []
        while after:
            start = next(iter(after))
            loop, at = [start], after[start].pop()
            if not after[start]:
                del after[start]
            while at != start and at in after:
                loop.append(at)
                step = after[at].pop()
                if not after[at]:
                    del after[at]
                at = step
            out.append(np.array(loop))
        return sorted(out, key=len, reverse=True)


def facings(spots, faces):
    a, b, c = (spots[faces[:, k]] for k in range(3))
    out = np.zeros_like(spots)
    flat = np.cross(b - a, c - a)
    for k in range(3):
        np.add.at(out, faces[:, k], flat)
    return unit(out)


def stitched():
    held = SLEEVES.read_bytes()
    size = struct.unpack('<I', held[12:16])[0]
    head, data = json.loads(held[20:20 + size]), held[28 + size:]

    def read(i):
        item = head['accessors'][i]
        view = head['bufferViews'][item['bufferView']]
        kind = {5126: np.float32, 5121: np.uint8, 5123: np.uint16, 5120: np.int8}[item['componentType']]
        wide = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[item['type']]
        step = view.get('byteStride', np.dtype(kind).itemsize * wide) // np.dtype(kind).itemsize
        flat = np.frombuffer(data, kind, item['count'] * step, view['byteOffset'])
        return flat.reshape(-1, step)[:, :wide]

    part = next(mesh for mesh in head['meshes'] if mesh['name'] == 'L')['primitives'][0]
    names = next(node for node in head['nodes'] if node['name'] == 'root')['extras']['bones']
    spots = read(part['attributes']['POSITION']).astype(float)
    spots = np.stack([spots[:, 0], -spots[:, 2], spots[:, 1]], 1)
    weights = np.zeros((len(spots), len(names)))
    np.add.at(weights, (np.arange(len(spots))[:, None], read(part['attributes']['JOINTS_0']).astype(int)), read(part['attributes']['WEIGHTS_0']) / 255)
    return sheet.Solid(spots, read(part['indices']).astype(int).reshape(-1, 3)), weights, names


class Sleeve:
    def __init__(self):
        self.solid, self.weights, self.names = stitched()

    def near(self, spots):
        flip = np.where(spots[:, 0] < 0, -1, 1)
        turned = spots * np.stack([flip, 0 * flip + 1, 0 * flip + 1], 1)
        at, facing, owner, share = self.solid.nearest(turned)
        weights = (self.weights[self.solid.faces[owner]] * share[:, :, None]).sum(1)
        way = np.stack([flip, 0 * flip + 1, 0 * flip + 1], 1)
        facing = facing * way
        return at * way, facing, weights, flip


def weigh(body, shell, sleeve, net, spots):
    plain, _ = body.nearest(spots / 100)
    split = body.split(spots / 100, plain)
    out = np.zeros((len(spots), len(BONES)))
    for i, name in enumerate(body.names):
        side = name[0]
        if name in BONES:
            goal = name
        elif any(part in name for part in ('Calf', 'Knee', 'Foot', 'Toe')):
            goal = side + 'Thigh'
        elif any(part in name for part in ('Elbow', 'Forearm', 'Twist', 'Hand', 'Finger')):
            goal = side + 'UpperArm'
        else:
            goal = 'Neck'
        share = split[:, i]
        if goal.endswith('Thigh'):
            out[:, BONES.index('Pelvis')] += share * 0.3
            share = share * 0.7
        out[:, BONES.index(goal)] += share
    out = net.soften(out, 40)
    depth, beside = shell.arm(spots)
    _, _, held, flip = sleeve.near(spots)
    other = np.zeros_like(out)
    for i, name in enumerate(sleeve.names):
        for way, side in ((1, 'L'), (-1, 'R')):
            goal = name if name in BONES else side + (name if side + name in BONES else 'UpperArm')
            own = flip == way
            other[own, BONES.index(goal)] += held[own, i]
    part = smoothstep(0.24, 0.42, depth) * smoothstep(12.5, 10.5, beside)
    out += (other - out) * part[:, None]
    out[out < 0] = 0
    order = np.argsort(-out, axis=1)[:, 4:]
    np.put_along_axis(out, order, 0, 1)
    return out / out.sum(1, keepdims=True)


def draped(shell, net, rest, pin, slack):
    ends = net.ends
    line = rest[ends[:, 1]] - rest[ends[:, 0]]
    size = np.linalg.norm(line, axis=1)
    up = (line[:, 2] / size) ** 2
    amount = slack[ends].mean(1)
    size = size * (1 + amount[:, 0] * up + amount[:, 1] * (1 - up))
    near = net.near[:, None]
    loose = (1 - pin)[:, None]
    spots = rest + (np.stack([noise(rest, 0.35, k) for k in (41, 42, 43)], 1) - 0.5) * 0.35 * loose

    def spread(values):
        out = np.stack([np.bincount(ends[:, 0], values[:, k], len(rest)) - np.bincount(ends[:, 1], values[:, k], len(rest)) for k in range(3)], 1)
        return out / near

    lean = lambda held: spread(held[ends[:, 1]] - held[ends[:, 0]])
    for turn in range(ROUNDS):
        stiff = 0.12 if turn < ROUNDS * 0.8 else 0.06
        spots -= lean(lean(spots)) * stiff * loose
        spots[:, 2] -= 0.0012 * loose[:, 0]
        for _ in range(5):
            way = spots[ends[:, 1]] - spots[ends[:, 0]]
            far = np.linalg.norm(way, axis=1)
            spots += spread(way * ((far - size) / far * 0.8)[:, None]) * loose
        if turn % 3 == 0:
            gap = shell.at(spots)
            spots -= shell.slope(spots) * (gap - np.clip(gap, -0.8, 1.3))[:, None] * loose
    return spots


def unrolled(spots, faces):
    mesh = bpy.data.meshes.new('flat')
    mesh.from_pydata(spots.tolist(), [], faces.tolist())
    item = bpy.data.objects.new('flat', mesh)
    bpy.context.scene.collection.objects.link(item)
    middle = spots[faces].mean(1)
    panel = np.where(middle[:, 1] > SEAM, 0, np.where(middle[:, 0] > 0, 1, 2))
    owners = {}
    for i, tri in enumerate(faces.tolist()):
        for k in range(3):
            owners.setdefault(tuple(sorted((tri[k], tri[(k + 1) % 3]))), []).append(panel[i])
    mesh.uv_layers.new(name='uv')
    for edge in mesh.edges:
        edge.use_seam = len(set(owners[tuple(sorted(edge.vertices))])) > 1
    bpy.context.view_layer.objects.active = item
    item.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='ANGLE_BASED', fill_holes=False, margin=0.01)
    bpy.ops.object.mode_set(mode='OBJECT')
    uv = np.empty(len(mesh.loops) * 2, np.float32)
    mesh.uv_layers.active.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 3, 2).astype(float)
    wide = [0.49, 0.245, 0.245]
    start = [0.005, 0.5, 0.75]
    for k in range(3):
        own = panel == k
        flat, solid = uv[own].reshape(-1, 2), spots[faces[own]].reshape(-1, 3)
        across = solid[:, 0] * (-1 if k == 0 else 1)
        fit = np.linalg.lstsq(np.c_[flat - flat.mean(0)], np.c_[across - across.mean(), solid[:, 2] - solid[:, 2].mean()], rcond=None)[0]
        u, _, v = np.linalg.svd(fit)
        flat = (flat - flat.mean(0)) @ (u @ v)
        low, high = flat.min(0), flat.max(0)
        print('panel', k, own.sum(), ((high - low) / (high - low)[1]).round(3), flush=True)
        flat = (flat - low) / (high - low) * [wide[k], PANELS[1] - PANELS[0]] + [start[k], PANELS[0]]
        uv[own] = flat.reshape(-1, 3, 2)
    bpy.data.objects.remove(item)
    return uv, panel


def seams(raised, tone, off, run):
    far = np.abs(off)
    pucker = noise(np.stack([run * 1.1, np.sign(off) * 7, run * 0], 1), 1.0, 3)
    stitch = bump(off - 0.4, 0.07) * smoothstep(0.25, 0.5, np.abs((run * 2.4) % 1 - 0.5) * 2)
    raised += bump(far, 0.14) * -0.13 + bump(off - 0.3, 0.32) * 0.045 + bump(far, 0.9) * (pucker - 0.5) * 0.12 + stitch * 0.045 - bump(off - 0.4, 0.13) * 0.03
    tone *= (1 - 0.5 * bump(far, 0.11)) * (1 + 0.4 * stitch) * (1 + 0.1 * bump(off - 0.3, 0.3))


def panelled(rest, depth, beside):
    x, high, front = np.abs(rest[:, 0]), rest[:, 2], rest[:, 1] < SEAM
    raised, tone = np.zeros(len(rest)), np.ones(len(rest))

    def patch(mask, off, run):
        up, tint = np.zeros(mask.sum()), np.ones(mask.sum())
        seams(up, tint, off[mask], run[mask])
        raised[mask] += up
        tone[mask] *= tint

    arm = (depth > 0.02) & (beside < 12.5)
    body = ~arm
    patch(front & body, high - 133.5 - (x - 9) * 0.1, rest[:, 0])
    yoke = high - 137.2 - 1.1 * np.cos(rest[:, 0] / 5.6)
    patch(~front & body, yoke, rest[:, 0])
    patch(~front & body & (yoke < 0), x - 8.6 - 3.4 * smoothstep(100, 136, high), high)
    patch((x > 8) & ~(arm & (depth > 0.13)), rest[:, 1] - SEAM, np.where(high > 140, x, high))
    patch(front & (high < 147), x - opened(high) - 2.3, high)
    patch(arm, (0.13 + 0.05 * smoothstep(3, -5, rest[:, 2] - 141) - depth) * 28.5, rest[:, 1])
    slit = np.stack([x - 12.4, high - 103.5], 1) @ np.array([[0.94, 0.34], [-0.34, 0.94]])
    off = np.abs(slit) - [0.85, 7.4]
    welt = np.where(front & body, np.hypot(np.maximum(off[:, 0], 0), np.maximum(off[:, 1], 0)) + np.minimum(off.max(1), 0), 9)
    raised += smoothstep(0.1, -0.1, welt) * 0.17 - bump(welt - 0.08, 0.12) * 0.06
    tone *= 1 - 0.45 * bump(welt - 0.06, 0.1)
    mouth = bump(slit[:, 0] + 0.62, 0.1) * smoothstep(0.02, -0.12, off[:, 1]) * (welt < 1)
    raised -= mouth * 0.2
    tone *= 1 - 0.7 * mouth
    line = bump(welt - 0.32, 0.07) * smoothstep(0.25, 0.5, np.abs(((slit[:, 0] + slit[:, 1]) * 2.4) % 1 - 0.5) * 2)
    raised += line * 0.04
    tone *= 1 + 0.35 * line
    for end in (-7.0, 7.0):
        tack = bump(slit[:, 1] - end, 0.12) * smoothstep(0.8, 0.6, np.abs(slit[:, 0])) * (welt < 1)
        raised += tack * 0.05
        tone *= 1 + 0.25 * tack
    return raised, tone


def strip(rows):
    long, wide = len(rows), len(rows[0])
    i, k = np.meshgrid(np.arange(long - 1), np.arange(wide - 1), indexing='ij')
    at = lambda a, b: (i + a) * wide + k + b
    quads = np.stack([at(0, 0), at(0, 1), at(1, 1), at(1, 0)], -1).reshape(-1, 4)
    return np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]])


def walked(path, count):
    far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    at = np.linspace(0, far[-1], count)
    return np.stack([np.interp(at, far, path[:, k]) for k in range(path.shape[1])], 1), far[-1]


def smoothed(path, rounds):
    for _ in range(rounds):
        path = path.copy()
        path[1:-1] = (path[:-2] + 2 * path[1:-1] + path[2:]) / 4
    return path


def main():
    start = time.time()
    say = lambda what: print(round(time.time() - start), what, flush=True)
    pack.clear()
    body = Body(PEOPLE / 'player.fbx')
    shell = Shell(body)
    say('field')
    sleeve = Sleeve()
    neck = neckline(body)

    def hung(spots):
        turn = np.arctan2(spots[:, 0], -spots[:, 1])
        far, high = neck(turn)
        away = np.hypot(spots[:, 0], spots[:, 1])
        return np.where(spots[:, 2] > 141, np.minimum(away - far - 0.3, high + 0.7 - spots[:, 2]), 9)

    def armhole(spots):
        depth, beside = shell.arm(spots)
        return np.where((beside < 11.5) & (depth > 0.2), (EDGE - depth) * 28.5, 9)

    spots, faces = shell.mesh()
    spots, faces = cut(spots, faces, lambda at: at[:, 2] - BAND)
    spots, faces = cut(spots, faces, armhole)
    spots, faces = cut(spots, faces, hung)
    spots, faces = cut(spots, faces, lambda at: np.where(at[:, 1] < 1, np.abs(at[:, 0]) - opened(at[:, 2]), 9))
    spots, faces = largest(spots, faces)
    net = Net(len(spots), faces)
    loops = net.loops()
    say(f'cut {len(spots)} {len(faces)} loops {[len(loop) for loop in loops]}')

    def kinds(at):
        depth, _ = shell.arm(at)
        flat = np.abs(at[:, 2] - BAND)
        away = np.abs(np.abs(at[:, 0]) - opened(at[:, 2])) + 9 * (at[:, 1] > 1)
        held = np.stack([flat, np.abs(armhole(at)), np.abs(hung(at)), away], 1)
        return held.argmin(1)

    kind = np.where(net.edge, kinds(spots), -1)
    for _ in range(12):
        spots = net.soften(spots, 1, 0.6)
        inner = ~net.edge
        spots[inner] = shell.land(spots[inner], 2)
        rim = net.edge
        moved = shell.land(spots[rim], 1)
        spots[rim] = moved
        spots[kind == 0, 2] = BAND
        own = kind == 3
        spots[own, 0] = np.sign(spots[own, 0]) * opened(spots[own, 2])
    depth, beside = shell.arm(spots)
    near, out, _, _ = sleeve.near(spots)
    way = facings(spots, faces)
    part = smoothstep(0.34, 0.45, depth) * (beside < 11.5)
    spots = spots + way * (((near + out * 0.05 - spots) * way).sum(1) * part)[:, None]
    rest = spots.copy()
    gap = lambda k: np.sqrt(((rest[:, None] - rest[kind == k][None]) ** 2).sum(2).min(1))
    hem, arms, top, front = (gap(k) for k in range(4))
    pin = np.maximum.reduce([smoothstep(1.4, 0.4, hem), smoothstep(2.6, 1.2, arms), smoothstep(0.2, 0.36, depth) * (beside < 12), smoothstep(3.4, 1.2, top), smoothstep(2.2, 0.9, front)])
    side = smoothstep(6, 16, np.abs(rest[:, 0]))
    slack = np.stack([0.03 + 0.045 * bump(rest[:, 2] - 99, 8) + 0.06 * side * bump(rest[:, 2] - 126, 10), 0.03 + 0.03 * bump(rest[:, 2] - 96, 7) + 0.03 * side * bump(rest[:, 2] - 128, 9)], 1)
    slack *= 0.4
    slack *= ((1 - np.maximum(smoothstep(2.4, 1, arms), smoothstep(3, 1, top))) * (1 - 0.8 * smoothstep(3, 0.5, front)))[:, None]
    spots = draped(shell, net, rest, pin, slack)
    say(f'draped {(spots - rest).mean(0).round(2)} {np.linalg.norm(spots - rest, axis=1).mean():.2f} {np.linalg.norm(spots - rest, axis=1).max():.2f}')
    still, moved = folds(rest)
    free = smoothstep(0.3, 3, front) * smoothstep(0.5, 4, top) * (1 - smoothstep(0.1, 0.36, depth) * (beside < 12)) * smoothstep(0.2, 3, arms)
    still, moved = still * free, moved * free * smoothstep(0.3, 2.5, hem)
    own = kind == 3
    fine, broad = net.soften(spots, 2, 0.5, True), net.soften(spots, 24, 0.5, True)
    spots = fine + (fine - broad) * (0.45 * (1 - pin))[:, None]
    spots = spots + facings(spots, faces) * still[:, None]
    shift = net.soften((spots - rest) * own[:, None], 30, 0.5, True)
    spots[own] = rest[own] + shift[own]
    for side in (1, -1):
        here, there = (np.where(own & (np.sign(rest[:, 0]) == way))[0] for way in (side, -side))
        there = there[np.argsort(spots[there, 2])]
        over = np.interp(spots[here, 2], spots[there, 2], spots[there, 1])
        zipped = smoothstep(CLOSED + 7, CLOSED, spots[here, 2])
        shift[here, 1] = (over - spots[here, 1]) / 2 * zipped
        shift[here, 0] = (side * opened(spots[here, 2]) - spots[here, 0]) * zipped
    spots[own] += shift[own] * [1, 1, 0]

    weights = weigh(body, shell, sleeve, net, rest)
    uv, panel = unrolled(rest, faces)
    say('flat')

    names = np.stack([faces.ravel(), np.repeat(panel, 3)], 1)
    keys, first, back = np.unique(names, axis=0, return_index=True, return_inverse=True)
    index = back.reshape(-1, 3)
    page = uv.reshape(-1, 2)[first]
    way = facings(spots, faces)
    laid = spots + np.array([0, 0.22, 0]) * (smoothstep(1.3, 0.1, np.abs(rest[:, 0]) - opened(rest[:, 2])) * (rest[:, 1] < -1))[:, None]
    laid[:, 1] += 0.8 * smoothstep(1.8, 0, hem) * smoothstep(4, 0.5, front)
    parts = [(laid[keys[:, 0]], way[keys[:, 0]], index, page, weights[keys[:, 0]], 'cloth')]

    ends = [(a, b) for a, b in net.rim.tolist() if kind[a] in (1,) and kind[b] in (1,)]
    lips, tris = {}, []
    held, facing, uvs, bones = [], [], [], []
    place = {(int(k[0]), int(k[1])): i for i, k in enumerate(keys)}
    axis = {1: unit(shell.arms[0][1] - shell.arms[0][0]), -1: unit(shell.arms[1][1] - shell.arms[1][0])}

    def lip(i, step):
        if (i, step) not in lips:
            lips[i, step] = len(held)
            on, down = [(0, 0), (0.03, -0.04), (0.02, -0.35)][step]
            held.append(spots[i] + axis[1 if spots[i, 0] > 0 else -1] * on + way[i] * down)
            facing.append(unit(way[i] + axis[1 if spots[i, 0] > 0 else -1] * [0.1, 1.2, 1.2][step]))
            uvs.append(page[next(place[i, k] for k in range(3) if (i, k) in place)])
            bones.append(weights[i])
        return lips[i, step]

    for a, b in ends:
        for step in range(2):
            quad = lip(a, step), lip(b, step), lip(b, step + 1), lip(a, step + 1)
            tris += [[quad[0], quad[2], quad[1]], [quad[0], quad[3], quad[2]]]
    parts.append((np.array(held), np.array(facing), np.array(tris), np.array(uvs), np.array(bones), 'lip'))

    def edges(side):
        own = np.where((kind == 3) & (np.sign(rest[:, 0]) == side))[0]
        own = own[np.argsort(rest[own, 2])]
        return smoothed(spots[own], 20)

    fronts = {side: edges(side) for side in (1, -1)}
    turns = np.linspace(0, 1, 91)
    begin = [np.arctan2(fronts[side][0][0], -(fronts[side][0][1] - 0.5)) for side in (1, -1)]
    angle = begin[0] + (begin[1] + 2 * np.pi - begin[0]) * turns
    ways = np.stack([np.sin(angle), -np.cos(angle), 0 * angle], 1)
    base = shell.ring(BAND, angle)
    under = shell.ring(HEM + 1, angle)
    rows, tall = [], []
    for down, out in ((-0.45, -0.35), (-0.1, -0.12), (0.35, 0.05), (1.1, 0.12), (2.0, 0.12), (3.0, 0.1), (4.0, 0.06), (4.7, 0), (5.0, -0.12), (5.1, -0.35), (4.9, -0.6), (3.6, -0.72)):
        share = smoothstep(0, 5, down)
        far = base + (np.minimum(under, base + 0.3) - 0.2 - base) * share + out
        for _ in range(6):
            far[1:-1] = (far[:-2] + 2 * far[1:-1] + far[2:]) / 4
        row = np.array([0, 0.5, BAND - down]) + ways * far[:, None]
        rows.append(row)
        tall.append(down)
    grid = np.array(rows)
    length = walked(grid[4], 91)[1]
    low, high = KNIT
    down = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(grid, axis=0), axis=2).mean(1))])
    flat = np.stack(np.meshgrid(0.004 + turns * 0.992, low + (high - low) * down / down[-1]), -1).reshape(-1, 2)
    knits = [('band', grid, flat, length, down)]

    outer = [walked(fronts[side], 200)[0] for side in (1, -1)]
    tops = [path[-1] for path in outer]
    loop = np.where((kind == 2))[0]
    turn = np.arctan2(spots[loop, 0], -spots[loop, 1]) % (2 * np.pi)
    loop = loop[np.argsort(turn)]
    path = np.concatenate([tops[0][None], spots[loop], tops[1][None]])
    path, length = walked(smoothed(path, 12), 73)
    path = smoothed(path, 6)
    inward = unit(np.stack([-path[:, 0], -(path[:, 1] - 0.3), 0 * path[:, 0]], 1))
    ends = smoothstep(0, 0.1, np.minimum(np.linspace(0, 1, 73), np.linspace(1, 0, 73)))
    tall = 0.72 + 0.28 * ends
    rows = []
    for up, inner in ((-0.35, 0.3), (0, 0.02), (0.5, -0.1), (1.3, 0), (2.2, 0.12), (3.1, 0.1), (3.8, 0.04), (4.15, 0.12), (4.25, 0.32), (4.05, 0.52), (3.0, 0.62), (1.4, 0.7), (-0.2, 0.95)):
        deep = inner if inner < 0.31 else 0.31 + (inner - 0.31) * ends
        rows.append(path + inward * np.reshape(deep, (-1, 1) if np.ndim(deep) else (1, 1)) + np.array([0, 0, 1]) * (up * tall)[:, None])
    grid = np.array(rows)
    low, high = COLLAR
    down = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(grid, axis=0), axis=2).mean(1))])
    flat = np.stack(np.meshgrid(0.004 + np.linspace(0, 1, 73) * 0.992, low + (high - low) * down / down[-1]), -1).reshape(-1, 2)
    knits.append(('collar', grid, flat, length, down))

    def lent(points):
        solid = sheet.Solid(rest, faces)
        _, _, owner, share = solid.nearest(points)
        return (weights[faces[owner]] * share[:, :, None]).sum(1)

    for name, grid, flat, _, _ in knits:
        points, index = grid.reshape(-1, 3), strip(grid)
        facing = facings(points, index)
        middle = np.array([0, 0.4, 0])
        shown = 5 * grid.shape[1]
        if ((points[:shown] * [1, 1, 0] - middle) * facing[:shown]).sum() < 0:
            index, facing = index[:, ::-1], -facing
        ties = lent(np.repeat(grid[2][None], len(grid), 0).reshape(-1, 3))
        parts.append((points, facing, index, flat, ties, name))

    zips = []
    for which, side in enumerate((1, -1)):
        line = np.concatenate([[knits[0][1][k][0 if side > 0 else -1] for k in (8, 6, 4, 3)], fronts[side], [knits[1][1][k][0 if side > 0 else -1] for k in (3, 5, 7)]])
        line = smoothed(walked(line, 60)[0], 5)
        ahead = unit(np.gradient(line, axis=0))
        out = np.stack([0 * line[:, 0], -1 + 0 * line[:, 0], 0 * line[:, 0]], 1)
        across = unit(np.cross(ahead, out)) * 1.0
        across *= np.sign(-side * across[:, :1])
        out = unit(np.cross(across, ahead))
        out *= np.where(out[:, 1:2] > 0, -1, 1)
        grid = np.array([line + across * a + out * o for a, o in ((-0.5, -0.05), (-0.3, 0.12), (0, 0.12), (0.12, 0.02), (0.42, 0.0), (0.46, 0.13), (0.86, 0.13), (0.9, 0.0), (0.88, -0.14), (0.3, -0.16), (-0.4, -0.22))])
        low, high = ZIP
        v = low + (high - low) * np.array([0, 0.09, 0.3, 0.38, 0.56, 0.6, 0.86, 0.9, 0.93, 0.97, 1])
        flat = np.stack(np.meshgrid(np.linspace(0.004, 0.996, 60), v), -1).reshape(-1, 2)
        points, index = grid.reshape(-1, 3), strip(grid)
        facing = facings(points, index)
        if (facing[:7 * 60] * np.tile(out, (7, 1))).sum() < 0:
            index, facing = index[:, ::-1], -facing
        zips.append((points, facing, index, flat, lent(np.repeat(line[None], len(grid), 0).reshape(-1, 3)), 'zip'))
    parts += zips
    top = np.mean([path[np.abs(path[:, 2] - CLOSED - 2).argmin()] for path in fronts.values()], 0) * [0, 1, 1]
    for middle, size in (([0, -0.2, 0], [0.42, 0.2, 0.55]), ([0, -0.42, -1.2], [0.22, 0.05, 0.95])):
        corners = np.array([[a, b, c] for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)], float)
        block, ways = [], []
        for axis in range(3):
            for sign in (-1, 1):
                own_ = corners[corners[:, axis] == sign]
                block += [own_[0], own_[1], own_[2], own_[3]]
                ways += [np.eye(3)[axis] * sign] * 4
        block, ways = np.array(block), np.array(ways)
        index = np.concatenate([[[k, k + 1, k + 2], [k + 1, k + 3, k + 2]] for k in range(0, 24, 4)])
        turned = (np.cross(block[index[:, 1]] - block[index[:, 0]], block[index[:, 2]] - block[index[:, 0]]) * ways[index[:, 0]]).sum(1) < 0
        index[turned] = index[turned][:, ::-1]
        points = top + middle + block * size
        flat = np.tile([0.5, ZIP[0] + (ZIP[1] - ZIP[0]) * 0.73], (24, 1)) + block[:, [2, 0]] * [0.0008, 0.0004]
        parts.append((points, ways, index, flat, lent(np.repeat(top[None], 24, 0)), 'pull'))
    say(f'parts {[(part[-1], len(part[2])) for part in parts]}')
    high = rest[:, 2]
    across = smoothstep(-6, 6, rest[:, 0])
    upper = smoothstep(110, 120, high)
    traits = np.stack([np.clip(moved / SWELL / 2 + 0.5, 0, 1), upper * across, upper * (1 - across), 1 - upper], 1)
    traits[:, 1:] *= (free > 0.001)[:, None]
    bake(parts, spots, rest, faces, shell, knits, (still, free, traits[keys[:, 0]]), say)


def slanted(height, used, pitch):
    out = []
    for axis in (1, 0):
        ahead, back = np.roll(height, -1, axis), np.roll(height, 1, axis)
        fore, aft = np.roll(used, -1, axis), np.roll(used, 1, axis)
        ahead, back = np.where(fore, ahead, height), np.where(aft, back, height)
        out.append((ahead - back) / np.maximum(fore.astype(int) + aft, 1) / pitch[1 - axis])
    return out


def bake(parts, spots, rest, faces, shell, knits, creases, say):
    points = np.concatenate([part[0] for part in parts])
    shift = np.cumsum([0] + [len(part[0]) for part in parts])
    index = np.concatenate([part[2] + at for part, at in zip(parts, shift)])
    facing = np.concatenate([part[1] for part in parts])
    page = np.concatenate([part[3] for part in parts])
    weights = np.concatenate([part[4] for part in parts])
    whole = sheet.Solid(points, index)
    shut = whole.shut(points, facing, 4.5, 40, 0.15)
    say('shade')

    normal = np.dstack([np.full((SIDE, SIDE), 0.5)] * 2)
    paint = np.full((SIDE, SIDE), 0.75)
    second = np.dstack([np.full((SPARE, SIDE), 0.5)] * 2 + [np.full((SPARE, SIDE), 0.75)])
    held, free, traits = creases
    names, first = [part[-1] for part in parts], {}
    for i, (own, out, tri, flat, _, name) in enumerate(parts):
        if name in first or name in ('lip', 'pull'):
            continue
        first[name] = i
        made = sheet.Sheet(own, out, tri, flat[tri], SIDE)
        corner = tri[made.owner]
        lit = (shut[shift[i]:shift[i + 1]][corner] * made.share).sum(1)
        at = made.at
        u, v = (made.where[1] + 0.5) / SIDE, (made.where[0] + 0.5) / SIDE
        if name == 'cloth':
            named = sheet.Solid(spots, faces)
            _, _, owner, share = named.nearest(at)
            before = (rest[faces[owner]] * share[:, :, None]).sum(1)
            depth, beside = shell.arm(before)
            raised, tone = panelled(before, depth, beside)
            place = before + (np.stack([noise(before, 2.4 / 5, k) for k in (21, 22, 23)], 1) - 0.5) * 1.6
            crumple = 1 - np.abs(noise(place * [0.6, 0.6, 1], 1.3, 31) - 0.5) * 2, 1 - np.abs(noise(place * [1, 1, 0.7], 0.6, 32) - 0.5) * 2, 1 - np.abs(noise(place * [0.8, 0.8, 1.2], 0.24, 33) - 0.5) * 2
            raised += (crumple[0] - 0.5) * 0.05 + (crumple[1] - 0.5) * 0.08 + (crumple[2] - 0.5) * 0.22
            worn, fine = noise(before, 0.32, 9), noise(before, 1.4, 4)
            proud = smoothstep(0.8, 1, lit)
            dirt = bump(before[:, 2] - BAND, 3.5) * 0.14 + bump(before[:, 2] - 103.5, 7) * bump(np.abs(before[:, 0]) - 11, 4) * 0.1 * (before[:, 1] < 0)
            tone = tone * (0.9 + 0.1 * proud + 0.08 * (worn - 0.5) + 0.07 * (fine - 0.5) - dirt * smoothstep(0.35, 0.75, worn) + 0.04 * proud * smoothstep(0.5, 0.9, worn))
            still, moved = folds(before)
            loose = (free[faces[owner]] * share).sum(1)
            raised += still * loose - (held[faces[owner]] * share).sum(1)
            tone *= 1 - 0.3 * smoothstep(0.02, -0.14, still * loose)
            moved = moved * loose
            deeper = raised + moved, tone * (1 - 0.42 * smoothstep(0.03, -0.3, moved)) * (1 + 0.05 * smoothstep(0.1, 0.3, moved))
        elif name in ('band', 'collar'):
            _, grid, _, long, down = knits[0 if name == 'band' else 1]
            low, high = KNIT if name == 'band' else COLLAR
            run, deep = u * long, (v - low) / (high - low) * down[-1]
            rib = 0.5 + 0.5 * np.cos(run * 2 * np.pi / 0.62)
            loops = np.abs((deep * 3.2 + np.abs((run / 0.31) % 1 - 0.5) * 0.9) % 1 - 0.5) * 2
            raised = rib ** 0.8 * 0.085 + loops * rib * 0.016
            tone = 1 - (0.42 * (1 - rib) + 0.1 * (1 - loops) - 0.06)
            stretch = noise(np.stack([run * 0.5, deep * 0.25, 0 * run], 1), 1, 5)
            tone *= 0.94 + 0.1 * stretch
            off = deep - 0.55
            tone *= 1 - 0.45 * bump(off, 0.16)
            raised -= 0.1 * bump(off, 0.16)
        else:
            run, wide = u * 72, (v - ZIP[0]) / (ZIP[1] - ZIP[0])
            teeth = smoothstep(0.55, 0.59, wide) * smoothstep(0.91, 0.87, wide)
            tooth = smoothstep(0.35, 0.6, np.abs((run / 0.42) % 1 - 0.5) * 2)
            weave = 0.5 + 0.5 * np.cos(run * 2 * np.pi / 0.28)
            stitch = bump(wide - 0.14, 0.035) * smoothstep(0.3, 0.6, np.abs((run * 2.4) % 1 - 0.5) * 2)
            raised = teeth * tooth * 0.1 + (1 - teeth) * weave * 0.012 + stitch * 0.04
            tone = np.where(teeth > 0.5, 0.35 + 1.0 * tooth, (0.82 + 0.08 * weave) * (1 + 0.35 * stitch) * np.where(wide > 0.36, 0.7, 1))
        across, upward = made.frame()
        a, b, c = (own[tri[:, k]] for k in range(3))
        ua, ub, uc = (flat[tri[:, k]] for k in range(3))
        area = (ub[:, 0] - ua[:, 0]) * (uc[:, 1] - ua[:, 1]) - (ub[:, 1] - ua[:, 1]) * (uc[:, 0] - ua[:, 0])
        area = np.where(np.abs(area) < 1e-12, 1e-12, area)[:, None]
        along = ((b - a) * (uc[:, 1:] - ua[:, 1:]) - (c - a) * (ub[:, 1:] - ua[:, 1:])) / area
        above = ((c - a) * (ub[:, :1] - ua[:, :1]) - (b - a) * (uc[:, :1] - ua[:, :1])) / area
        pitch = np.ones((SIDE, SIDE)), np.ones((SIDE, SIDE))
        for scale, value in zip(pitch, (along, above)):
            scale[made.where] = np.clip(np.linalg.norm(value, axis=1)[made.owner] / SIDE, 0.01, 0.4)

        def printed(raised, tone):
            height, used = np.zeros((SIDE, SIDE)), np.zeros((SIDE, SIDE), bool)
            height[made.where], used[made.where] = raised, True
            rise, climb = slanted(height, used, pitch)
            out = np.stack([-rise[made.where], -climb[made.where], np.ones(len(u))], 1)
            out /= np.linalg.norm(out, axis=1, keepdims=True)
            value = tone * (0.4 + 0.6 * np.clip(lit, 0, 1))
            return made.spread(np.stack([out[:, 0] * 0.5 + 0.5, out[:, 1] * 0.5 + 0.5, np.clip(value / 1.4, 0, 1)], 1), np.array([-1.0, -1, -1]))

        sheeted = printed(raised, tone)
        own = sheeted[:, :, 0] >= 0
        normal[own], paint[own] = sheeted[own][:, :2], sheeted[own][:, 2]
        if name == 'cloth':
            sheeted = printed(*deeper)[:SPARE]
            own = sheeted[:, :, 0] >= 0
            second[own] = sheeted[own]
    say(f"sheet {[round(float(paint[int(low * SIDE):int(high * SIDE)].mean() * 1.4), 3) for low, high in (PANELS, ZIP, KNIT, COLLAR)]}")
    picture, spare = sheet.webp('jacket', np.dstack([normal, paint]), 90), sheet.webp('moved', second, 88)
    trait = np.tile([0.5, 0, 0, 0], (len(points), 1))
    trait[:len(traits)] = traits
    order = np.argsort(-weights, axis=1)[:, :4]
    top = np.take_along_axis(weights, order, 1)
    top /= top.sum(1, keepdims=True)
    share = np.round(top * 255).astype(int)
    share[:, 0] += 255 - share.sum(1)
    turned = lambda held: np.stack([held[:, 0], held[:, 2], -held[:, 1]], 1)
    part = {'position': turned(points), 'normal': turned(facing), 'uv': np.stack([page[:, 0], 1 - page[:, 1]], 1), 'joints': np.where(share > 0, order, 0), 'weights': share, 'trait': trait, 'index': index.ravel()}
    sheet.ship(OUT, {'body': part}, {'color': picture, 'normal': spare}, {'bones': list(BONES)})
    say(f'{len(index)} triangles, {len(points)} spots, {OUT.stat().st_size} bytes')


if __name__ == '__main__':
    main()
