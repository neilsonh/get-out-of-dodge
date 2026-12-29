import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import numpy as np

import opened
import pack
import sheet
from body import Body
from field import bump, cells, layered, noise, smoothstep
from hand import GIRTH, Hand

HERE = Path(__file__).parent
PEOPLE = HERE.parent / 'towns/shared/people'
GLOVES = HERE.parent / 'game/src/worn/hands.glb'
NEAR = 0.012
TUCKS = (((8.1, -1.15), (3.4, -0.35)), ((8.3, 1.2), (3.2, 0.75)), ((7.6, 3.0), (3.2, 1.75)))


def stitched(off, run, high, tone, gap=0.16):
    high -= bump(off, 0.05) * 0.055
    high += bump(np.abs(off) - 0.16, 0.13) * 0.022
    thread = bump(np.abs(off) - gap, 0.035) * smoothstep(0.15, 0.45, np.abs((run * 3.4) % 1 - 0.5) * 2)
    high += thread * 0.014
    tone *= (1 - 0.5 * bump(off, 0.045)) * (1 + 0.35 * thread)


def leather(hand, spots, facing):
    fars = np.array([hand.digit(spots, digit) for digit in range(5)])
    own = fars.argmin(0)
    finger = smoothstep(0.25, -0.1, fars.min(0) - np.minimum(hand.core(spots), hand.arm(spots)))
    high, tone = np.zeros(len(spots)), np.ones(len(spots))
    dorsal = -facing[:, 1]
    wander = (noise(spots, 1.6, 3) - 0.5) * 0.5
    for digit in range(5):
        held = own == digit
        size = GIRTH[digit]
        long = [np.linalg.norm(b - a) for a, b in zip(hand.joints[digit], hand.joints[digit][1:])]
        locals_ = [hand.local(spots, digit, joint) for joint in range(3)]
        dorsal = np.where(held, dorsal * (1 - finger) - (facing @ hand.frames[digit][1][1]) * finger, dorsal)
        joint = np.where(locals_[2][:, 0] > 0, 2, np.where(locals_[1][:, 0] > 0, 1, 0))
        y = np.choose(joint, [one[:, 1] for one in locals_])
        z = np.choose(joint, [one[:, 2] for one in locals_])
        x = np.choose(joint, [locals_[0][:, 0], locals_[1][:, 0] + long[0], locals_[2][:, 0] + long[0] + long[1]])
        use = held & (finger > 0.5)
        part_high, part_tone = np.zeros(use.sum()), np.ones(use.sum())
        side = np.abs(z[use]) > 0.35 * size
        stitched(np.where(side, y[use] + 0.3 * size, 9.0), x[use], part_high, part_tone)
        fade = smoothstep(0.5, 1.0, finger[use])
        high[use] += part_high * fade
        tone[use] *= 1 + (part_tone - 1) * fade
        top = smoothstep(0.1, 0.6, dorsal)
        under = smoothstep(-0.05, -0.5, dorsal)
        for local, wide in ((locals_[1], 1.0), (locals_[2], 0.7)):
            for k, off in enumerate((-0.42, -0.2, 0.0, 0.2, 0.44)):
                line = bump(local[:, 0] - off * wide - wander * 0.35 - 0.25 * local[:, 2] ** 2 * np.sign(off), 0.06) * smoothstep(0.95, 0.4, np.abs(local[:, 2])) * held * finger
                high -= line * top * (0.01 if k % 2 else 0.018)
            for off in (-0.16, 0.02, 0.2):
                line = bump(local[:, 0] - off - wander * 0.3, 0.07) * held * finger
                high -= line * under * 0.045
                tone *= 1 - line * under * 0.22
    back = smoothstep(0.35, 0.75, -facing[:, 1]) * (1 - finger)
    for start, end in TUCKS:
        a, b = np.array(start), np.array(end)
        way = b - a
        share = np.clip((spots[:, [0, 2]] - a) @ way / (way @ way), 0, 1)
        gap = np.linalg.norm(spots[:, [0, 2]] - a - share[:, None] * way, axis=1)
        high += bump(gap, 0.1) * 0.05 * back
        high -= bump(gap - 0.2, 0.05) * 0.018 * back
        tone *= 1 + 0.12 * bump(gap, 0.08) * back - 0.25 * bump(gap - 0.19, 0.05) * back
    x = spots[:, 0]
    hem, turn = np.zeros(len(spots)), np.ones(len(spots))
    around = np.arctan2(spots[:, 1], spots[:, 2]) * 2.6
    stitched(x + 0.55, around, hem, turn)
    high += hem
    tone *= turn
    pinch = 1 - np.abs(noise(spots * [2.2, 0.7, 0.7], 1.0, 31) - 0.5) * 2
    creases = 1 - np.abs(noise(spots * [0.8, 1.1, 1.1], 1.1, 32) - 0.5) * 2
    high -= smoothstep(0.7, 1.0, pinch) * 0.02 * smoothstep(3.0, -0.5, x) * smoothstep(0.35, 0.7, noise(spots, 0.8, 41))
    high -= smoothstep(0.75, 1.0, creases) * 0.012 * smoothstep(0.4, 0.75, noise(spots, 0.7, 42))
    pebble = np.clip(cells(spots, 9.0, 5), 0, 0.6)
    high += smoothstep(0, 0.35, pebble) * 0.0035
    rub = smoothstep(0.45, 0.8, layered(spots, 0.9, 12)) * smoothstep(0.2, 0.8, dorsal)
    crown = np.zeros(len(spots))
    for digit in range(5):
        for joint in (0, 1):
            crown = np.maximum(crown, bump(np.linalg.norm(spots - hand.joints[digit][joint] + hand.frames[digit][joint][1] * 0.9, axis=1), 0.8))
    tone *= 0.9 + 0.1 * smoothstep(0, 0.3, pebble) + rub * 0.12 + crown * 0.22 + (noise(spots, 0.6, 6) - 0.5) * 0.12
    rough = 0.62 - rub * 0.08 - crown * 0.1 + (noise(spots, 2.0, 8) - 0.5) * 0.08
    return high, tone, rough


def main():
    side, out = int(sys.argv[-2]), Path(sys.argv[-1])
    pack.clear()
    hand = Hand(Body(PEOPLE / 'player.fbx'))
    spots, facing, uv, faces = opened.opened(GLOVES, hand)
    page = sheet.Sheet(spots, facing, faces, uv[faces], side)
    at, normal = page.at, page.normal
    across = np.cross(normal, np.where(np.abs(normal[:, :1]) > 0.9, [[0, 1, 0]], [[1, 0, 0]]))
    across /= np.linalg.norm(across, axis=1, keepdims=True)
    over = np.cross(normal, across)
    high, tone, rough = leather(hand, at, normal)
    bent = normal.copy()
    for way in (across, over):
        bent -= way * ((leather(hand, at + way * NEAR, normal)[0] - high) / NEAR)[:, None]
    bent /= np.linalg.norm(bent, axis=1, keepdims=True)
    color = np.array([0.05, 0.047, 0.044]) * tone[:, None]
    srgb = np.where(color <= 0.0031308, color * 12.92, 1.055 * np.maximum(color, 1e-9) ** (1 / 2.4) - 0.055)
    out.mkdir(exist_ok=True, parents=True)
    for name, held, fill in (('color', srgb, None), ('normal', page.bent(bent), np.array([0.5, 0.5, 1.0])), ('surface', np.stack([rough, 0 * rough, 0 * rough], 1), None)):
        (out / f'glove-{name}.webp').write_bytes(sheet.webp(name, page.spread(held, fill), 88 if name == 'normal' else 80))
    print('texels', len(at), flush=True)


main()
