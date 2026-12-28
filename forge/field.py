import numpy as np


def smoothstep(low, high, value):
    part = np.clip((value - low) / (high - low), 0, 1)
    return part * part * (3 - 2 * part)


def bump(value, wide):
    return np.exp(-(value / wide) ** 2)


def join(a, b, soft):
    part = np.clip(0.5 + 0.5 * (b - a) / soft, 0, 1)
    return b + (a - b) * part - soft * part * (1 - part)


def carve(a, b, soft):
    return -join(-a, b, soft)


def cone(spots, start, end, first, last):
    line = end - start
    long = np.linalg.norm(line)
    line = line / long
    away = spots - start
    share = np.clip(away @ line / long, 0, 1)
    return np.linalg.norm(away - np.outer(share * long, line), axis=1) - (first + (last - first) * share)


def egg(spots, middle, axes, sizes):
    local = (spots - middle) @ np.asarray(axes).T
    far = np.linalg.norm(local / sizes, axis=1)
    steep = np.linalg.norm(local / np.square(sizes), axis=1)
    return far * (far - 1) / np.maximum(steep, 1e-6)


def framed(along, across):
    x = np.asarray(along, float) / np.linalg.norm(along)
    z = np.asarray(across, float) - x * (np.asarray(across, float) @ x)
    z /= np.linalg.norm(z)
    return np.array([x, np.cross(z, x), z])


def scattered(cells, seed, count=1):
    held = (cells[:, 0].astype(np.int64) * 73856093) ^ (cells[:, 1].astype(np.int64) * 19349663) ^ (cells[:, 2].astype(np.int64) * 83492791) ^ (seed * 2654435761)
    out = []
    for i in range(count):
        mixed = (held + i * 1013904223) & 0xFFFFFFFF
        mixed = ((mixed ^ (mixed >> 15)) * 0x2C1B3C6D) & 0xFFFFFFFF
        mixed = ((mixed ^ (mixed >> 12)) * 0x297A2D39) & 0xFFFFFFFF
        out.append(((mixed ^ (mixed >> 15)) & 0xFFFFFF) / 0x1000000)
    return np.stack(out, 1)


def noise(spots, scale, seed=0):
    at = spots * scale
    base = np.floor(at)
    part = at - base
    part = part * part * (3 - 2 * part)
    total = np.zeros(len(spots))
    for corner in np.ndindex(2, 2, 2):
        corner = np.array(corner)
        weight = np.prod(np.where(corner, part, 1 - part), axis=1)
        total += weight * scattered(base + corner, seed)[:, 0]
    return total


def layered(spots, scale, seed=0, count=4, fade=0.55):
    total, sum_ = np.zeros(len(spots)), 0
    for i in range(count):
        total += noise(spots, scale * 2 ** i, seed + i * 17) * fade ** i
        sum_ += fade ** i
    return total / sum_


def cells(spots, scale, seed=0):
    at = spots * scale
    base = np.floor(at)
    first, second = np.full(len(spots), 9.0), np.full(len(spots), 9.0)
    for corner in np.ndindex(3, 3, 3):
        cell = base + np.array(corner) - 1
        far = np.linalg.norm(cell + scattered(cell, seed, 3) - at, axis=1)
        nearer = far < first
        second = np.where(nearer, first, np.minimum(second, far))
        first = np.where(nearer, far, first)
    return second - first


def traced(points, count=60):
    points = np.asarray(points, float)
    held = np.concatenate([points[:1] * 2 - points[1:2], points, points[-1:] * 2 - points[-2:-1]])
    out = []
    for i in range(len(points) - 1):
        a, b, c, d = held[i:i + 4]
        for t in np.linspace(0, 1, count // (len(points) - 1), endpoint=False):
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [points[-1]])


def beside(flat, path):
    best, share = np.full(len(flat), 1e9), np.zeros(len(flat))
    for i in range(len(path) - 1):
        a, b = path[i], path[i + 1]
        line = b - a
        t = np.clip((flat - a) @ line / (line @ line), 0, 1)
        far = np.linalg.norm(flat - a - np.outer(t, line), axis=1)
        nearer = far < best
        best = np.where(nearer, far, best)
        share = np.where(nearer, (i + t) / (len(path) - 1), share)
    return best, share
