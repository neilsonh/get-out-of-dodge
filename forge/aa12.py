import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, plain, polymer, steel
from rounds import twelve
from shapes import MM, block, cut, lathe, loft, rivet, run, slab, strap
from smithy import work

BORE = 48
MUZZLE = 471
DRUM = (118, -54)

pack.clear()
left = etched('left', [('AA-12', -40, 58, 9), ('12 GA  2 3/4 IN', -40, 45.6, 5.6)], (-120, 30), (60, 80), 1)
modes = etched('modes', [('SAFE', -30, 23.6, 4), ('FIRE', 10, 23.6, 4)], (-60, 14), (40, 30), 1)
shell = polymer('shell', (0.056, 0.057, 0.054), rough=0.52, wear=1.7, dust=1.0, marks=((*left, (0.3, 0.3, 0.29)), (*modes, (0.5, 0.5, 0.48))))
smooth = polymer('smooth', (0.036, 0.036, 0.035), rough=0.44, grain=0.7, wear=1.7, dust=1.0)
rubber = polymer('rubber', (0.013, 0.0125, 0.0125), rough=0.74, grain=0.6, wear=0.4)
dark = enamel('dark', (0.056, 0.056, 0.055), rough=0.4, wear=1.7, dust=0.6)
barrel_ = steel('barrel', (0.105, 0.104, 0.103), rough=0.34, wear=0.9, soft=0.4)
bright = steel('bright', (0.36, 0.355, 0.345), bare=(0.55, 0.54, 0.52), rough=0.28, wear=0.6, warm=(0.25, 0.23, 0.2))
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
red = plain('red', (0.34, 0.02, 0.012), 0.42, 0.0)
paints = [shell, smooth, rubber, dark, barrel_, bright, brass, red]
SHELL, SMOOTH, RUBBER, DARK, BARREL, BRIGHT, BRASS, RED = (paint.material for paint in paints)


def housing():
    outline = [(-17, 30, 4), (17, 30, 4), (20, 36), (20, 72, 5), (13, 82, 5), (-13, 82, 5), (-20, 72, 5), (-20, 36)]
    body = run('housing', outline, -262, 208, SHELL, 1.6, 2)
    cut(body, slab('port', [(76, 43, 4), (150, 43, 4), (150, 67, 4), (76, 67, 4)], -30, -6, DARK, 0))
    cut(body, block('seam', (-270, 220), (-0.6, 0.6), (81, 90), DARK, 0))
    for way in (-1, 1):
        low, high = sorted((way * 18.4, way * 30))
        cut(body, slab('panel', [(-250, 42, 5), (-128, 42, 5), (-128, 70, 5), (-250, 70, 5)], low, high, SHELL, 0))
        cut(body, slab('line', [(-256, 35.4), (66, 35.4), (66, 36.6), (-256, 36.6)], *sorted((way * 19, way * 30)), DARK, 0))
        cut(body, *[slab('groove', [(168 + i * 8, 44, 1.6), (171.4 + i * 8, 44, 1.6), (171.4 + i * 8, 68, 1.6), (168 + i * 8, 68, 1.6)], *sorted((way * 18.8, way * 30)), SHELL, 0) for i in range(4)])
        cut(body, slab('field', [(-116, 40, 5), (62, 40, 5), (62, 70, 5), (-116, 70, 5)], *sorted((way * 18.9, way * 30)), SHELL, 0))
        cut(body, *[run('vent', [(way * 14.4, 76.4), (way * 24, 76.4), (way * 24, 90), (way * 14.4, 90)], x, x + 5, DARK, 0) for x in range(-72, 60, 12)])
    made = [body]
    for way in (-1, 1):
        made += [slab('bar', [(-108, z, 1.4), (-50 if way < 0 else -78, z, 1.4), (-50 if way < 0 else -78, z + 3.4, 1.4), (-108, z + 3.4, 1.4)], *sorted((way * 18.2, way * 20.2)), SHELL, 0.8, 2) for z in (49, 55, 61)]
        made += [slab('bar', [(18, z, 1.4), (56, z, 1.4), (56, z + 3.4, 1.4), (18, z + 3.4, 1.4)], *sorted((way * 18.2, way * 20.2)), SHELL, 0.8, 2) for z in (43, 49, 55, 61)]
        made += [slab('rib', [(x, 46, 1.6), (x + 5, 46, 1.6), (x + 5, 66, 1.6), (x, 66, 1.6)], *sorted((way * 17.6, way * 19.8)), SHELL, 0.8, 2) for x in range(-240, -134, 13)]
        for x, z in ((-104, 70), (-104, 42), (56, 72), (160, 76), (202, 40)):
            head = lathe('screw', sorted([(way * 18.6, 3.8), (way * 20.4, 3.8), (way * 20.9, 3.2)]), BRIGHT, z=z, axis='Y', at=x, sides=20)
            cut(head, lathe('socket', sorted([(way * 20, 1.7), (way * 24, 1.7)]), DARK, z=z, axis='Y', at=x, sides=6))
            made.append(head)
    made.append(slab('frame', [(71, 38, 5), (155, 38, 5), (155, 72, 5), (71, 72, 5)], -21.2, -18, DARK, 1, 2))
    cut(made[-1], slab('port', [(76, 43, 4), (150, 43, 4), (150, 67, 4), (76, 67, 4)], -30, -6, DARK, 0))
    top = slab('top', [(-118, 80), (-114, 86, 3), (192, 86, 3), (196, 80)], -9.6, 9.6, SMOOTH, 1.6, 2)
    cut(top, slab('slot', [(58, 90), (58, 70), (158, 70), (158, 90)], -3.4, 3.4, DARK, 0))
    return [*made, top, block('under', (50, 166), (-5, 5), (78, 80.6), DARK, 0)]


def stock():
    body = loft('stock', [(x, z, wide, tall, power) for x, z, wide, tall, power in ((-248, 56, 19, 25, 5), (-256, 54, 20, 28, 5), (-268, 46, 20.6, 37, 5), (-284, 40, 20.8, 43, 5), (-314, 38, 20.8, 45, 5), (-317, 38, 20, 44, 5))], SHELL, 44, 4)
    pad = loft('pad', [(-316.6, 38, 20.2, 44.4, 5), (-318, 38, 21, 45.4, 5), (-323, 38, 20.4, 44.8, 5), (-326, 38, 17.4, 41.6, 5)], RUBBER, 44, 1)
    cut(pad, *[block('line', (-332, -323.4), (-30, 30), (z, z + 2.4), RUBBER, 0) for z in range(2, 78, 8)])
    brace = slab('brace', [(-262, 34), (-292, 12, 6), (-300, -2, 7), (-290, -8, 6), (-226, 16, 14), (-130, 25, 14), (-104, 33)], -11, 11, SHELL, 3.4, 3)
    comb = loft('comb', [(-304, 76, 9, 5, 2.6), (-300, 77, 12, 7.4, 2.6), (-286, 77.4, 13, 8.8, 2.5), (-200, 77.4, 12, 9, 2.5), (-140, 77.4, 10.6, 8.6, 2.6), (-126, 77, 9.6, 6, 2.8)], SMOOTH, 44, 4)
    cut(comb, *[block('line', (x, x + 1.8), (-7, 7), (85.2, 92), SMOOTH, 0) for x in range(-276, -150, 6)])
    cut(comb, *[slab('edge', [(-288, 82), (-140, 82), (-140, 83.2), (-288, 83.2)], *sorted((way * 7, way * 20)), DARK, 0) for way in (-1, 1)])
    ring = strap('ring', [(-278, -2), (-276, -20, 6), (-250, -12, 6), (-250, 6)], 5, 3.4, DARK, bevel=1)
    return [body, pad, brace, comb, ring]


def lower():
    house = slab('house', [(-100, 33), (-84, 14, 8), (-54, 6, 6), (30, 5, 3), (78, 8, 4), (84, 33)], -17.4, 17.4, SHELL, 2.4, 3)
    grip = loft('grip', [(z, x, wide, deep, power) for z, x, wide, deep, power in ((9, -4, 15, 27, 4), (1, -5, 15.6, 26, 3.6), (-10, -9, 16, 22.6, 3), (-26, -14, 16.8, 22.4, 2.8), (-46, -20.4, 17.2, 23, 2.7), (-68, -27.4, 17.2, 23.6, 2.7), (-90, -34, 17.6, 25.6, 3), (-98, -36.4, 17, 25.4, 3), (-100, -36.8, 15.4, 23.6, 3))], SHELL, 36, 4, across='Z')
    for way in (-1, 1):
        for i in range(9):
            cut(grip, slab('line', [(-46 - i * 2.4, -23 - i * 7), (4 - i * 2.4, -23 - i * 7), (4 - i * 2.4, -25.4 - i * 7), (-46 - i * 2.4, -25.4 - i * 7)], *sorted((way * 15.4, way * 27)), SHELL, 0))
    bow = strap('bow', [(18, 7), (22, -20, 10), (36, -29, 11), (66, -29, 12), (80, -13, 8), (83, 9)], 16, 4.4, SHELL, bevel=1.6, curve=7)
    hub = lathe('hub', [(16.6, 7.4), (19.4, 7.4), (20.4, 6)], DARK, z=17, axis='Y', at=-10, sides=26)
    arm = slab('arm', [(-14, 21, 3), (-6, 21, 3), (14, 17, 2.6), (14, 12, 2.6), (-12, 12.4, 3)], 19, 22.6, DARK, 1, 2)
    pins = [lathe('pin', [(-19, 2.8), (-18.4, 4), (18.4, 4), (19, 2.8)], BRIGHT, z=z, axis='Y', at=x, sides=20) for x, z in ((-70, 20), (62, 18))]
    latch = slab('latch', [(80, 6), (86, 6), (85, -10, 2), (79, -16, 2), (77, -12, 2)], -8, 8, DARK, 1, 2)
    return [house, grip, bow, hub, arm, *pins, latch]


def front():
    hand = loft('hand', [(x, z, wide, tall, power) for x, z, wide, tall, power in ((196, 36, 20, 24, 4.4), (199, 34, 23, 28, 4.2), (210, 31, 25.4, 30, 4), (262, 30.6, 26, 30.4, 4), (322, 31.6, 25.4, 29.4, 4), (340, 35, 22, 24.6, 4.2), (343, 36, 19.6, 22, 4.2))], SHELL, 44, 4)
    for way in (-1, 1):
        cut(hand, *[slab('rib', [(218 + i * 15, 12, 2.4), (224.6 + i * 15, 12, 2.4), (224.6 + i * 15, 46, 2.4), (218 + i * 15, 46, 2.4)], *sorted((way * 23.6, way * 40)), SHELL, 0) for i in range(8)])
    sleeve = lathe('sleeve', [(200, 17), (336, 17), (352, 16.4), (354, 15), (372, 15)], DARK, z=BORE + 6, sides=40)
    pipe = lathe('barrel', [(330, 13), (440, 12.6), (442, 14.2), (466, 14.2), (468, 13.4), (MUZZLE, 11.4)], BARREL, z=BORE, sides=40)
    cut(pipe, lathe('bore', [(400, 9.2), (468, 9.2), (472, 10.4)], DARK, z=BORE, sides=32))
    cut(pipe, *[lathe('nick', [(446, 1.2), (462, 1.2)], DARK, y=math.cos(math.tau * k / 16) * 14.4, z=BORE + math.sin(math.tau * k / 16) * 14.4, sides=8) for k in range(16)])
    swivel = strap('swivel', [(318, 8), (320, -8, 6), (342, -4, 6), (338, 14)], 5, 3.4, DARK, bevel=1)
    return [hand, sleeve, pipe, swivel]


def sights():
    tower = slab('tower', [(378, 40, 3), (414, 40, 3), (410, 66), (403, 88, 3), (388, 88, 3), (380, 66)], -9.4, 9.4, DARK, 1.8, 2)
    ears = [slab('ear', [(384, 82), (408, 82), (404, 104, 6), (390, 104, 6)], *sorted((way * 9, way * 11.6)), DARK, 1, 2) for way in (-1, 1)]
    post = lathe('post', [(86, 3.6), (89, 3.2), (89.6, 1.5), (99.6, 1.1), (100, 0.8)], DARK, axis='Z', at=396, sides=18)
    base = slab('base', [(-114, 84), (-78, 84), (-80, 91, 2), (-111, 91, 2)], -13, 13, DARK, 1.2, 2)
    walls = [slab('wall', [(-110, 88), (-82, 88), (-88, 108, 6), (-103, 108, 6)], *sorted((way * 11.6, way * 14.4)), DARK, 1, 2) for way in (-1, 1)]
    leaf = lathe('leaf', [(-98, 8.4), (-94, 8.4)], DARK, z=100, sides=32)
    cut(leaf, lathe('eye', [(-110, 5.6), (-80, 5.6)], DARK, z=100, sides=28))
    stem = block('stem', (-98, -94), (-4.4, 4.4), (88, 93.4), DARK, 0.4)
    drum = lathe('dial', [(-19, 6), (-18, 7.6), (-14, 7.6)], DARK, z=96, axis='Y', at=-96, sides=26)
    return [tower, *ears, post, base, *walls, leaf, stem, drum]


def handle():
    stem = slab('stem', [(134, 80), (148, 80), (146, 88), (136, 88)], -3, 3, DARK, 0.7)
    knob = loft('knob', [(-15, 141, 6.4, 5, 3), (-13, 141, 8, 6.4, 3), (0, 141, 8.4, 7, 3), (13, 141, 8, 6.4, 3), (15, 141, 6.4, 5, 3)], DARK, 28, 3)
    for vert in knob.data.vertices:
        along, side, up = vert.co
        vert.co = (0.141 + side, along, up - 0.141 + 0.094)
    cut(knob, slab('notch', [(120, 88.6), (162, 88.6), (162, 112), (120, 112)], -6.4, 6.4, DARK, 0))
    return [stem, knob]


def bolt():
    body = slab('bolt', [(66, 41, 1), (156, 41, 1), (156, 69, 2), (66, 69, 2)], -17, 10, BRIGHT, 1.4, 2)
    cut(body, slab('claw', [(110, 52, 1), (162, 52, 1), (162, 57, 1), (110, 57, 1)], -24, -14.8, DARK, 0))
    return [body]


def trigger():
    return [slab('blade', [(34, 16, 3), (45, 16, 3), (49, 4, 6), (47, -9, 9), (51.6, -21, 2), (48.6, -22.4, 1), (42.2, -10, 8), (42.4, 2, 6), (35, 10, 4)], -5.4, 5.4, DARK, 1.6, 2)]


def drum():
    x, z = DRUM
    body = lathe('drum', [(-31, 62), (-30, 68), (-27, 71.6), (-22, 73), (22, 73), (27, 71.6), (30, 68), (31, 62)], SMOOTH, z=z, axis='Y', at=x, sides=72)
    made = [body]
    for way in (-1, 1):
        cut(body, lathe('dish', sorted([(way * 28.6, 57), (way * 40, 57)]), SMOOTH, z=z, axis='Y', at=x, sides=64))
        for k in range(10):
            turn = math.tau * k / 10
            spoke = slab('spoke', [(18, -3.4, 2), (59, -4.6, 1), (59, 4.6, 1), (18, 3.4, 2)], *sorted((way * 27, way * 30.3)), SMOOTH, 1.2, 2)
            for vert in spoke.data.vertices:
                along, up = vert.co.x, vert.co.z
                vert.co.x = along * math.cos(turn) - up * math.sin(turn) + x * MM
                vert.co.z = along * math.sin(turn) + up * math.cos(turn) + z * MM
            made.append(spoke)
        made.append(lathe('boss', sorted([(way * 26, 21), (way * 32, 21), (way * 33, 19.6)]), SMOOTH, z=z, axis='Y', at=x, sides=44))
        nut = lathe('nut', sorted([(way * 30, 9), (way * 35, 9), (way * 35.8, 8)]), BRIGHT, z=z, axis='Y', at=x, sides=30)
        cut(nut, block('slit', (x - 12, x + 12), sorted((way * 34.4, way * 40)), (z - 1.1, z + 1.1), DARK, 0))
        made.append(nut)
    rim = [lathe('hoop', [(y - 2.6, 72.4), (y - 1.6, 74.4), (y + 1.6, 74.4), (y + 2.6, 72.4)], SMOOTH, z=z, axis='Y', at=x, sides=72) for y in (-16, 0, 16)]
    neck = slab('neck', [(88, 34), (86, -2), (150, -2), (148, 34)], -15.4, 15.4, SMOOTH, 2.4, 3)
    cut(neck, block('mouth', (92, 144), (-12, 12), (20, 50), DARK, 0))
    skirt = slab('skirt', [(82, 6, 2), (80, -8), (156, -8), (154, 6, 2)], -18, 18, SMOOTH, 2, 2)
    return [*made, *rim, neck, skirt]


made = {
    'body': [*housing(), *stock(), *lower(), *front(), *sights()],
    'action': handle(), 'bolt': bolt(), 'trigger': trigger(), 'mag': drum(), 'rounds': twelve(118, 0, 27, BRASS, RED),
}
marks = {
    'finger': (55 * MM, 0, -9 * MM), 'rightGrip': (-9 * MM, 0, -20 * MM), 'magazine': (118 * MM, 0, -54 * MM), 'leftGrip': (268 * MM, 0, 1 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (112 * MM, -21 * MM, 55 * MM),
    'sights': (-96 * MM, 0, 100 * MM), 'pull': (134 * MM, 0, 116 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 66 * MM, 'pull': 'over'}
work('aa12', made, paints, marks, notes, {'trigger': (40 * MM, 0, 14 * MM)}, {'action': 0.8, 'rounds': 0.5, 'bolt': 0.7, 'mag': 0.85}, {'trigger': ('body',), 'bolt': ('body',), 'body': ('trigger',)})
