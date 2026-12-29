import json
import sys
from pathlib import Path

import numpy as np
import torch

sys.path.insert(0, str(Path(__file__).parent))
import grasp

HERE = Path(__file__).parent
JOINTS = HERE / 'joints.json'
TABLE = HERE.parent / 'game/src/arsenal/grips.ts'
MADE = HERE / 'grips.json'
GLOVES = HERE.parent / 'game/src/worn/hands.glb'
KEYS = {
    'under': ['mounts', 'middle', 'heel'] + [(digit, joint) for digit in range(1, 5) for joint in (1, 2)] + [(0, 2)],
    'behind': ['mounts', 'middle', 'web'] + [(digit, joint) for digit in range(2, 5) for joint in (1, 2)] + [(0, 2)],
    'around': ['mounts'] + [(digit, joint) for digit in range(1, 5) for joint in (1, 2)] + [(0, 2)],
    'hook': [(1, 2), (2, 2), (0, 2)],
    'flat': ['mounts', 'middle'],
    'pinch': [(0, 2), (1, 2)],
    'over': ['mounts'] + [(digit, 2) for digit in range(1, 5)],
    'support': ['mounts', 'middle'] + [(digit, 2) for digit in range(1, 5)] + [(0, 2)],
}
CLOSED = [[0, 0, 0], [0.2, 0, 0], [0.2, 0, 0]] + [[0.7, 0, 0], [0.8, 0, 0], [0.4, 0, 0]] * 4
OPEN = [[0, 0, 0], [0.1, 0, 0], [0.1, 0, 0]] + [[0.12, 0, 0], [0.18, 0, 0], [0.1, 0, 0]] * 4
WIDE = CLOSED[:3] + [[0.3, 0, 0], [0.45, 0, 0], [0.25, 0, 0]] * 4
POINTED = CLOSED[:3] + [[0.1, 0, 0], [0, 0, 0], [0, 0, 0]] + CLOSED[6:]


def under(z, middle=38, thumb=(18, 60), far=(-26, 40), **more):
    return {'kind': 'under', 'palm': [26, middle - 28, z], 'along': [-0.72, -0.28, 0.63], 'across': [0.5, 0.4, 0.77], 'arm': [-0.3, 0.67, 0.68],
            'goals': [(0, [*thumb, z + 30], 30), (1, [*far, z + 40], 20)], 'firm': 3, 'loose': 0.7, **more}


def behind(palm=(-27, -26, -14), thumb=(17, -14, 12), **more):
    return {**{'kind': 'behind', 'palm': list(palm), 'along': [-0.45, -0.18, 0.87], 'across': [0, 0.97, 0.25], 'arm': [0.1, 0.2, 0.95], 'digits': POINTED,
            'goals': [(0, list(thumb), 60)], 'pads': {'web': 1.0, 'ball': 0.6, 'heel': 0.3}, 'fingers': {1: (0, 0, 0)}, 'loose': 0.7}, **more}


def stocked(palm, thumb):
    return behind(palm, thumb, along=[0.25, -0.42, 0.87], across=[0.1, 0.88, 0.46], arm=[0.1, 0.3, 0.95], pads={'web': 0.4, 'mounts': 1.0, 'middle': 1.0, 'heel': 0, 'ball': 0})


def around(palm, along=(-0.25, 0.1, 0.96), across=(0, 1, 0), **more):
    return {'kind': 'around', 'palm': list(palm), 'along': list(along), 'across': list(across), 'arm': [-0.35, 0.5, 0.78], 'digits': CLOSED, 'firm': 2, 'loose': 0.7, **more}


def hooked(palm, along, across, goals, arm=(-0.45, 0.3, 0.84)):
    return {**around(palm, along, across), 'kind': 'hook', 'arm': list(arm), 'goals': goals, 'pads': dict.fromkeys(('mounts', 'middle', 'heel', 'ball'), 0), 'fingers': {3: (0, 0.2, 0.4), 4: (0, 0.1, 0.2)}}


def flat(palm, along, across, arm):
    return {**around(palm, along, across), 'kind': 'flat', 'arm': list(arm), 'digits': OPEN, 'pads': {'mounts': 1.0, 'middle': 1.0, 'heel': 0, 'ball': 0}, 'fingers': {digit: (0, 0, 0) for digit in range(1, 5)}, 'loose': 0.2}


def knob(tip, high, ahead):
    out = 1 if tip > 0 else -1
    size = abs(tip)
    place = lambda x, y, z: [out * (size + x), high + y, ahead + z]
    spec = hooked(place(23, -12, -1), [-0.68 * out, 0.28, 0.68], [0.05 * out, 0.95, -0.3], [(0, place(-11, 8, -13), 30), (1, place(-15, 4, 12), 15), (2, place(-13, -10, 10), 15)], arm=(-0.3 * out, 0.62, 0.72))
    return {**spec, 'side': 'L' if out > 0 else 'R'}


NO_PALM = dict.fromkeys(('mounts', 'middle', 'heel', 'ball'), 0)


def topped(top, z):
    return {**around([36, top + 20, z], [-0.9, -0.1, 0.42], [-0.3, 0.2, -0.93]), 'kind': 'hook', 'arm': [-0.4, 0.72, 0.56], 'goals': [(1, [0, top, z], 20), (2, [-4, top - 4, z + 6], 20), (0, [10, top - 2, z - 22], 20)], 'pads': NO_PALM, 'fingers': {3: (0, 0.2, 0.4), 4: (0, 0.1, 0.2)}}


def propped(thumb):
    return {**around([42, -34, 5], along=[-0.6, -0.2, 0.77], across=[0.1, 0.95, 0.3]), 'kind': 'support', 'gripped': True, 'arm': [-0.35, 0.58, 0.74], 'goals': [(0, list(thumb), 40), (4, [-30, -72, -16], 25), (3, [-32, -52, -8], 15)]}


def heeled(bottom, z):
    return {**around([29, bottom - 22, z], along=[-0.35, 0.3, 0.89]), 'kind': 'pinch', 'goals': [(0, [12, bottom + 4, z - 13], 40), (1, [-11, bottom + 4, z + 14], 40)], 'fingers': {3: (0, 0.2, 0.4), 4: (0, 0.1, 0.2)}, 'pads': NO_PALM}


def racking(top, z=-18):
    return {**around([6, top + 22, z], [-0.95, -0.05, 0.3], [-0.28, 0.1, -0.95]), 'kind': 'over', 'arm': [-0.55, 0.55, 0.62], 'gripped': True}


def dropped(piece, palm, goals):
    return {**around(palm, along=[-0.5, -0.35, 0.79], across=[-0.7, 0.7, 0]), 'kind': 'pinch', 'loose piece': piece, 'arm': [-0.45, 0.35, 0.82], 'goals': goals, 'fingers': {3: (0, 0.3, 0.5), 4: (0, 0.3, 0.5)}, 'pads': NO_PALM}


def breeched(piece, palm, goals):
    return {**dropped(piece, palm, goals), 'along': [-0.42, 0.42, 0.8], 'across': [-0.25, 0.82, -0.5], 'arm': [-0.35, 0.62, 0.7]}


def cradled(wide, bottom, z):
    up = bottom + 38
    return {**around([16, bottom - 14, z], along=[-0.72, -0.12, 0.68], across=[0.6, 0.3, 0.74]), 'digits': WIDE, 'arm': [-0.3, 0.67, 0.68], 'count': 32,
            'goals': [(0, [wide + 1, up - 6, z + 22], 30), (1, [-wide - 1, up, z + 34], 25), (2, [-wide - 1, up + 4, z + 14], 20), (3, [-wide - 1, up, z - 6], 10)]}


def lidded(middle, top, z=-50):
    return {**racking(top, z), 'palm': [middle, top + 22, z], 'arm': [-0.5, 0.6, 0.62], 'gripped': False}


CURVED = {'along': [-0.25, 0.35, 0.9], 'across': [0, 0.94, -0.34]}
TWINNED = {'along': [-0.25, 0.12, 0.96]}
SHELL = {**around([8, -46, -40], along=[-0.2, 0.3, 0.93], across=[0.97, 0.1, 0.18]), 'kind': 'pinch', 'loose piece': 'shell', 'arm': [-0.35, 0.5, 0.79], 'goals': [(0, [11, 2, -4], 40), (1, [-10, 2, 12], 40), (2, [-9, -5, 2], 15)], 'fingers': {3: (0, 0.3, 0.5), 4: (0, 0.3, 0.5)}, 'pads': dict.fromkeys(('mounts', 'middle', 'heel', 'ball'), 0)}


GUNS = {
    'mp5': {
        'L': under(236), 'R': behind(), 'off': [-20, 22, 62], 'trigger': [3, -1, 47],
        'mag': around([28, -112, 112]),
        'extended': around([70, -92, 112], along=[-0.6, 0.25, 0.76], across=[0.2, 0.95, -0.2]),
        'taped': around([52, -94, 114], along=[-0.25, 0.12, 0.96], goals=[(0, [34, -72, 92], 25)]),
        'pull': hooked([70, 66, 318], [-0.68, 0.28, 0.68], [0.05, 0.95, -0.3], [(0, [34, 80, 297], 30), (1, [18, 82, 316], 15), (2, [24, 70, 316], 15)], arm=(-0.3, 0.62, 0.72)),
    },
    'm4': {
        'L': under(232, 44, thumb=(27, 58), far=(-28, 44)), 'R': behind(), 'off': [-20, 22, 58], 'trigger': [3, 0, 43],
        'mag': around([29, -95, 104]),
        'extended': around([39, -105, 108]),
        'taped': around([53, -95, 110], goals=[(0, [35, -72, 88], 25)]),
        'slap': flat([33, 32, 54], [0.04, 0.42, 0.9], [0, 1, -0.4], (-0.3, 0.62, 0.72)),
    },
    'ak47': {
        'L': under(240, 32, thumb=(23, 48), far=(-23, 34)), 'R': behind(), 'off': [-20, 24, 62], 'trigger': [3, 0, 48],
        'mag': around([32, -105, 148], along=[-0.25, 0.35, 0.9], across=[0, 0.94, -0.34]),
        'extended': around([32, -125, 158], along=[-0.25, 0.35, 0.9], across=[0, 0.94, -0.34]),
        'taped': around([61, -120, 155], along=[-0.25, 0.12, 0.96]),
        'pull': {**hooked([-66, 46, 128], [0.68, 0.28, 0.68], [-0.05, 0.95, -0.3], [(0, [-32, 66, 116], 30), (1, [-28, 62, 141], 15), (2, [-30, 48, 139], 15)], arm=(0.3, 0.62, 0.72)), 'side': 'R'},
    },
    'uzi': {
        'L': under(126, 30, thumb=(24, 50), far=(-24, 32)), 'R': behind((-31, -26, -6), thumb=(23, -14, 18)), 'off': [-25, 22, 68], 'trigger': [3, -1, 53],
        'mag': around([29, -150, -2]),
        'extended': around([29, -190, -2]),
        'taped': around([54, -165, 2], goals=[(0, [36, -145, -20], 25)]),
        'pull': {**around([36, 112, 92], [-0.9, -0.1, 0.42], [-0.3, 0.2, -0.93]), 'kind': 'hook', 'arm': [-0.4, 0.72, 0.56], 'goals': [(1, [0, 92, 95], 20), (2, [-4, 88, 97], 20), (0, [10, 90, 70], 20)], 'pads': dict.fromkeys(('mounts', 'middle', 'heel', 'ball'), 0), 'fingers': {3: (0, 0.2, 0.4), 4: (0, 0.1, 0.2)}},
    },
    'm1911': {
        'R': behind((-27, -28, -36), thumb=(17, 4, 6)), 'off': [-17, 24, 58], 'trigger': [3, 0, 39],
        'L': {**around([42, -34, 6], along=[-0.6, -0.2, 0.77], across=[0.1, 0.95, 0.3]), 'kind': 'support', 'gripped': True, 'arm': [-0.35, 0.58, 0.74], 'goals': [(0, [17, 16, 44], 40)]},
        'mag': {**around([26, -130, -36], along=[-0.35, 0.3, 0.89]), 'kind': 'pinch', 'goals': [(0, [9, -104, -48], 40), (1, [-6, -104, -22], 40)], 'fingers': {3: (0, 0.2, 0.4), 4: (0, 0.1, 0.2)}, 'pads': dict.fromkeys(('mounts', 'middle', 'heel', 'ball'), 0)},
        'extended': around([24, -158, -56]),
        'quick': {**around([28, -144, -38], along=[-0.35, 0.3, 0.89]), 'kind': 'pinch', 'goals': [(0, [9, -119, -52], 40), (1, [-6, -119, -22], 40)], 'fingers': {3: (0, 0.2, 0.4), 4: (0, 0.1, 0.2)}, 'pads': dict.fromkeys(('mounts', 'middle', 'heel', 'ball'), 0)},
        'pull': {**around([6, 84, -18], [-0.95, -0.05, 0.3], [-0.28, 0.1, -0.95]), 'kind': 'over', 'arm': [-0.55, 0.55, 0.62], 'gripped': True},
    },
    'glock': {
        'R': behind((-25, -28, -40), thumb=(16, 4, 4)), 'off': [-16, 24, 58], 'trigger': [3, 1, 40],
        'L': {**around([42, -34, 4], along=[-0.6, -0.2, 0.77], across=[0.1, 0.95, 0.3]), 'kind': 'support', 'gripped': True, 'arm': [-0.35, 0.58, 0.74], 'goals': [(0, [16, 16, 42], 40), (4, [-30, -72, -16], 25), (3, [-32, -52, -8], 15)]},
        'mag': {**around([30, -141, -50], along=[-0.35, 0.3, 0.89]), 'kind': 'pinch', 'goals': [(0, [14, -115, -62], 40), (1, [-13, -115, -34], 40)], 'fingers': {3: (0, 0.2, 0.4), 4: (0, 0.1, 0.2)}, 'pads': dict.fromkeys(('mounts', 'middle', 'heel', 'ball'), 0)},
        'extended': around([28, -178, -62]),
        'quick': {**around([32, -150, -50], along=[-0.35, 0.3, 0.89]), 'kind': 'pinch', 'goals': [(0, [14, -126, -64], 40), (1, [-14, -126, -34], 40)], 'fingers': {3: (0, 0.2, 0.4), 4: (0, 0.1, 0.2)}, 'pads': dict.fromkeys(('mounts', 'middle', 'heel', 'ball'), 0)},
        'pull': {**around([6, 87, -18], [-0.95, -0.05, 0.3], [-0.28, 0.1, -0.95]), 'kind': 'over', 'arm': [-0.55, 0.55, 0.62], 'gripped': True},
    },
    'trench': {
        'L': under(240, 17, thumb=(22, 34), far=(-22, 20)), 'R': stocked((-24, -4, -84), (14, 30, -52)), 'off': [-19, 4, 36], 'trigger': [3, -16, 21],
        'round': SHELL,
    },
    'spas12': {
        'L': under(268, 13, thumb=(25, 28), far=(-25, 14)), 'R': behind((-25, -28, -30), thumb=(18, -12, 0)), 'off': [-20, 20, 60], 'trigger': [3, -6, 45],
        'round': SHELL,
    },
    'kar98': {
        'L': under(232, 36, thumb=(21, 50), far=(-21, 38)), 'R': stocked((-26, -4, -80), (15, 26, -50)), 'off': [-22, -2, 38], 'trigger': [3, -24, 23],
        'round': {**around([-44, 48, -30], along=[0.72, -0.45, 0.52], across=[-0.5, 0.1, -0.86]), 'kind': 'pinch', 'side': 'R', 'loose piece': 'cartridge', 'arm': [0.35, 0.5, 0.79], 'goals': [(0, [-6, 2, -34], 40), (1, [6, 2, -10], 40)], 'fingers': {3: (0, 0.3, 0.5), 4: (0, 0.3, 0.5)}, 'pads': dict.fromkeys(('mounts', 'middle', 'heel', 'ball'), 0)},
        'pull': {**hooked([-82, -4, -72], [0.55, 0.3, 0.78], [-0.05, 0.95, -0.3], [(0, [-44, 16, -46], 25), (1, [-46, 14, -24], 25), (2, [-52, -2, -26], 15)], arm=(0.3, 0.62, 0.72)), 'side': 'R'},
    },
    'm16': {
        'L': under(254, 46, thumb=(26, 58), far=(-26, 44)), 'R': behind(), 'off': [-20, 22, 58], 'trigger': [3, 0, 43],
        'mag': around([29, -95, 100]),
        'extended': around([29, -115, 104]),
        'taped': around([53, -95, 104], goals=[(0, [35, -72, 84], 25)]),
        'slap': flat([33, 32, 54], [0.04, 0.42, 0.9], [0, 1, -0.4], (-0.3, 0.62, 0.72)),
    },
    'fal': {
        'L': under(280, 53, thumb=(25, 66), far=(-25, 52)), 'R': behind(), 'off': [-20, 24, 62], 'trigger': [3, 0, 47],
        'mag': around([31, -72, 122]),
        'extended': around([32, -108, 124]),
        'taped': around([60, -84, 118], **TWINNED),
        'pull': knob(47, 54, 150),
    },
    'stg44': {
        'L': under(246, 50, thumb=(21, 64), far=(-21, 50)), 'R': behind(), 'off': [-21, 22, 58], 'trigger': [3, -2, 44],
        'mag': around([29, -108, 116], **CURVED),
        'extended': around([29, -125, 110], **CURVED),
        'taped': around([55, -112, 112], **TWINNED),
        'pull': knob(44, 64, 108),
    },
    'thompson': {
        'L': under(226, 34, thumb=(21, 50), far=(-21, 36)), 'R': behind(), 'off': [-20, 20, 60], 'trigger': [3, -3, 46],
        'mag': around([26, -98, 84]),
        'extended': around([93, -88, 92], along=[-0.2, 0.05, 0.98], digits=WIDE, count=32, goals=[(0, [66, -70, 64], 30), (1, [54, -78, 135], 25), (2, [56, -98, 135], 20), (3, [58, -117, 135], 15)]),
        'taped': around([49, -112, 86], **TWINNED),
        'pull': knob(-44, 61, 72),
    },
    'mp40': {
        'L': under(226, 40, thumb=(16, 56), far=(-16, 44), count=32), 'R': behind(), 'off': [-20, 22, 58], 'trigger': [3, -1, 44],
        'mag': around([28, -112, 128]),
        'extended': around([29, -135, 128]),
        'taped': around([53, -112, 128], **TWINNED),
        'pull': knob(46, 57, 122),
    },
    'sten': {
        'L': under(208, 52, thumb=(20, 66), far=(-20, 52)), 'R': behind(), 'off': [-18, 22, 58], 'trigger': [3, 0, 44],
        'mag': {**around([128, 20, 106], along=[-0.1, 0.12, 0.98], across=[0.98, 0.05, 0.1]), 'arm': [-0.4, 0.62, 0.68]},
        'extended': {**around([150, 20, 106], along=[-0.1, 0.12, 0.98], across=[0.98, 0.05, 0.1]), 'arm': [-0.4, 0.62, 0.68]},
        'quick': {**around([128, 20, 106], along=[-0.1, 0.12, 0.98], across=[0.98, 0.05, 0.1]), 'arm': [-0.4, 0.62, 0.68]},
        'pull': knob(-51, 60, 86),
    },
    'ppsh': {
        'L': under(244, 48, thumb=(22, 62), far=(-18, 50)), 'R': stocked((-28, -8, -74), (17, 22, -46)), 'off': [-22, 8, 42], 'trigger': [3, -9, 28],
        'mag': {**around([44, -56, 100], along=[-0.2, 0.12, 0.97]), 'arm': [-0.35, 0.6, 0.72]},
        'pull': knob(-43, 56, 105),
    },
    'famas': {
        'L': under(172, 27, thumb=(24, 46), far=(-31, 24)), 'R': behind(), 'off': [-22, 20, 52], 'trigger': [3, -5, 34],
        'mag': around([29, -100, -114]),
        'extended': around([29, -150, -96]),
        'taped': around([53, -110, -114], **TWINNED),
        'pull': topped(92, 80),
    },
    'aug': {
        'L': around([32, -26, 172], along=[-0.35, 0.1, 0.93]), 'R': behind(), 'off': [-21, 18, 50], 'trigger': [3, -9, 32],
        'mag': around([29, -108, -112]),
        'extended': around([29, -150, -102]),
        'taped': around([54, -112, -112], **TWINNED),
        'pull': knob(41, 56, 85),
    },
    'mac10': {
        'L': around([36, -34, 122], along=[-0.35, 0.1, 0.93]), 'R': behind(), 'off': [-20, 34, 62], 'trigger': [3, 16, 42],
        'mag': around([29, -140, 0]),
        'extended': around([29, -200, 0]),
        'taped': around([53, -160, 0], **TWINNED),
        'pull': topped(97, 76),
    },
    'bar1918': {
        'L': under(272, 38, thumb=(24, 56), far=(-24, 36)), 'R': behind(), 'off': [-20, 18, 54], 'trigger': [3, -7, 37],
        'mag': around([29, -66, 114]),
        'extended': around([29, -130, 114]),
        'taped': around([54, -92, 114], **TWINNED),
        'pull': knob(45, 56, 144),
    },
    'p90': {
        'L': around([42, -42, 88], along=[-0.35, 0.1, 0.93]), 'R': behind(), 'off': [-22, 18, 54], 'trigger': [3, -5, 36],
        'mag': {**around([40, 80, -140], along=[-0.35, 0.75, 0.56], across=[0, 0.6, -0.8]), 'arm': [-0.35, 0.62, 0.7]},
        'pull': knob(39, 54, 94),
    },
    'rpk': {
        'L': under(274, 32, thumb=(25, 48), far=(-25, 34)), 'R': behind(), 'off': [-20, 24, 62], 'trigger': [3, 0, 46],
        'mag': {**around([46, -96, 118], along=[-0.2, 0.12, 0.97]), 'arm': [-0.35, 0.6, 0.72]},
        'pull': knob(-43, 54, 130),
    },
    'dragunov': {
        'L': under(290, 52, thumb=(23, 64), far=(-23, 50)), 'R': behind(), 'off': [-21, 24, 60], 'trigger': [3, -1, 45],
        'mag': around([31, -52, 126], **CURVED),
        'extended': around([31, -112, 148], **CURVED),
        'taped': around([58, -78, 128], **TWINNED),
        'pull': knob(-44, 54, 132),
    },
    'beretta': {
        'R': behind((-29, -28, -38), thumb=(20, 4, 4)), 'off': [-20, 24, 60], 'trigger': [3, 1, 42],
        'L': propped((19, 16, 42)), 'mag': heeled(-134, -46), 'extended': around([28, -170, -60]), 'quick': heeled(-146, -46),
        'pull': racking(65), 'slap': {**flat([34, 34, 26], [0.04, 0.42, 0.9], [0, 1, -0.4], (-0.3, 0.62, 0.72)), 'gripped': True},
    },
    'luger': {
        'R': behind((-28, -28, -48), thumb=(18, 4, -2)), 'off': [-18, 24, 56], 'trigger': [3, 2, 38],
        'L': {**propped((17, 14, 36)), 'palm': [46, -40, 0], 'along': [-0.7, -0.3, 0.65], 'count': 32}, 'mag': heeled(-110, -65), 'extended': around([72, -150, -72]), 'quick': heeled(-122, -65),
        'pull': racking(64, -30),
    },
    'p38': {
        'R': behind((-28, -26, -22), thumb=(18, 6, 14)), 'off': [-18, 30, 62], 'trigger': [3, 8, 42],
        'L': {**propped((17, 16, 50)), 'palm': [44, -34, 14], 'along': [-0.75, -0.35, 0.55], 'goals': [(0, [17, 16, 50], 40), (2, [-34, -34, 4], 15)], 'count': 32}, 'mag': heeled(-70, -20), 'extended': around([26, -112, -36]), 'quick': heeled(-86, -22),
        'pull': racking(61),
    },
    'eagle': {
        'R': behind((-29, -28, -38), thumb=(20, 4, 6)), 'off': [-22, 26, 64], 'trigger': [3, 1, 44],
        'L': propped((20, 16, 44)), 'mag': heeled(-117, -40), 'extended': around([30, -148, -48]), 'quick': heeled(-129, -40),
        'pull': racking(72),
    },
    'heater': {
        'R': behind((-29, -28, -38), thumb=(20, 4, 6)), 'off': [-22, 26, 64], 'trigger': [3, 1, 44],
        'L': propped((20, 16, 44)), 'mag': heeled(-46, 101),
        'pull': racking(80, -68),
    },
    'coach': {
        'L': under(168, 24, thumb=(24, 42), far=(-24, 26)), 'R': stocked((-28, -4, -80), (17, 28, -50)), 'off': [-22, 2, 36], 'trigger': [3, -17, 22],
        'round': breeched('pair', (48, -16, -44), [(0, [10, 10, -14], 40), (1, [13, -10, 6], 40), (2, [15, -9, -8], 10)]),
    },
    'm79': {
        'L': under(172, 23, thumb=(27, 44), far=(-27, 28)), 'R': stocked((-26, -4, -84), (14, 28, -54)), 'off': [-20, 4, 32], 'trigger': [3, -14, 15],
        'round': breeched('grenade', (50, -14, -42), [(0, [8, 18, -10], 40), (1, [10, -17, 10], 40), (2, [14, -14, -6], 10)]),
    },
    'mg42': {
        'L': under(270, 62, thumb=(21, 60), far=(-21, 54), arm=[-0.2, 0.78, 0.6]), 'R': behind(), 'off': [-20, 24, 62], 'trigger': [3, 0, 43],
        'mag': {**around([132, -20, 98], along=[-0.2, -0.1, 0.97], across=[0.45, 0.89, 0]), 'arm': [-0.45, 0.45, 0.77]},
        'pull': knob(-48, 51, 150), 'lid': lidded(14, 98),
    },
    'm60': {
        'L': under(286, 31, thumb=(34, 44), far=(-29, 28), arm=[-0.2, 0.78, 0.6]), 'R': behind(), 'off': [-20, 24, 62], 'trigger': [3, 0, 43],
        'mag': {**around([112, -40, 98], along=[-0.2, 0.05, 0.98]), 'arm': [-0.45, 0.45, 0.77]},
        'pull': knob(-47, 44, 160), 'lid': lidded(12, 98),
    },
    'aa12': {
        'L': under(268, 29, thumb=(26, 44), far=(-26, 30)), 'R': behind(), 'off': [-20, 22, 62], 'trigger': [3, -1, 43],
        'mag': cradled(36, -128, 112),
        'pull': topped(100, 141),
    },
    'barrett': {
        'L': under(232, 53, thumb=(28, 68), far=(-28, 50)), 'R': behind(), 'off': [-20, 24, 62], 'trigger': [3, 0, 42],
        'mag': around([32, -62, 124], **CURVED),
        'pull': knob(-57, 62, 150),
    },
    'python': {
        'R': behind((-30, -28, -34), thumb=(20, 6, 0)), 'off': [-19, 22, 52], 'trigger': [3, -3, 34],
        'L': propped((20, 16, 38)),
        'barrel': under(116, 42, thumb=(12, 54), far=(-12, 40)),
        'round': {**SHELL, 'loose piece': 'loader', 'palm': [8, -52, -52], 'goals': [(0, [17, 3, -4], 40), (1, [-16, -3, 6], 40), (2, [-14, -9, -4], 15)]},
    },
    'colt': {
        'R': behind((-28, -26, -34), thumb=(18, 6, -2)), 'off': [-17, 18, 46], 'trigger': [3, -5, 30],
        'L': propped((17, 14, 34)),
        'barrel': {**racking(60, 158), 'gripped': False, 'arm': [-0.5, 0.6, 0.62]},
        'round': dropped('stub', (22, 34, -46), [(0, [-6, 4, -14], 40), (1, [6, 1, 2], 40), (2, [5, -4, -8], 10)]),
    },
    'winchester': {
        'L': under(178, 26, thumb=(18, 42), far=(-18, 28)), 'R': stocked((-24, -4, -80), (14, 28, -50)), 'off': [-18, 0, 50], 'trigger': [3, -20, 34],
        'round': {**SHELL, 'loose piece': 'cartridge', 'palm': [6, -42, -62], 'goals': [(0, [6, 2, -28], 40), (1, [-6, 1, -14], 40), (2, [-5, -3, -24], 15)]},
    },
    'remington': {
        'L': under(236, 20, thumb=(23, 38), far=(-23, 24)), 'R': stocked((-27, -6, -92), (16, 24, -62)), 'off': [-21, -4, 30], 'trigger': [3, -25, 13],
        'pull': {**knob(-72, 30, -36), 'palm': [-95, 1, -40], 'along': [0.55, 0.52, 0.65], 'arm': [0.2, 0.85, 0.5]},
    },
    'garand': {
        'L': under(218, 29, thumb=(21, 46), far=(-21, 32)), 'R': stocked((-26, -6, -88), (15, 26, -58)), 'off': [-21, -2, 32], 'trigger': [3, -22, 16],
        'mag': {**around([-24, 72, 6], along=[0.4, -0.45, 0.8], across=[0.7, 0.7, 0]), 'kind': 'pinch', 'side': 'R', 'loose piece': 'mag', 'arm': [0.35, 0.4, 0.85], 'goals': [(0, [11, 30, 30], 40), (1, [-11, 26, 56], 40), (2, [-11, 22, 40], 15)], 'fingers': {3: (0, 0.3, 0.5), 4: (0, 0.3, 0.5)}, 'pads': NO_PALM},
        'pull': knob(-44, 56, 92),
    },
    'bazooka': {
        'L': around([32, -24, 174], along=[-0.35, 0.1, 0.93]), 'R': behind(), 'off': [-19, 22, 56], 'trigger': [3, 1, 37],
        'mag': {**around([32, 62, -580], along=[-0.6, 0.1, 0.8], across=[0.6, 0.8, 0]), 'loose piece': 'mag', 'arm': [-0.4, 0.45, 0.8]},
    },
    'rpg7': {
        'L': around([30, -28, 146], along=[-0.35, 0.1, 0.93]), 'R': behind(), 'off': [-19, 22, 56], 'trigger': [3, 0, 37],
        'mag': {**around([33, 40, 486], along=[-0.75, -0.3, 0.58], across=[0.5, 0.35, 0.79]), 'digits': WIDE, 'arm': [-0.4, 0.45, 0.8], 'count': 32, 'goals': [(0, [38, 100, 506], 30), (1, [-38, 70, 520], 25), (2, [-37, 64, 500], 20)]},
    },
}
GUNS['ppsh'] |= {'extended': cradled(27, -151, 102), 'quick': GUNS['ppsh']['mag']}
GUNS['rpk'] |= {'extended': {**around([48, -102, 126], along=[-0.2, 0.12, 0.97]), 'arm': [-0.35, 0.6, 0.72]}, 'quick': GUNS['rpk']['mag']}
GUNS['aa12'] |= {'extended': cradled(40, -162, 112), 'quick': heeled(-172, 118)}
GUNS['barrett'] |= {'extended': GUNS['barrett']['mag'], 'quick': GUNS['barrett']['mag']}
GUNS['p90'] |= {'extended': GUNS['p90']['mag'], 'quick': GUNS['p90']['mag']}
GUNS['remington']['round'] = GUNS['kar98']['round']
GUNS |= {
    'bow': {
        'L': {**around([28, -8, -14], along=[0.4, -0.12, 0.9], across=[0, 1, 0.1]), 'arm': [0.1, -0.05, 0.99], 'pads': {'web': 1.0, 'ball': 0.6}},
        'R': {**hooked([-26, -10, -62], [0.3, 0, 0.95], [0.05, 1, 0], [(1, [5, 10, -5], 40), (2, [5, -11, -5], 40), (3, [5, -29, -5], 40), (0, [-2, 18, -34], 30)], arm=(0.1, 0.05, 0.99)), 'loose piece': 'string', 'fingers': {4: (0, 0, 0)}},
    },
    'crossbow': {
        'L': under(196, 32, thumb=(22, 34), far=(-22, 26)), 'R': stocked((-26, -12, -92), (-19, 10, -44)), 'off': [-20, -2, 22], 'trigger': [3, -26, 4],
        'pull': {**around([-32, 222, -8], along=[0.3, 0, 0.95]), 'side': 'R', 'loose piece': 'tool', 'arm': [-0.1, 0.35, 0.93]},
        'round': {**around([-44, 50, -32], along=[0.72, -0.42, 0.55], across=[-0.5, 0.1, -0.86]), 'kind': 'pinch', 'side': 'R', 'loose piece': 'load', 'seated': True, 'arm': [0.35, 0.5, 0.79], 'goals': [(0, [-5, 7, -34], 120), (1, [5, 6, -14], 60)], 'fingers': {2: (0, 0, 0), 3: (0, 0, 0), 4: (0, 0, 0)}, 'pads': NO_PALM},
    },
    'nailgun': {
        'L': under(76, 40, thumb=(26, 48), far=(-26, 40)), 'R': behind((-29, -30, -22), thumb=(19, -8, 6)), 'off': [-22, 24, 52], 'trigger': [3, -4, 47],
        'mag': {**around([28, -112, -40], along=[-0.35, 0.3, 0.89]), 'kind': 'pinch', 'loose piece': 'load', 'goals': [(0, [5, -92, -36], 40), (1, [-5, -88, -14], 40), (2, [-5, -106, -22], 20)], 'fingers': {3: (0, 0.3, 0.5), 4: (0, 0.3, 0.5)}, 'pads': NO_PALM},
    },
    'chainsaw': {
        'L': {**around([8, 140, 122], along=[0, -0.2, 0.98], across=[-1, 0, 0]), 'arm': [0.1, -0.35, 0.93]},
        'R': behind((-28, 18, -46), thumb=(18, 34, -14), along=[-0.35, -0.6, 0.72], across=[0, 0.77, 0.64], arm=[0.1, -0.3, 0.95], fingers={1: (0, 0, 0), 4: (0, 0.3, 0.5)}, count=32), 'off': [-19, 16, 14], 'trigger': [3, 2, 18],
        'pull': {**around([0, 28, -14], along=[0, -0.45, 0.89], across=[1, 0, 0]), 'side': 'R', 'loose piece': 'cord', 'arm': [0, 0.1, 0.99]},
        'mag': {**around([-57, -8, -14], along=[0.1, 0, 0.99]), 'side': 'R', 'loose piece': 'round', 'arm': [0.1, 0.35, 0.93], 'digits': WIDE, 'goals': [(0, [-8, 14, -38], 30), (1, [14, 16, 37], 25), (2, [16, -4, 36], 25)]},
    },
}


def rig():
    held = json.loads(JOINTS.read_text())
    sheet, blob = grasp.opened(GLOVES)
    meshes = {node['name']: sheet['meshes'][node['mesh']]['primitives'][0] for node in sheet['nodes'] if 'mesh' in node}
    bones = next(node['extras']['bones'] for node in sheet['nodes'] if node.get('extras', {}).get('bones'))
    out = {key: [] for key in ('position', 'normal', 'uv', 'skinIndex', 'skinWeight', 'index')}
    count = 0
    for i, side in enumerate('LR'):
        part = meshes[side]
        read = lambda key: grasp.column(sheet, blob, part['attributes'][key]).astype(float)
        out['position'].append(read('POSITION'))
        out['normal'].append(read('NORMAL') / 127)
        out['uv'].append(read('TEXCOORD_0') / 65535)
        out['skinIndex'].append(read('JOINTS_0').astype(int) + len(bones) * i)
        weight = read('WEIGHTS_0')
        out['skinWeight'].append(weight / weight.sum(1, keepdims=True))
        out['index'].append(grasp.column(sheet, blob, part['indices']).reshape(-1, 3).astype(int) + count)
        count += len(out['position'][-1])
    return {**{key: np.concatenate(rows) for key, rows in out.items()}, 'names': [side + bone for side in 'LR' for bone in bones], **held}


def rod(low, high, wide, at=(0, 0), sides=20):
    turn = np.linspace(0, 2 * np.pi, sides + 1)
    ring = lambda z, size=wide: np.stack([at[0] + np.cos(turn) * size, at[1] + np.sin(turn) * size, np.full(sides + 1, z)], 1) / 1000
    near, far, first, last = ring(low), ring(high), ring(low, 0), ring(high, 0)
    quads = [(near, far), (first, near), (far, last)]
    return np.concatenate([np.stack([face for a, b in quads for i in range(sides) for face in ((a[i], a[i + 1], b[i + 1]), (a[i], b[i + 1], b[i]))])])


ROUNDS = {'shell': [(-30, 34, 10.2)], 'pair': [(-30, 34, 10.2, (11.5, 0)), (-30, 34, 10.2, (-11.5, 0))], 'grenade': [(-26, 34, 20), (34, 54, 13)], 'cartridge': [(-46, 4, 5.4), (4, 23, 3.4)], 'stub': [(-21, 11, 6), (11, 24, 4.4)], 'loader': [(-22, -8, 10), (-8, -2, 17), (-2, 46, 17)]}

APART = {'bow': ['load'], 'crossbow': ['tool'], 'chainsaw': ['round', 'cord']}


def solid(gun, worn, middle, reach, squeezed=0, held=None, loose=None, seated=False):
    if loose:
        if loose == 'mag':
            return grasp.Solid(grasp.parts(gun)[0]['mag'], (np.array(middle) - reach) / 1000, (np.array(middle) + reach) / 1000)
        low, high = (np.array(middle) - reach) / 1000, (np.array(middle) + reach) / 1000
        if loose not in ROUNDS:
            pieces, marks = grasp.parts(gun)
            faces = [pieces['load'], rod(-120, 120, 1.7)[..., [0, 2, 1]]] if loose == 'string' else [pieces[loose] - marks[loose], *([pieces['body'] - marks[loose]] if seated else [])]
            return grasp.Solid(np.concatenate(faces), low, high)
        return grasp.Solid(np.concatenate([rod(*one) for one in ROUNDS[loose]]), low, high)
    pieces, marks = grasp.parts(gun)
    pieces = {key: rows for key, rows in pieces.items() if key not in APART.get(gun, ())}
    if worn:
        pieces = {**{key: rows for key, rows in pieces.items() if key not in ('mag', 'rounds')}, **{f'worn {key}': rows for key, rows in grasp.parts(f'{gun}-{worn}')[0].items()}}
    if squeezed and 'trigger' in pieces:
        turn, pivot = grasp.rodrigues(torch.tensor([[squeezed, 0.0, 0.0]]))[0].numpy(), marks['trigger']
        pieces['trigger'] = (pieces['trigger'] - pivot) @ turn.T + pivot
    faces = list(pieces.values()) + ([held] if held is not None else [])
    low, high = (np.array(middle) - reach) / 1000, (np.array(middle) + reach) / 1000
    return grasp.Solid(np.concatenate(faces), low, high)


def filled(hand, pose):
    return grasp.shaped(hand, pose)[0][hand.faces]


def fitted(hand, body, spec, keys, count=24):
    fit = grasp.Fit(hand, body, spec, count)
    cost = fit.run()
    pose = fit.pose()
    gaps, deep, owner = grasp.measured(hand, body, pose, keys)
    print(' ', hand.side, 'cost', [round(float(c), 2) for c in cost[:3]], 'sink', deep, owner, gaps, flush=True)
    return pose


def pointed(hand, body, pose, goal, fingers, pull=300, count=48):
    spec = {'along': [0, 0, 1], 'across': [0, 1, 0], 'palm': [0, 0, 0], 'arm': [0, 0, 1], 'goals': [(1, goal, pull)], 'fingers': {1: fingers}}
    fit = grasp.Fit(hand, body, spec, count, only=[1], pose=pose)
    fit.run(300)
    best = fit.pose()
    spots, bones = grasp.shaped(hand, best)
    print('  index', [round(float(v), 2) for v in best['digits'][3:6, 0]], round(float(best['digits'][3, 1]), 2), grasp.measured(hand, body, best, [(1, 0), (1, 1), (1, 2)]), flush=True)
    return best


def dump(path, held):
    out = []
    for hand, pose, arm in held:
        spots, _ = grasp.shaped(hand, pose, arm)
        out.append({'spots': spots.ravel().round(6).tolist(), 'faces': hand.faces.ravel().tolist(), 'mine': hand.mine.tolist()})
    Path(path).write_text(json.dumps({'hands': out}))


def whole(pose, arm):
    digits = pose['digits']
    turn = grasp.quaternion(pose['turn'])[[1, 2, 3, 0]]
    rows = [*(pose['at'] * 1e4), *(turn * 1e4), *(grasp.unit(arm) * 1000), *(digits[0] * 1000), digits[1, 0] * 1000, digits[2, 0] * 1000]
    for digit in range(1, 5):
        rows += indexed(digits, digit)
    return [round(float(value)) for value in rows]


def indexed(digits, digit=1):
    return [round(float(value) * 1000) for value in (digits[digit * 3, 0], digits[digit * 3, 1], digits[digit * 3 + 1, 0], digits[digit * 3 + 2, 0])]


def written(made):
    known = json.loads(MADE.read_text()) if MADE.exists() else {}
    known.update(made)
    MADE.write_text(json.dumps(known))
    lines = ['export const GRIPS: Record<string, Record<string, number[]>> = {']
    for gun, poses in sorted(known.items()):
        lines.append(f"  '{gun}': {{")
        lines += [f"    {key}: [{', '.join(map(str, row))}]," for key, row in poses.items()]
        lines.append('  },')
    TABLE.write_text('\n'.join([*lines, '}', '']))


WORN = {'extended': 'long', 'taped': 'taped', 'quick': 'quick'}
SQUEEZED = 0.26


def unpacked(row):
    row = np.array(row, float)
    x, y, z, w = row[3:7] / np.linalg.norm(row[3:7])
    turn = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    digits = np.zeros((15, 3))
    digits[0], digits[1, 0], digits[2, 0] = row[10:13] / 1000, row[13] / 1000, row[14] / 1000
    for digit in range(1, 5):
        a, b, c, d = row[11 + digit * 4:15 + digit * 4] / 1000
        digits[digit * 3, :2], digits[digit * 3 + 1, 0], digits[digit * 3 + 2, 0] = (a, b), c, d
    return {'at': row[:3] / 1e4, 'turn': turn, 'digits': digits, 'arm': grasp.unit(row[7:10])}


def made(gun, only=(), known=None):
    torch.set_num_threads(5)
    held = rig()
    hands = {side: grasp.Hand(held, side) for side in 'LR'}
    spec, rows, poses = GUNS[gun], {}, {}
    for spot, one in spec.items():
        if not isinstance(one, dict) or (only and spot not in only):
            continue
        side = one.get('side', 'R' if spot == 'R' else 'L')
        print(gun, spot, flush=True)
        held = filled(hands['R'], poses['R'][1] if 'R' in poses else unpacked(known['R'])) if one.get('gripped') else None
        body = solid(gun, WORN.get(spot), one['palm'], (115, 125, 135), held=held, loose=one.get('loose piece'), seated=one.get('seated'))
        pose = fitted(hands[side], body, one, KEYS[one['kind']], one.get('count', 24))
        poses[spot] = (side, pose, one['arm'])
        rows[spot] = whole(pose, one['arm'])
        if spot == 'R' and 'trigger' in spec:
            off = pointed(hands[side], body, pose, spec['off'], (0.3, 0.6, 1))
            on = pointed(hands[side], body, off, spec['trigger'], (0, 0, 0.5))
            tight = solid(gun, None, one['palm'], (115, 125, 135), SQUEEZED)
            goal = np.array(spec['trigger']) + ([0, 1, -5] if 'trigger' in grasp.parts(gun)[0] else [0, 0, -2])
            pulled = pointed(hands[side], tight, on, goal.tolist(), (0, 0, 0.5))
            poses[spot], poses['on'], poses['squeezed'] = (side, off, one['arm']), (side, on, one['arm']), (side, pulled, one['arm'])
            rows[spot], rows['on'], rows['squeezed'] = whole(off, one['arm']), indexed(on['digits']), indexed(pulled['digits'])
    return hands, rows, poses


def main():
    gun, *only = sys.argv[1:]
    known = json.loads(MADE.read_text()).get(gun, {}) if MADE.exists() else {}
    hands, rows, poses = made(gun, only or [spot for spot in GUNS[gun] if spot not in known], known)
    written({gun: {**known, **rows}})


if __name__ == '__main__':
    main()
