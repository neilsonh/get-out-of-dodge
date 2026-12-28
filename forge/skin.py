import numpy as np

from field import beside, bump, cells, cone, join, layered, noise, smoothstep, traced

LINES = (
    ([(7.7, -3.1), (6.7, -2.1), (5.3, -1.0), (3.6, -0.35), (1.9, -0.25), (0.7, -0.6)], 1.0),
    ([(7.6, -3.0), (6.9, -1.5), (6.2, 0.2), (5.3, 1.7), (4.3, 2.9)], 0.75),
    ([(9.1, -1.0), (8.4, 0.0), (7.7, 1.2), (7.2, 2.6), (6.9, 4.2)], 0.9),
    ([(1.6, 0.4), (3.4, 0.7), (5.6, 0.55), (7.4, 0.2)], 0.35),
    ([(6.4, 3.4), (5.9, 4.6)], 0.4),
    ([(5.2, 3.1), (4.6, 4.7)], 0.3),
    ([(0.15, -2.7), (0.35, -1.0), (0.3, 0.8), (0.05, 2.7)], 0.5),
    ([(-0.55, -2.8), (-0.3, -0.8), (-0.35, 0.9), (-0.6, 2.8)], 0.32),
)
VEINS = (
    ([(-7.5, 2.0), (-4, 1.6), (-0.5, 1.3), (2.2, 1.8), (4.8, 2.7), (7.0, 3.2)], 1.0),
    ([(2.2, 1.8), (4.2, 1.35), (6.3, 1.45), (7.9, 1.1)], 0.85),
    ([(-8, -1.0), (-4, -1.7), (-0.6, -2.0), (2.6, -1.4), (4.6, -0.6), (6.8, -0.9), (8.2, -1.2)], 0.9),
    ([(4.6, -0.6), (4.9, 0.6), (4.2, 1.35)], 0.55),
)


class Skin:
    def __init__(self, hand, tips):
        self.hand, self.tips = hand, tips
        self.lines = [(traced(path), deep) for path, deep in LINES]
        self.veins = [(traced(path), high) for path, high in VEINS]
        picks = np.random.default_rng(5)
        self.scratches = []
        for _ in range(46):
            start = np.array([picks.uniform(1.0, 8.2), picks.uniform(-3.2, 3.8)])
            turn = picks.normal(0.6 if start[1] < 0 else 1.35, 0.45)
            self.scratches.append((np.array([start, start + np.array([np.cos(turn), np.sin(turn)]) * picks.uniform(0.6, 1.9)]), picks.uniform(0.1, 0.3)))

    def read(self, spots, facing):
        hand = self.hand
        core = hand.core(spots)
        fars = np.array([hand.digit(spots, digit) for digit in range(5)])
        own = fars.argmin(0)
        digit = smoothstep(0.25, -0.12, fars.min(0) - np.minimum(core, hand.arm(spots)))
        locals_ = np.zeros((3, len(spots), 3))
        dorsal, size = np.zeros(len(spots)), np.zeros(len(spots))
        long = np.zeros((3, len(spots)))
        for k in range(5):
            held = own == k
            for joint in range(3):
                locals_[joint][held] = hand.local(spots[held], k, joint)
                long[joint][held] = np.linalg.norm(hand.joints[k][joint + 1] - hand.joints[k][joint])
            dorsal[held] = -(facing[held] @ hand.frames[k][1][1])
            size[held] = (1.2, 1.0, 1.04, 0.97, 0.84)[k]
        back = -facing[:, 1] * (1 - digit) + dorsal * digit
        return {'spots': spots, 'own': own, 'digit': digit, 'back': back, 'at': locals_, 'size': size, 'tip': np.array(self.tips)[own]}

    def nail(self, read):
        x, z = read['at'][2][:, 0], read['at'][2][:, 2]
        size, tip = read['size'], read['tip']
        half = np.array([0.6, 0.57]) * size[:, None]
        off = np.abs(np.stack([x - (tip - 0.56 * size), z], 1)) - half + 0.36 * size[:, None]
        far = np.linalg.norm(np.maximum(off, 0), axis=1) + np.minimum(off.max(1), 0) - 0.36 * size
        return np.where((read['back'] > 0.22) & (x > 0), far, 9.0) + 9.0 * (read['digit'] < 0.9)

    def detail(self, read):
        spots, digit, back, own = read['spots'], read['digit'], read['back'], read['own']
        first, last = read['at'][1], read['at'][2]
        top, under = smoothstep(0.15, 0.6, back), smoothstep(-0.1, -0.5, back)
        thumb = own == 0
        wander = (noise(spots, 2.6, 3) - 0.5) * 0.2 + (noise(spots, 7.0, 4) - 0.5) * 0.07
        strength = 0.55 + 0.9 * noise(spots, 2.2, 9)
        dents = np.zeros(len(spots))
        fold = np.zeros(len(spots))
        for local, offs, deep, wide in ((first, (-0.5, -0.3, -0.12, 0.06, 0.24, 0.42), 0.021, 0.04), (last, (-0.2, -0.05, 0.1, 0.24), 0.014, 0.032)):
            for i, off in enumerate(offs):
                bow = 0.32 * local[:, 2] ** 2 * np.sign(off or 1) * (abs(off) + 0.15)
                line = bump(local[:, 0] - off - bow - wander, wide) * smoothstep(0.86, 0.35, np.abs(local[:, 2]) + 0.12 * (i % 2)) * top * digit * strength
                dents += line * deep * (0.75 if i % 2 else 1)
                fold += line * 0.3
        palm = [(first, (-0.09, 0.08) if True else (), 0.04, 0.05), (last, (-0.02,), 0.034, 0.05)]
        for local, offs, deep, wide in palm:
            for off in offs:
                line = bump(local[:, 0] - off - wander * 0.6, wide) * under * digit
                dents += line * deep + bump(local[:, 0] - off, 0.16) * under * digit * 0.02
                fold += line * 0.5
        root = read['at'][0][:, 0] - np.where(own == 4, 1.75, 2.05)
        for off, share in ((-0.06, 1.0), (0.1, 0.6)):
            line = bump(root - off - wander * 0.6, 0.05) * under * digit * share * ~thumb
            dents += line * 0.036
            fold += line * 0.5
        flat = spots[:, [0, 2]] + np.stack([wander, np.roll(wander, 1) * 0], 1) * 0.35
        hollow = smoothstep(0.1, 0.45, spots[:, 1]) * smoothstep(0.05, -0.35, back) * (1 - digit)
        for path, deep in self.lines:
            far, share = beside(flat, path)
            ends = smoothstep(0, 0.12, share) * smoothstep(1, 0.86, share)
            broken = 0.35 + 1.0 * noise(spots, 1.9, 21)
            line = bump(far, 0.05 + 0.03 * noise(spots, 2.4, 23)) * hollow * ends * deep * broken
            dents += line * 0.036 + bump(far, 0.26) * hollow * ends * deep * 0.034
            fold += line * 0.2 + bump(far, 0.24) * hollow * ends * deep * 0.12
        for path, deep in self.scratches:
            far, share = beside(flat, path)
            line = bump(far, 0.026) * hollow * np.sin(np.pi * np.clip(share, 0, 1)) * deep
            dents += line * 0.03
            fold += line * 0.25
        veins = np.zeros(len(spots))
        outer = smoothstep(0.15, 0.7, back) * (1 - digit)
        for path, high in self.veins:
            far, share = beside(spots[:, [0, 2]] + np.stack([wander, wander], 1) * 0.8, path)
            veins = np.maximum(veins, bump(far, 0.19) * high * (0.45 + 0.8 * noise(spots, 0.8, 27)) * smoothstep(1, 0.85, share))
        veins *= outer
        weave = 1 - smoothstep(0.02, 0.2, cells(spots * np.array([1.25, 1, 0.85]) + wander[:, None] * 0.4, 8.5, 31))
        broad = 1 - smoothstep(0.02, 0.16, cells(spots, 4.2, 37))
        soft = cells(spots * np.array([0.8, 1, 1.3]), 11.0, 41)
        height = -dents + veins * 0.035 - (weave * 0.0042 + broad * 0.0032) * (0.35 + 0.65 * smoothstep(-0.2, 0.3, back)) - (1 - smoothstep(0, 0.25, soft)) * 0.0018
        height += (layered(spots, 1.6, 51) - 0.5) * 0.03
        nail = self.nail(read)
        hard = smoothstep(0.015, -0.02, nail)
        ridge = np.sin(last[:, 2] * 34 + noise(spots, 3, 61) * 4) * 0.0004
        height = height * (1 - hard) + hard * (0.012 + ridge - 0.012 * smoothstep(-0.1, -0.02, nail))
        height -= bump(nail - 0.015, 0.035) * 0.024
        height += bump(nail - 0.11, 0.07) * 0.014 * (last[:, 0] < read['tip'] - 0.35)
        return height, {'fold': np.clip(fold, 0, 1), 'veins': veins, 'hard': hard, 'nail': nail, 'weave': weave, 'wander': wander, 'top': top, 'under': under}

    def paint(self, read, extra, shut):
        spots, digit, back = read['spots'], read['digit'], read['back']
        first, last, root = read['at'][1], read['at'][2], read['at'][0]
        n = len(spots)
        tone = np.tile(np.array([0.765, 0.58, 0.475]), (n, 1))
        pale = np.array([0.835, 0.655, 0.56])
        inner = smoothstep(0.25, -0.35, back)[:, None]
        tone = tone * (1 - inner) + pale * inner
        mottled, broad = layered(spots, 1.1, 71), layered(spots, 0.38, 73)
        warm = smoothstep(0.35, 0.7, mottled) * 0.5 + smoothstep(0.35, 0.65, broad) * 0.35
        joints = bump(first[:, 0], 0.5) * extra['top'] * digit * 0.45 + bump(last[:, 0], 0.32) * extra['top'] * digit * 0.27
        joints += bump(np.linalg.norm(root * np.array([0.75, 0, 1]), axis=1), 0.85) * smoothstep(0.2, 0.7, back) * 0.4 * (read['own'] > 0)
        tips = smoothstep(0.5, 1.7, last[:, 0]) * digit * (0.25 + 0.4 * inner[:, 0])
        pads = extra['under'] * (1 - digit) * (bump(np.linalg.norm(spots - np.array([3.4, 2.6, -2.8]), axis=1), 1.9) + bump(np.linalg.norm(spots - np.array([3.6, 2.4, 3.0]), axis=1), 1.8) + bump(spots[:, 0] - 9.3, 0.9)) * 0.6
        red = np.clip(warm * 0.45 + joints + tips + pads, 0, 1.4)[:, None]
        tone = tone * (1 - red + red * np.array([0.985, 0.8, 0.77]))
        yellow = smoothstep(0.55, 0.75, layered(spots, 0.7, 77))[:, None] * 0.35
        tone = tone * (1 - yellow + yellow * np.array([1.0, 0.99, 0.88]))
        veins = extra['veins'][:, None] * 0.24
        tone = tone * (1 - veins + veins * np.array([0.8, 0.89, 0.93]))
        fold = extra['fold'][:, None]
        tone = tone * (1 - fold * 0.55 + fold * 0.55 * np.array([0.72, 0.5, 0.44]))
        tone = tone * (1 - extra['weave'][:, None] * 0.075)
        spotted = np.zeros(n)
        picks = cells(spots, 1.7, 83)
        spotted = smoothstep(0.75, 0.95, noise(spots, 6.5, 85)) * smoothstep(0.1, 0.5, back) * smoothstep(0.4, 0.7, picks)
        tone = tone * (1 - spotted[:, None] * 0.28 * np.array([0.6, 0.9, 1.0]))
        nail, hard = extra['nail'], extra['hard'][:, None]
        size, tip = read['size'], read['tip']
        moon = smoothstep(0.34, 0.26, np.hypot((last[:, 0] - tip + 1.2 * size) * 1.0, last[:, 2] * 0.72) / size)[:, None]
        edge = smoothstep(-0.09, -0.05, last[:, 0] - tip + 0.02 * np.cos(last[:, 2] * 5))[:, None]
        plate = np.array([0.8, 0.575, 0.52]) * (1 - moon * 0.6) + np.array([0.87, 0.74, 0.69]) * moon * 0.6
        plate = plate * (1 - edge) + np.array([0.85, 0.79, 0.7]) * edge
        tone = tone * (1 - hard) + plate * hard * (0.97 + 0.05 * mottled[:, None])
        rim = bump(nail - 0.012, 0.035)[:, None] * digit[:, None]
        tone = tone * (1 - rim * 0.3 + rim * 0.3 * np.array([0.55, 0.36, 0.3]))
        grime = np.clip((1 - shut) * 1.2 + fold[:, 0] * 0.35, 0, 1) * smoothstep(0.35, 0.65, layered(spots, 0.9, 91))
        tone = tone * (1 - grime[:, None] * 0.3 * np.array([0.7, 0.85, 1.0]))
        tone = tone * (0.955 + 0.09 * layered(spots, 6, 95))[:, None]
        rough = 0.56 + 0.1 * (layered(spots, 1.3, 97) - 0.5) - 0.05 * inner[:, 0] - 0.05 * tips + 0.1 * joints + 0.1 * fold[:, 0] + 0.07 * extra['weave']
        rough = rough * (1 - hard[:, 0]) + (0.33 + 0.1 * mottled) * hard[:, 0]
        thin = np.clip(tips * 0.9 + digit * 0.35 + bump(spots[:, 2] + 3.3, 1.0) * bump(spots[:, 0] - 6.6, 1.6) * 0.7, 0, 1) * (1 - hard[:, 0] * 0.7)
        return np.clip(tone, 0, 1), np.clip(rough, 0.2, 0.95), thin
