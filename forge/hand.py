import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import numpy as np

from field import bump, carve, cone, egg, framed, join, smoothstep

DIGITS = ('thumb', 'index', 'middle', 'ring', 'little')
TIPS = (2.85, 2.5, 2.6, 2.5, 2.15)
GIRTH = (1.02, 1.0, 1.03, 0.96, 0.84)
REACH = (np.array([-13.2, -4.5, -8.5]), np.array([19.5, 7.5, 6.5]))


def soften(field, rounds):
    for _ in range(rounds):
        for axis in range(3):
            field = (np.roll(field, 1, axis) + field * 2 + np.roll(field, -1, axis)) / 4
    return field


class Hand:
    def __init__(self, body):
        home = body.bones['LHand']
        self.turn, self.home = home[:3, :3], home[:3, 3]
        self.joints = [[self.into(body.at(f'LFinger{digit}{joint}')) for joint in ('', '1', '2')] for digit in range(5)]
        self.frames = [[(self.turn.T @ body.bones[f'LFinger{digit}{joint}'][:3, :3]).T for joint in ('', '1', '2')] for digit in range(5)]
        for digit in range(5):
            self.joints[digit].append(self.joints[digit][2] + self.frames[digit][2][0] * TIPS[digit])
        self.elbow = self.into(body.at('LForearm'))

    def into(self, spots):
        return (np.asarray(spots) - self.home) @ self.turn * 100

    def out(self, spots):
        return np.asarray(spots) / 100 @ self.turn.T + self.home

    def local(self, spots, digit, joint):
        return (spots - self.joints[digit][joint]) @ self.frames[digit][joint].T

    def segment(self, spots, digit, joint, stations):
        local = self.local(spots, digit, joint)
        xs, *rows = zip(*stations)
        along = np.clip(local[:, 0], xs[0], xs[-1])
        wide, deep, rise = (np.interp(along, xs, row) for row in rows)
        past = local[:, 0] - along
        y, z = local[:, 1] - rise, local[:, 2]
        ring = np.sqrt((np.abs(y) / deep) ** 2.25 + (np.abs(z) / wide) ** 2.25 + 1e-9) ** (2 / 2.25)
        cap = np.sqrt(ring ** 2 + (past / np.minimum(wide, deep)) ** 2)
        size = np.sqrt(y ** 2 + z ** 2 + past ** 2)
        return np.where(size > 1e-3, size * (1 - 1 / np.maximum(cap, 1e-6)), -np.minimum(wide, deep))

    def digit(self, spots, digit):
        size = GIRTH[digit]
        longs = [np.linalg.norm(b - a) for a, b in zip(self.joints[digit], self.joints[digit][1:])]
        thumb = digit == 0
        parts = []
        if thumb:
            rows = [
                [(-0.4, 1.0, 1.05, 0.1), (longs[0] * 0.5, 1.02, 1.0, 0.1), (longs[0], 1.05, 1.02, 0.0)],
                [(0.0, 1.04, 1.0, 0.0), (longs[1] * 0.5, 0.92, 0.88, 0.04), (longs[1], 0.98, 0.84, 0.0)],
                [(0.0, 0.98, 0.84, 0.0), (longs[2] * 0.35, 1.02, 0.8, 0.04), (longs[2] * 0.6, 0.98, 0.72, 0.03), (longs[2] - 0.62, 0.86, 0.6, 0.0)],
            ]
        else:
            rows = [
                [(-0.2, 1.0, 1.1, 0.05), (longs[0] * 0.55, 0.93, 0.93, 0.04), (longs[0], 0.93, 0.87, 0.0)],
                [(0.0, 0.93, 0.87, 0.0), (longs[1] * 0.5, 0.84, 0.77, 0.04), (longs[1], 0.83, 0.71, 0.0)],
                [(0.0, 0.83, 0.71, 0.0), (longs[2] * 0.35, 0.83, 0.69, 0.04), (longs[2] * 0.6, 0.8, 0.64, 0.03), (longs[2] - 0.55, 0.7, 0.54, 0.0)],
            ]
        for joint, stations in enumerate(rows):
            parts.append(self.segment(spots, digit, joint, [(x, w * size, d * size, y * size) for x, w, d, y in stations]))
        whole = parts[0]
        for part in parts[1:]:
            whole = join(whole, part, 0.24 if thumb else 0.05)
        for joint, long in enumerate(longs):
            axes = self.frames[digit][joint]
            here = self.joints[digit][joint]
            if joint == 2:
                pulp = here + axes[0] * long * 0.5 + axes[1] * 0.2 * size
                whole = join(whole, egg(spots, pulp, axes, np.array([0.95, 0.54, 0.72]) * size), 0.2)
            elif not (thumb and joint == 0):
                pad = here + axes[0] * long * 0.5 + axes[1] * 0.3 * size
                whole = join(whole, egg(spots, pad, axes, np.array([long * 0.36, 0.62 * size, 0.72 * size])), 0.22)
            if joint:
                crown = here - axes[1] * (0.33 if joint == 1 else 0.2) * size * (0.7 if thumb else 1)
                whole = join(whole, egg(spots, crown, axes, np.array([0.66, 0.56, 0.76]) * size * (1 if joint == 1 else 0.84)), 0.45 if thumb else 0.2)
        return whole

    def core(self, spots):
        wrist = [np.array([0.4, 0.1, z]) for z in (-1.25, -0.35, 0.65, 1.5)]
        whole = None
        for digit in range(1, 5):
            knuckle = self.joints[digit][0]
            size = GIRTH[digit]
            bone = cone(spots, wrist[digit - 1], knuckle + np.array([-0.2, 0.2, 0]), 1.15, 1.08 * size)
            head = egg(spots, knuckle + np.array([0.0, -0.1, 0]), self.frames[digit][0], np.array([1.05, 1.06, 0.98]) * size)
            pad = egg(spots, knuckle + np.array([0.75, 0.72, 0]), self.frames[digit][0], np.array([1.2, 0.82, 1.02]) * size)
            part = join(join(bone, head, 0.35), pad, 0.5)
            whole = part if whole is None else join(whole, part, 0.7)
        whole = join(whole, egg(spots, np.array([5.0, 0.7, 0.75]), framed((1, 0.06, 0.05), (0, 0.22, 1)), np.array([5.2, 1.35, 3.1])), 0.6)
        for digit in range(1, 4):
            a, b = (self.joints[k][0] + self.frames[k][0][0] * 1.35 + self.frames[k][0][1] * 0.3 for k in (digit, digit + 1))
            whole = join(whole, cone(spots, a, b, 0.62, 0.62), 0.4)
        thumb = self.joints[0]
        lengthwise = framed(thumb[1] - np.array([1.2, 0.9, -1.6]), (0.4, -0.9, 0.0))
        whole = join(whole, egg(spots, np.array([3.35, 1.45, -2.35]), lengthwise, np.array([2.75, 1.5, 1.3])), 0.7)
        whole = join(whole, egg(spots, np.array([3.4, 1.35, 2.85]), framed((1, 0.12, 0.25), (0, 0, 1)), np.array([3.0, 1.25, 1.25])), 0.8)
        whole = join(whole, egg(spots, np.array([5.6, 0.55, -2.6]), framed((0.85, 0.05, 0.1), (0, 0, 1)), np.array([2.6, 0.8, 1.15])), 1.0)
        whole = carve(whole, egg(spots, np.array([5.3, 3.5, 0.75]), framed((1, 0, 0.12), (0, 0, 1)), np.array([3.3, 1.5, 1.5])), 1.0)
        return whole

    def arm(self, spots):
        rows = ((-13.5, 3.7, 3.0), (-9.5, 3.5, 2.7), (-5.5, 3.12, 2.3), (-2.2, 2.82, 1.95), (0.2, 2.6, 1.66), (1.6, 2.3, 1.2), (3.2, 1.6, 0.6))
        x = spots[:, 0]
        wide, deep = (np.interp(x, [row[0] for row in rows], [row[k] for row in rows]) for k in (1, 2))
        y = spots[:, 1] - np.interp(x, [-9.5, 0, 1.4], [0.8, 0.22, 0.25])
        z = spots[:, 2] - np.interp(x, [-9.5, 0, 1.4], [0.55, 0.28, 0.2])
        ring = np.sqrt((np.abs(y) / deep) ** 2.3 + (np.abs(z) / wide) ** 2.3 + 1e-9) ** (2 / 2.3)
        far = np.hypot(y, z) * (1 - 1 / np.maximum(ring, 1e-3))
        return np.maximum(far, x - 3.1)

    def solid(self, spots):
        whole = self.core(spots)
        tube = self.arm(spots)
        tube = join(tube, egg(spots, np.array([-2.2, -0.78, 2.15]), np.eye(3), np.array([1.3, 0.95, 0.95])), 0.7)
        whole = join(whole, tube, 1.3)
        for digit in range(5):
            whole = join(whole, self.digit(spots, digit), 0.85 if digit == 0 else 0.22)
        return whole

    def relief(self, spots):
        lift = np.zeros(len(spots))
        knuckles = [self.joints[digit][0] for digit in range(5)]
        for digit in range(1, 5):
            start, end = np.array([-0.6, 0, -0.5 + 0.32 * digit]), knuckles[digit]
            line = end[[0, 2]] - start[[0, 2]]
            share = np.clip((spots[:, [0, 2]] - start[[0, 2]]) @ line / (line @ line), 0, 1.0)
            far = np.linalg.norm(spots[:, [0, 2]] - start[[0, 2]] - np.outer(share, line), axis=1)
            lift += bump(far, 0.2 + 0.1 * share) * smoothstep(0.1, 0.75, share) * smoothstep(1.0, 0.93, share) * (0.055, 0.075, 0.06, 0.045)[digit - 1] * smoothstep(0.2, -0.3, spots[:, 1] - share * end[1])
        for z in (-0.25, 0.42):
            lift += bump(spots[:, 2] - z - 0.02 * spots[:, 0], 0.2) * (spots[:, 1] > 0.9) * smoothstep(0.6, -0.8, spots[:, 0]) * smoothstep(-8, -3, spots[:, 0]) * 0.09
        return lift

    def surface(self, step):
        low, high = REACH
        axes = [np.arange(a, b, step) for a, b in zip(low, high)]
        shape = tuple(len(axis) for axis in axes)
        field = np.empty(shape, np.float32)
        across = np.stack(np.meshgrid(axes[1], axes[2], indexing='ij'), -1).reshape(-1, 2)
        for i in range(0, shape[0], 12):
            xs = axes[0][i:i + 12]
            spots = np.concatenate([np.repeat(xs, len(across))[:, None], np.tile(across, (len(xs), 1))], 1)
            field[i:i + 12] = (self.solid(spots) - self.relief(spots) - 0.012).reshape(len(xs), shape[1], shape[2])
        field = soften(field, round(0.03 / step ** 2)) if step < 0.16 else field
        import openvdb

        volume = openvdb.FloatGrid(1.0)
        volume.copyFromArray(field)
        points, quads = volume.convertToQuads(0.0)
        return points * step + low, quads.astype(int)
