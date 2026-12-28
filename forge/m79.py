import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, laminate, plain, polymer, steel
from shapes import MM, block, cut, lathe, loft, rivet, slab, strap
from smithy import work

BORE = 44
MUZZLE = 391
HINGE = (66, 4)

pack.clear()
left = etched('left', [('M79', -6, 41, 8), ('LAUNCHER, 40 MM', -4, 32, 3.4), ('NO. 61024', -4, 25.6, 3.6)], (-40, -8), (26, 68), 1)
shell = enamel('shell', (0.076, 0.077, 0.074), rough=0.45, wear=1.3, marks=(left,))
dark = steel('dark', (0.09, 0.089, 0.088), rough=0.34, wear=1.0)
tube = steel('tube', (0.118, 0.117, 0.115), rough=0.36, wear=0.9, soft=0.4, grime=0.8)
bright = steel('bright', (0.36, 0.355, 0.345), bare=(0.55, 0.54, 0.52), rough=0.26, wear=0.6, warm=(0.25, 0.23, 0.2))
wood = laminate('wood', (0.20, 0.082, 0.03), (0.095, 0.034, 0.013), 9.0)
rubber = polymer('rubber', (0.016, 0.014, 0.0135), rough=0.74, grain=0.6, wear=0.4)
paints = [shell, dark, tube, bright, wood, rubber]
SHELL, DARK, TUBE, BRIGHT, WOOD, RUBBER = (paint.material for paint in paints)


def frame():
    body = slab('frame', [(-34, 46, 8), (-30, 18, 8), (-14, -2, 6), (6, -6, 4), (74, -8, 4), (84, 0, 5), (84, 11, 4), (60, 14, 3), (24.6, 16, 1), (24.4, 66, 3), (14, 71, 5), (-10, 68, 10)], -17.4, 17.4, SHELL, 3, 3)
    cut(body, slab('slot', [(14, 12), (20, -20), (62, -20), (62, 12)], -4.4, 4.4, DARK, 0))
    face = lathe('face', [(20, 22.4), (25, 22.4), (25.6, 21.4)], BRIGHT, z=BORE, sides=44)
    pin = lathe('pin', [(25, 5.4), (26, 5), (26.2, 2)], DARK, z=BORE, sides=20)
    hinge = lathe('hinge', [(-19.4, 6.4), (-18.8, 7.6), (18.8, 7.6), (19.4, 6.4)], DARK, z=HINGE[1], axis='Y', at=HINGE[0], sides=28)
    cut(hinge, *[slab('slit', [(HINGE[0] - 9, HINGE[1] - 0.9), (HINGE[0] + 9, HINGE[1] - 0.9), (HINGE[0] + 9, HINGE[1] + 0.9), (HINGE[0] - 9, HINGE[1] + 0.9)], *sorted((way * 18.2, way * 22)), DARK, 0) for way in (-1, 1)])
    screws = [rivet('screw', x, z, way, 17.2, 3.4, DARK, 1.2) for way in (-1, 1) for x, z in ((-20, 24), (2, 4))]
    latch = slab('latch', [(-6, 66), (18, 69), (18, 74.4, 2), (8, 75.6, 3), (-6, 75, 2)], -4.6, 4.6, DARK, 1.4, 2)
    thumb = slab('thumb', [(-16, 65, 3), (-3, 68, 2), (-3, 78, 3), (-16, 76, 3)], -9, 9, DARK, 1.6, 2)
    cut(thumb, *[block('line', (x, x + 1.2), (-12, 12), (75.6, 82), DARK, 0) for x in (-14, -11, -8, -5.4)])
    safe = slab('safe', [(-50, 27, 2), (-40, 35, 2), (-40, 41, 2), (-46, 38, 2)], -4, 4, DARK, 1, 2)
    bow = strap('bow', [(-24, -1), (-20, -24, 10), (-4, -34, 11), (24, -34, 12), (42, -22, 9), (48, -5)], 13, 2.6, SHELL, bevel=0.8, curve=7)
    return [body, face, pin, hinge, *screws, latch, thumb, safe, bow]


def stock():
    rows = [(-20, 21, 12.6, 20, 3), (-26, 19, 14, 21, 3), (-34, 15.6, 15.6, 21.6, 2.8), (-52, 6.4, 16.6, 17.6, 2.4), (-78, -8, 16.6, 16, 2.3), (-104, -19, 17.4, 18, 2.3), (-140, -27, 19, 24, 2.5), (-190, -34, 20.4, 33, 2.7), (-250, -41, 21.6, 42, 2.9), (-300, -46.6, 22.2, 49, 3)]
    body = loft('stock', rows, WOOD, 44, 5)
    pad = loft('pad', [(-299.4, -46.6, 22.4, 49.2, 3), (-301.6, -46.8, 22.8, 49.8, 3), (-314, -47.6, 22.8, 50, 3), (-320, -48, 19.6, 46.6, 3)], RUBBER, 44, 2)
    line = loft('line', [(-301, -46.8, 22.9, 49.9, 3), (-303, -46.9, 22.9, 49.9, 3)], DARK, 44, 1)
    cut(pad, *[slab('cell', [(-315, z, 1.6), (-306, z, 1.6), (-306, z + 6, 1.6), (-315, z + 6, 1.6)], *sorted((way * 18, way * 40)), RUBBER, 0) for z in range(-80, -14, 10) for way in (-1, 1)])
    swivel = strap('swivel', [(-262, -80), (-264, -98, 7), (-234, -92, 7), (-236, -74)], 5, 3.4, DARK, bevel=1)
    tang = slab('tang', [(-70, 9, 2), (-50, 22, 4), (-30, 34), (-30, 42), (-50, 28.6, 4), (-71, 14.6, 2)], -5, 5, SHELL, 1.2, 2)
    return [body, pad, line, swivel, tang]


def barrel():
    pipe = lathe('barrel', [(26.4, 25), (27.4, 26.6), (40, 26.6), (42, 25.6), (90, 25.2), (366, 24.2), (368, 25.6), (387, 25.6), (MUZZLE, 24)], TUBE, z=BORE, sides=64)
    cut(pipe, lathe('bore', [(20, 21.6), (70, 21.6), (74, 20.4), (380, 20.4), (392, 21.4)], DARK, z=BORE, sides=56))
    for k in range(6):
        turn = math.tau * k / 6
        cut(pipe, lathe('groove', [(76, 1.4), (400, 1.4)], DARK, y=math.cos(turn) * 20.4, z=BORE + math.sin(turn) * 20.4, sides=8))
    lug = slab('lug', [(28, 22), (28, 17, 2), (60, 15, 2), (74, 5, 6), (80, 10, 4), (86, 22)], -11, 11, SHELL, 1.6, 2)
    rows = [(84, 23, 21, 14, 2.8), (88, 21, 24, 17, 2.7), (104, 18.6, 26.6, 21, 2.6), (150, 17.4, 27.4, 22.6, 2.6), (200, 18, 26.8, 21.6, 2.6), (240, 21.6, 24.8, 17, 2.6), (266, 27, 21.6, 11, 2.6), (276, 30, 17, 6.6, 2.6)]
    hand = loft('hand', rows, WOOD, 44, 5)
    cut(hand, lathe('channel', [(70, 24.4), (300, 24.4)], WOOD, z=BORE, sides=48))
    bands = [lathe('band', [(x, 25.6), (x + 1, 26.8), (x + 8, 26.8), (x + 9, 25.6)], DARK, z=BORE, sides=56) for x in (286, 356)]
    loop = strap('loop', [(287, 20), (289, 4, 6), (310, 8, 6), (294, 20)], 5, 3.2, DARK, bevel=1)
    screw = lathe('screw', [(0, 5), (1.4, 5.4), (6, 5.4)], BRIGHT, axis='Z', at=176, sides=20)
    base = slab('base', [(200, 67), (252, 67), (252, 74, 2), (246, 76, 2), (204, 76, 2), (200, 73, 2)], -11, 11, DARK, 1.4, 2)
    ears = [slab('ear', [(203, 74), (222, 74), (218, 88, 4), (208, 88, 4)], *sorted((way * 11.6, way * 14.4)), DARK, 1, 2) for way in (-1, 1)]
    leaf = slab('leaf', [(210, 76), (214.4, 76), (213.6, 132, 2), (209.6, 132, 2)], -12.4, 12.4, DARK, 1, 2)
    cut(leaf, block('window', (200, 225), (-8.4, 8.4), (97, 126), DARK, 0))
    cut(leaf, slab('notch', [(200, 88.6), (225, 88.6), (225, 98), (200, 98)], -3.4, 3.4, DARK, 0))
    slide = slab('slide', [(208, 104), (216, 104), (216, 111, 1), (208, 111, 1)], -14.2, 14.2, DARK, 0.9, 2)
    cut(slide, slab('notch', [(200, 108), (225, 108), (225, 116), (200, 116)], -3, 3, DARK, 0))
    dial = lathe('dial', [(-20, 5), (-19, 6.4), (-14.6, 6.4)], DARK, z=81, axis='Y', at=213, sides=24)
    marks = [block('tick', (208.8, 214), (way * 10.4 - 0.9, way * 10.4 + 0.9), (z, z + 0.9), BRIGHT, 0) for z in (99, 115, 120, 125) for way in (-1, 1)]
    ramp = slab('ramp', [(364, 68), (388, 68), (384, 76, 2), (370, 74, 2)], -5.4, 5.4, DARK, 1.2, 2)
    blade = slab('blade', [(371, 74), (384, 74), (381, 92, 1), (377, 92, 1)], -1.5, 1.5, DARK, 0.4)
    return [pipe, lug, hand, *bands, loop, screw, base, *ears, leaf, slide, dial, *marks, ramp, blade]


def trigger():
    return [slab('blade', [(4, 4, 3), (16, 4, 3), (21, -8, 6), (18.6, -20, 9), (22.6, -29, 2), (19.8, -30.2, 1), (13.4, -20, 8), (14, -8, 6), (6, -2, 4)], -3.8, 3.8, BRIGHT, 1.4, 2)]


made = {'body': [*frame(), *stock()], 'action': barrel(), 'trigger': trigger()}
marks = {
    'finger': (13 * MM, 0, -17 * MM), 'rightGrip': (-64 * MM, 0, -25 * MM), 'leftGrip': (172 * MM, 0, -5 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (12 * MM, 0, 46 * MM), 'sights': (210 * MM, 0, 92 * MM),
}
notes = {'style': 'break', 'long': True}
facts = {'poses': {'breech': {'at': [44, 60, -14], 'along': [-0.45, -0.2, 0.9], 'across': [0, 1, 0.1], 'rides': 'action'}, 'barrel': {'at': [8, -22, 172], 'along': [-0.55, 0.15, 0.85], 'across': [0.85, 0, 0.5], 'rides': 'action'}}}
work('m79', made, paints, marks, notes, {'trigger': (10 * MM, 0, 2 * MM), 'action': (HINGE[0] * MM, 0, HINGE[1] * MM)}, {}, {'trigger': ('body',), 'body': ('trigger',), 'action': ()}, facts)
