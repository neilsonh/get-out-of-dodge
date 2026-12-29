import copy

import numpy as np

from field import cone, egg, join, smoothstep
from hand import Hand

MIRROR = np.array([1.0, 1.0, -1.0])
JOINTS = ('', '1', '2')


def spun(axis, angle):
    c, s = np.cos(angle), np.sin(angle)
    a, b = [(1, 2), (2, 0), (0, 1)][axis]
    out = np.eye(3)
    out[a, a], out[a, b], out[b, a], out[b, b] = c, -s, s, c
    return out


def framed(q):
    x, y, z, w = np.asarray(q, float) / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def turned(turn):
    axis = np.array([turn[2, 1] - turn[1, 2], turn[0, 2] - turn[2, 0], turn[1, 0] - turn[0, 1]])
    size = np.linalg.norm(axis)
    return np.arctan2(size, np.trace(turn) - 1), axis / max(size, 1e-9)


def leaning(way):
    way = np.asarray(way, float) / np.linalg.norm(way)
    axis = np.cross([1.0, 0, 0], way)
    skew = np.array([[0, -axis[2], axis[1]], [axis[2], 0, -axis[0]], [-axis[1], axis[0], 0]])
    return np.eye(3) + skew + skew @ skew / (1 + way[0])


class Flesh(Hand):
    def bent(self, rest, side, digits, tips, lean=None, last=-6.0):
        out = copy.copy(self)
        sign = np.diag(MIRROR if side == 'R' else np.ones(3))
        out.joints, out.frames = [], []
        out.last = last
        out.lean = np.eye(3) if lean is None else sign @ lean @ sign
        for digit in range(5):
            turn, at = np.eye(3), np.zeros(3)
            joints, frames = [], []
            for joint, tail in enumerate(JOINTS):
                spec = rest[f'{side}Finger{digit}{tail}']
                bend, spread, roll = digits[digit * 3 + joint]
                at = at + turn @ np.array(spec['at'])
                turn = turn @ framed(spec['turn']) @ spun(2, bend) @ spun(1, spread) @ spun(0, roll)
                joints.append(sign @ at)
                frames.append((sign @ turn @ sign).T)
            joints.append(joints[2] + frames[2][0] * tips[digit])
            out.joints.append(joints)
            out.frames.append(frames)
        return out

    def leaned(self, spots):
        far, axis = turned(self.lean)
        angle = far * smoothstep(1.6, -2.6, spots[:, 0])
        c, s = np.cos(-angle)[:, None], np.sin(-angle)[:, None]
        return spots * c + np.cross(axis, spots) * s + axis * (spots @ axis)[:, None] * (1 - c)

    def solid(self, spots):
        back = self.leaned(spots)
        whole = join(self.core(spots), self.arm(back), 1.3)
        whole = join(whole, egg(back, np.array([-2.2, -0.78, 2.15]), np.eye(3), np.array([1.3, 0.95, 0.95])), 0.7)
        whole = join(whole, cone(spots, np.array([0.3, 0.35, -1.75]), self.joints[0][1] - self.frames[0][0][0] * 0.5, 1.2, 0.98), 0.9)
        fingers = None
        for digit in range(1, 5):
            one = self.digit(spots, digit)
            root = self.local(spots, digit, 0)[:, 0]
            loose = 0.22 - 0.19 * smoothstep(1.2, 2.6, root)
            fingers = one if fingers is None else join(fingers, one, loose)
            whole = join(whole, one, 0.05 + 0.3 * smoothstep(2.6, 0.4, root))
        whole = np.minimum(whole, fingers)
        thumb = self.digit(spots, 0)
        root = self.local(spots, 0, 1)[:, 0]
        return np.maximum(join(whole, thumb, 0.12 + 0.9 * smoothstep(1.8, -1.2, root)), self.last - back[:, 0])

    def far(self, spots):
        return self.solid(spots) - self.relief(self.leaned(spots)) - 0.012

    def slope(self, spots, near=0.02):
        return np.stack([self.far(spots + way) - self.far(spots - way) for way in np.eye(3) * near], 1) / near / 2

    def settled(self, spots, edges, rounds=8, most=0.9):
        start, moved = spots, np.zeros_like(spots)
        a, b = edges.T
        near = np.maximum(np.bincount(np.r_[a, b], minlength=len(spots)), 1)[:, None]
        for i in range(rounds):
            here = start + moved
            slope = self.slope(here)
            size = np.maximum((slope ** 2).sum(1), 0.25)
            moved = moved - slope * (self.far(here) / size)[:, None]
            for _ in range(max(0, 5 - i)):
                total = np.zeros_like(moved)
                np.add.at(total, a, moved[b])
                np.add.at(total, b, moved[a])
                moved = (moved + total / near) / 2
            size = np.linalg.norm(moved, axis=1, keepdims=True)
            moved *= np.minimum(1, most / np.maximum(size, 1e-6))
        out = start + moved
        slope = self.slope(out)
        return out, slope / np.linalg.norm(slope, axis=1, keepdims=True)


def plain():
    return Flesh.__new__(Flesh)
