import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import etched, plain, polymer, steel
from shapes import MM, block, cut, lathe, loft, rivet, run, slab, strap
from sidearm import both, checkered, combed, slotted, stack
from smithy import work

BORE = 53
MUZZLE = 209
LEAN = 0.24

pack.clear()
left = etched('left', [('.50 ACTION EXPRESS', 142, 48.6, 6)], (102, 43), (182, 55), 1, 20)
right = etched('right', [('.50 A.E.', 160, 48.6, 6)], (136, 43), (184, 55), -1, 20)
low = etched('low', [('NO. 38 207 164', 118, 24, 4.4)], (92, 19), (144, 29), 1, 20)
shell = steel('shell', (0.36, 0.355, 0.342), bare=(0.6, 0.59, 0.57), rough=0.33, wear=0.9, warm=(0.27, 0.25, 0.22), marks=(left, right))
frame_ = steel('frame', (0.31, 0.306, 0.295), bare=(0.58, 0.57, 0.55), rough=0.4, wear=1.0, warm=(0.23, 0.21, 0.19), marks=(low,))
dark = steel('dark', (0.095, 0.094, 0.092), rough=0.38, wear=1.1)
bright = steel('bright', (0.42, 0.415, 0.4), bare=(0.62, 0.61, 0.59), rough=0.24, wear=0.6, warm=(0.3, 0.28, 0.25))
grip_ = checkered('grip', (0.034, 0.0335, 0.033), rough=0.62, pitch=1.6, lean=math.pi / 4)
rubber = polymer('rubber', (0.034, 0.0335, 0.033), rough=0.62, grain=0.8, wear=0.8)
inside = plain('inside', (0.016, 0.016, 0.016), 0.6, 0.6)
red = plain('red', (0.5, 0.03, 0.02), 0.5, 0.0)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [shell, frame_, dark, bright, grip_, rubber, inside, red, brass, copper]
SHELL, FRAME, DARK, BRIGHT, GRIP, RUBBER, INSIDE, RED, BRASS, COPPER = (paint.material for paint in paints)


def frame():
    body = slab('frame', [(-50, 32), (-54, 26, 2), (-68, 20, 3), (-56, 11, 5), (-44, 0, 8), (-47, -26, 8), (-58, -60, 10), (-66, -100, 3), (-14, -108, 3), (-1, -46, 8), (14, 1, 6), (22, 8, 3), (78, 8, 3), (88, 12, 2), (150, 16, 2), (152, 32)], -13, 13, FRAME, 2.6, 3, 6)
    cut(body, slab('well', [(-52, -84), (-60, -116), (-18, -116), (-13, -84)], -10.4, 10.4, INSIDE, 0))
    cut(body, slab('window', [(28, 22), (28, 2), (52, 2), (52, 22)], -5.2, 5.2, INSIDE, 0), slab('cocked', [(-80, 27), (-42, 27), (-42, 44), (-80, 44)], -4.8, 4.8, INSIDE, 0))
    for way in (-1, 1):
        cut(body, slab('panel', [(94, 17.6, 1), (146, 19.6, 1), (146, 28.6, 1), (94, 28.6, 1)], *sorted((way * 12.5, way * 20)), FRAME, 0, 1, 3))
    bow = strap('bow', [(10, 7), (12, -5, 9), (26, -19.4, 11), (62, -19.4, 9), (81, -10, 4), (84, 13)], 13, 3.4, FRAME, bevel=1.2, curve=8)
    cut(bow, *[slab('line', [(80, z), (90, z), (90, z + 1), (80, z + 1)], -5, 5, INSIDE, 0) for z in (-7, -4.6, -2.2, 0.2, 2.6)])
    return [body, bow]


def grips():
    rows = [(2, -14, 13, 25), (-16, -17, 17, 25), (-40, -24, 17.5, 25), (-70, -33, 17.5, 25), (-94, -40, 17.5, 26), (-101, -42, 15.6, 24)]
    hold = loft('hold', [(*row, 3) for row in rows], RUBBER, 40, 5, across='Z', bevel=1.4)
    cut(hold, slab('well', [(-52, -84), (-60, -116), (-18, -116), (-13, -84)], -10.4, 10.4, INSIDE, 0))
    cut(hold, slab('bottom', [(-90, -101), (30, -101), (30, -120), (-90, -120)], -30, 30, RUBBER, 0))
    made = [hold]
    for way in (-1, 1):
        face = slab('face', [(-31, -14, 5), (-36, -36, 6), (-53, -90, 4), (-27, -94, 4), (-15, -50, 6), (-6, -18, 5)], *sorted((way * 15, way * 18)), GRIP, 1.4, 3, 6)
        cut(face, lathe('bare', [(way * 12, 6), (way * 24, 6)], RUBBER, z=-52, axis='Y', at=-25, sides=36))
        made += [face, lathe('boss', [(way * 14, 5.6), (way * 16.8, 5.6), (way * 17.3, 5)], RUBBER, z=-52, axis='Y', at=-25, sides=36), slotted(-25, -52, way, 16.6, 3.4, BRIGHT, INSIDE, 1.5, 0.5 * way)]
    return made


def controls():
    made = [lathe('pin', [(-13.9, 2), (-13.5, 3), (13.5, 3), (13.9, 2)], BRIGHT, z=z, axis='Y', at=x, sides=20) for x, z in ((58, 24), (16, 18), (-38, 18))]
    stop = slab('stop', [(8, 30, 1), (10, 23, 2), (32, 22.4, 2), (49, 25, 2), (49, 29, 1), (26, 30, 1)], 12.6, 16, DARK, 1, 2)
    cut(stop, *[block('line', (x, x + 0.9), (15.2, 20), (20, 32), INSIDE, 0) for x in (11, 13.2, 15.4, 17.6)])
    button = lathe('button', [(12, 4.6), (15.6, 4.6), (16.2, 3.8)], DARK, z=8, axis='Y', at=13, sides=26)
    lever = slab('lever', [(66, 16, 2), (76, 16, 2), (76, 27, 2), (66, 27, 2)], 12.4, 14.4, DARK, 0.8, 2)
    cut(lever, *[block('line', (64, 78), (14, 18), (z, z + 0.8), INSIDE, 0) for z in (18.4, 20.4, 22.4, 24.4)])
    return [*made, stop, button, lever]


def barrel():
    body = run('barrel', both([(14, 33), (14, 36, 2), (15.4, 47, 4), (11, 60, 5), (5.4, 65, 2), (5, 68.4, 0.8)]), 62, 208, SHELL, 1.2, 3)
    cut(body, *[block('slot', (x, x + 3.4), (-8, 8), (66.6, 72), DARK, 0.3) for x in [70 + i * 7.4 for i in range(16)]])
    cut(body, lathe('bore', [(150, 6.6), (206, 6.6), (210, 9)], INSIDE, z=BORE, sides=6), lathe('gas', [(190, 3), (212, 3)], INSIDE, z=38, sides=28))
    ring = lathe('crown', [(207, 9.8), (209, 9.8), (209, 8.4), (206.6, 6.8)], BRIGHT, z=BORE, sides=44)
    for way in (-1, 1):
        cut(body, slab('flat', [(152, 32), (212, 32), (212, 41, 2), (152, 41, 2)], *sorted((way * 13.4, way * 20)), SHELL, 0))
    chamber = lathe('chamber', [(28, 9.4), (64, 9.4)], BRIGHT, z=BORE, sides=40)
    cut(chamber, lathe('hole', [(20, 7), (50, 7)], INSIDE, z=BORE, sides=32))
    front = slab('sight', [(192, 67), (204, 67), (202.4, 72, 0.6), (194, 72, 1)], -1.8, 1.8, DARK, 0.4, 2)
    base = slab('base', [(188, 66), (206, 66), (205, 69, 0.6), (189, 69, 0.6)], -4.6, 4.6, DARK, 0.5)
    return [body, ring, chamber, front, base]


def slide():
    body = run('slide', both([(15.8, 32.8), (15.8, 50, 2.4), (14, 60, 4), (7.4, 66, 2.4)]), -57.4, 62, SHELL, 1.4, 3)
    cut(body, lathe('tunnel', [(24, 9.8), (70, 9.8)], INSIDE, z=BORE, sides=40), block('under', (-70, 70), (-11, 11), (24, 38), INSIDE, 0))
    cut(body, slab('port', [(24, 45, 2), (61, 45, 2), (61, 80), (24, 80)], -24, 4, INSIDE, 0, 1, 5), slab('cocked', [(-70, 26), (-51, 26), (-51, 56), (-70, 56)], -4.8, 4.8, INSIDE, 0))
    combed(body, [-55 + i * 3 for i in range(5)], 1.5, 34, 43.4, 15.8, 1, SHELL)
    combed(body, [2 + i * 3.4 for i in range(6)], 1.7, 34, 49, 15.8, 1, SHELL)
    arms = []
    for way in (-1, 1):
        arm = slab('arm', [(56, 32.8), (150, 32.8, 1), (150, 38, 3), (146, 42.6, 3), (56, 42.6)], *sorted((way * 13.9, way * 16.6)), SHELL, 0.8, 2, 5)
        arms.append(cut(arm, slab('line', [(74, 37), (142, 37), (142, 38), (74, 38)], *sorted((way * 16.1, way * 20)), DARK, 0)))
        hub = lathe('hub', [(way * 15, 8.4), (way * 18, 8.4), (way * 18.7, 7.6)], FRAME, z=52, axis='Y', at=-36, sides=40)
        wing = slab('wing', [(-44, 47, 4), (-42, 58, 5), (-30, 60, 5), (-14, 65, 3), (-10, 60, 3), (-24, 48, 5)], *sorted((way * 16.4, way * 20)), FRAME, 1.2, 3, 6)
        shelf = slab('shelf', [(-20, 59.8, 1), (-10.4, 59.8, 1), (-11, 64, 1.4), (-19, 64, 1.4)], *sorted((way * 18, way * 22.7)), FRAME, 1, 2)
        cut(shelf, *[block('line', (x, x + 0.8), tuple(sorted((way * 22, way * 26))), (56, 68), INSIDE, 0) for x in (-18, -16, -14, -12)])
        arms += [hub, wing, shelf, slotted(-36, 52, way, 19.8, 4, BRIGHT, INSIDE, 1, 0.3), rivet('dot', -49.5, 49, way, 15.6, 1.3, RED, 0.35)]
    claw = slab('claw', [(-4, 54.4, 1), (24, 54.4, 1), (24, 58.6, 1), (-4, 58.6, 1)], -15.6, -10, DARK, 0.6)
    face = lathe('face', [(18, 8.6), (24.4, 8.6), (25, 8)], DARK, z=BORE, sides=32)
    pad = slab('pad', [(-54, 64.6), (-34, 64.6), (-34, 67.6, 1), (-54, 67.6, 1)], -12.4, 12.4, DARK, 0.8, 2)
    rear = slab('sight', [(-51, 66), (-40, 66), (-42, 70, 1), (-47, 72, 1), (-51, 72, 0.8)], -12, 12, DARK, 0.7, 2)
    cut(rear, block('notch', (-60, -36), (-2.4, 2.4), (68.4, 80), INSIDE, 0))
    pin = lathe('pin', [(-13, 1.2), (-12.6, 1.8), (12.6, 1.8), (13, 1.2)], BRIGHT, z=66, axis='Y', at=-38, sides=16)
    return [body, *arms, claw, face, pad, rear, pin]


def magazine():
    box = slab('box', [(-28, 25), (-32, 2), (-58, -104), (-20, -110), (-1, 0), (4, 23), (-6, 25)], -10, 10, DARK, 2, 3)
    cut(box, slab('mouth', [(-26, 12), (1, 9), (5, 32), (-27, 32)], -6.8, 6.8, INSIDE, 0))
    foot = slab('foot', [(-68, -101, 2), (-68.8, -109, 2), (-13, -117.7, 2), (-11, -110, 2)], -13.5, 13.5, DARK, 1.8, 3)
    return [box, foot]


def trigger():
    return [slab('trigger', [(33.7, 17, 1), (42, 17, 1), (43.6, 8, 6), (42.2, -2, 6), (47.1, -12.6, 1.4), (44, -14.3, 1), (37.4, -4, 8), (36.6, 6, 6)], -4.5, 4.5, DARK, 1.3, 3)]


def hammer():
    body = slab('hammer', [(-51.4, 26.3, 2), (-42.4, 28, 2), (-46, 44, 3), (-54, 52, 2), (-67.6, 57.7, 1), (-68, 52, 1.4), (-56, 42, 4)], -4, 4, DARK, 1, 2)
    return [cut(body, *[slab('line', [(-66.4 + i * 2, 60), (-65.6 + i * 2, 60), (-65.6 + i * 2, 56.2 - i * 0.8), (-66.4 + i * 2, 56.2 - i * 0.8)], -6, 6, INSIDE, 0) for i in range(5)])]


made = {
    'body': [*frame(), *grips(), *controls(), *barrel()], 'action': slide(), 'trigger': trigger(), 'hammer': hammer(), 'mag': magazine(),
    'rounds': stack((-18, 0), (-11, 23.4), LEAN, 3, 5, BRASS, COPPER, scale=1.3, long=1.08),
}
marks = {'leftGrip': (12 * MM, 12 * MM, -40 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (44 * MM, -16 * MM, 56 * MM), 'sights': (-46 * MM, 0, 73 * MM), 'pull': (-26 * MM, 0, 88 * MM), 'rightGrip': (-40.9 * MM, -32.7 * MM, -28 * MM), 'finger': (49.9 * MM, -1 * MM, 2.9 * MM), 'magazine': (-16 * MM, 0 * MM, 0 * MM)}
notes = {'style': 'slide', 'long': False, 'low': True, 'stroke': 42 * MM, 'pull': 'over'}
facts = {'butt': 68.77}
work('eagle', made, paints, marks, notes, {'trigger': (38 * MM, 0, 18 * MM), 'hammer': (-46 * MM, 0, 30 * MM)}, {'mag': 0.7, 'rounds': 0.6, 'body': 1, 'action': 1.15}, {'trigger': ('body',), 'hammer': ('body',), 'body': ('trigger', 'action'), 'action': (), 'mag': ('rounds',), 'rounds': ('mag',)}, facts)
