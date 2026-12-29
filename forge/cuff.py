import numpy as np

from drape import CUFF, GAP, LAST, curve, frames, limb, rounds
from field import bump, noise, smoothstep

RIBS = 76
SEAM = 2.2


def normals(spots):
    out = np.cross(np.gradient(spots, axis=0), np.roll(spots, -1, 1) - np.roll(spots, 1, 1))
    out /= np.linalg.norm(out, axis=2, keepdims=True) + 1e-9
    return out if (out * (spots - spots.mean(1, keepdims=True))).sum() > 0 else -out


def folds(u, turn, fore, seed):
    picks = np.random.default_rng(seed)
    knit = GAP + CUFF
    high = np.zeros((len(u), len(turn)))
    run = u[:, None]

    def fold(at, angle, arc, lean, wide, tall, bow):
        off = (turn[None] - angle + np.pi) % (2 * np.pi) - np.pi
        line = at + lean * off + bow * off ** 2
        far = (run - line) / wide
        crest = np.exp(-np.abs(far) ** 1.6) - 0.42 * np.exp(-(((run - line) / wide - 1.45) / 0.6) ** 2) - 0.42 * np.exp(-(((run - line) / wide + 1.45) / 0.6) ** 2)
        high[...] += crest * tall * np.exp(-np.abs(off / arc) ** 3)

    for k, at in enumerate(np.arange(knit + 0.9, knit + 7.5, 1.25)):
        for angle in np.arange(3) * 2.1 + picks.uniform(0, 2.1):
            fold(at + picks.normal(0, 0.35), angle + picks.normal(0, 0.3), picks.uniform(0.9, 1.6), picks.normal(0, 0.55), picks.uniform(0.42, 0.68), picks.uniform(0.2, 0.36) * (1 - k * 0.09), picks.normal(0, 0.25))
    for at in np.arange(knit + 7.5, LAST, 2.1):
        close = np.exp(-((at - fore) / 7) ** 2)
        for angle in np.arange(2) * np.pi + picks.uniform(0, np.pi):
            fold(at + picks.normal(0, 0.6), angle + picks.normal(0, 0.4), picks.uniform(1.0, 1.9), picks.choice([-1, 1]) * picks.uniform(0.5, 1.5), picks.uniform(0.6, 1.0), (0.2 + 0.26 * close) * picks.uniform(0.7, 1.2), picks.normal(0, 0.35))
    return high


def sleeve(wrist, elbow, shoulder, side, palm, rows=420, wide=380, seed=4):
    fore = np.linalg.norm(elbow - wrist)
    u = np.concatenate([np.linspace(GAP, GAP + CUFF, 120)[:-1], np.linspace(GAP + CUFF, LAST, rows - 119)])
    line = curve(wrist, elbow, shoulder, u)
    ahead, across, over = frames(line, side)
    broad, deep, dip, slide = limb(u, fore)
    way = np.sign(np.einsum('ij,j->i', over, palm))[:, None]
    line = line + over * way * dip[:, None] + across * slide[:, None]
    turn = np.arange(wide) / wide * 2 * np.pi
    free = smoothstep(GAP + CUFF, GAP + CUFF + 1.1, u)
    ease = 0.2 + free * (0.75 + 0.3 * bump(u - GAP - CUFF - 2.2, 2.2) + 0.45 * smoothstep(12, 24, u))
    spots = rounds(line, across, over, broad + ease, deep + ease, wide)
    out = normals(spots)
    place = np.stack([np.repeat(u[:, None], wide, 1), np.cos(turn) * 4.2 + 0 * u[:, None], np.sin(turn) * 4.2 + 0 * u[:, None]], -1).reshape(-1, 3)
    drift = (np.stack([noise(place, 0.42, seed + k) for k in (1, 2)], 1).reshape(rows, wide, 2) - 0.5)
    high = folds(u, turn, fore, seed)
    warped = np.empty_like(high)
    at = np.arange(rows)[:, None] + drift[..., 0] * 26
    low = np.clip(np.floor(at).astype(int), 0, rows - 2)
    part = np.clip(at - low, 0, 1)
    cols = np.arange(wide)[None]
    warped = high[low, cols] * (1 - part) + high[low + 1, cols] * part
    rough = lambda scale, k: 1 - 2 * np.abs(noise(place * [1, 0.75, 0.75], scale, seed + k) - 0.5).reshape(rows, wide)
    high = warped * 1.0 + (rough(0.9, 7) - 0.5) * 0.09 + (rough(2.1, 8) - 0.5) * 0.03
    high = high * free[:, None]
    knit = 1 - smoothstep(GAP + CUFF - 0.15, GAP + CUFF + 0.1, u)
    wander = np.interp(u, np.linspace(0, 8, 9), np.random.default_rng(2).normal(0, 0.012, 9))
    rib = (0.5 + 0.5 * np.cos((turn[None] + wander[:, None]) * RIBS)) ** 0.8
    pull = noise(place * [1, 0.7, 0.7], 0.7, 8).reshape(rows, wide) - 0.5
    waist = np.sin(np.clip((u - GAP) / CUFF, 0, 1) * np.pi)
    high = high + knit[:, None] * (rib * 0.05 - 0.05 + pull * 0.16 - waist[:, None] * 0.1)
    seam = bump(u - GAP - CUFF - 0.05, 0.12)[:, None]
    off = (turn - SEAM + np.pi) % (2 * np.pi) - np.pi
    row = bump(off * 5, 0.1)[None] * (1 - knit)[:, None]
    stitch = bump(off * 5 - 0.32, 0.05)[None] * (1 - knit)[:, None] * smoothstep(0.2, 0.5, np.abs((u * 2.9) % 1 - 0.5) * 2)[:, None]
    high = high - seam * 0.1 - row * 0.09 + stitch * 0.03
    lip = np.clip((GAP + 0.35 - u) / 0.35, 0, 1)
    high = high - (1 - np.sqrt(1 - lip ** 2 * 0.96))[:, None] * 0.22
    spots = spots + out * high[:, :, None]
    dark = np.clip(1 + np.minimum(warped, 0) * free[:, None] * 2.6 + np.maximum(warped, 0) * free[:, None] * 0.35, 0.35, 1.12)
    shade = dark * (1 - knit[:, None] * (1 - rib) * 0.42) * (1 - 0.45 * seam) * (1 - 0.35 * row) * (1 + 0.25 * stitch)
    return u, spots, normals(spots), shade
