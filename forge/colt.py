import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from craft import timber
from paint import Paint, enamel, etched, plain, scuffed, steel
from shapes import MM, block, cut, lathe, loft, run, slab, strap
from sidearm import both, slotted
from smithy import work

BORE = 47.6
MUZZLE = 222
CORE = 34.6
RING = 13
ROD = (-10.6, 36)


def hardened(name, rough=0.3, wear=1.0):
    paint = Paint(name)
    cloud = paint.noise(paint.scaled(1, 1, 1), 62, 6, 0.62)
    drift = paint.noise(paint.scaled(1, 1, 1, (0.4, 0.2, 0.9)), 88, 5, 0.6)
    patchy = paint.noise(paint.scaled(1, 1, 1), 190, 5, 0.65)
    grit = paint.noise(paint.scaled(1, 1, 1), 1100, 3, 0.6)
    color = paint.mix(paint.between(cloud, 0.36, 0.5), (0.07, 0.078, 0.096), (0.165, 0.155, 0.15))
    color = paint.mix(paint.times(paint.between(cloud, 0.52, 0.64), 0.85), color, (0.2, 0.14, 0.088))
    color = paint.mix(paint.times(paint.between(drift, 0.55, 0.66), 0.75), color, (0.085, 0.07, 0.085))
    worn = scuffed(paint, patchy, 1.8, wear)
    crevice = paint.between(paint.shut(5), 0.3, 0.85, 1.0, 0.0)
    color = paint.mix(paint.times(worn, 0.7), color, (0.36, 0.35, 0.34))
    color = paint.mix(paint.times(crevice, 0.7), color, (0.014, 0.011, 0.009))
    gloss = paint.add(paint.between(cloud, 0.3, 0.7, rough - 0.03, rough + 0.09), paint.add(paint.times(grit, 0.06), paint.times(crevice, 0.25)))
    height = paint.add(paint.times(grit, 0.4), paint.times(worn, -0.4))
    return paint.finish(color, gloss, 0.86, height, 0.05, 0.5)


pack.clear()
left = etched('left', [('45 COLT', 118, 47.6, 5)], (100, 42), (138, 53), 1, 24)
low = etched('low', [('PAT. SEPT. 19. 1871', 46, 7.6, 3), ('187306', 24, 2.4, 3)], (8, -1), (72, 11), 1, 20)
shell = enamel('shell', (0.055, 0.066, 0.092), rough=0.23, wear=1.7, ridge=1.7, marks=(left,))
drum_ = enamel('drum', (0.058, 0.069, 0.095), rough=0.22, wear=1.9, ridge=1.7)
strap_ = enamel('strap', (0.05, 0.058, 0.078), rough=0.27, wear=2.0, ridge=2.0)
frame_ = hardened('frame')
bright = steel('bright', (0.38, 0.375, 0.365), bare=(0.58, 0.57, 0.55), rough=0.25, wear=0.7, warm=(0.27, 0.25, 0.22))
fire = steel('fire', (0.055, 0.07, 0.115), bare=(0.3, 0.32, 0.36), rough=0.2, wear=0.8, warm=(0.09, 0.07, 0.12))
wood = timber('wood', (0.27, 0.118, 0.045), (0.105, 0.037, 0.014), axis='z', gloss=0.32, wear=1.2)
inside = plain('inside', (0.016, 0.016, 0.016), 0.6, 0.6)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
lead = plain('lead', (0.17, 0.17, 0.175), 0.5, 0.8)
paints = [shell, drum_, strap_, frame_, bright, fire, wood, inside, brass, copper, lead]
SHELL, DRUM, STRAP, FRAME, BRIGHT, FIRE, WOOD, INSIDE, BRASS, COPPER, LEAD = (paint.material for paint in paints)


def ring(count, turn=0.0):
    return [(math.sin(k / count * math.tau + turn), math.cos(k / count * math.tau + turn)) for k in range(count)]


def cheek(name):
    return lathe(name, [(8, 15), (10, 19), (14, 21.6), (18, 22.4), (22.4, 22.4), (22.9, 21.8)], FRAME, z=CORE, sides=72)


def frame():
    body = slab('frame', [(-22, 42, 3), (-25, 30, 4), (-14, 6, 4), (2, 1, 4), (70, 3, 3), (79, 9, 4), (81, 20, 3), (81, 63.4, 1.6), (20, 63.4, 6), (6, 58, 8), (-10, 50, 6)], -8.4, 8.4, FRAME, 2.2, 4, 8)
    cut(body, slab('window', [(22.8, 11.6, 2), (68.2, 11.6, 2), (68.2, 57.4, 3), (22.8, 57.4, 3)], -20, 20, FRAME, 0, 1, 5))
    cut(body, slab('window', [(22, 14), (22, -8), (38, -8), (38, 14)], -3.8, 3.8, INSIDE, 0), slab('cocked', [(-40, 34), (-16, 28), (4, 34), (12, 80), (-40, 80)], -4.6, 4.6, INSIDE, 0))
    cut(body, slab('groove', [(-20, 70), (-20, 60.4), (90, 62), (90, 70)], -1.7, 1.7, INSIDE, 0))
    cut(body, lathe('way', [(0, 0.4), (3, 4.4), (8, 7.4), (23, 7.4)], INSIDE, y=-RING, z=CORE, sides=40))
    near, far = cheek('near'), cheek('far')
    cut(near, block('half', (0, 30), (-40, 6), (0, 80), FRAME, 0))
    cut(far, block('half', (0, 30), (-6, 40), (0, 80), FRAME, 0), block('door', (0, 30), (-40, -7.4), (22.6, 46.6), FRAME, 0), lathe('way', [(-20, 7.4), (30, 7.4)], INSIDE, y=-RING, z=CORE, sides=40))
    made = [body, near, far]
    front = slab('nose', [(68.4, 26, 2), (81, 26, 2), (81, 43, 3), (68.4, 43, 3)], -15.6, -7, FRAME, 1.6, 3)
    made.append(cut(front, lathe('hole', [(60, 3.4), (90, 3.4)], INSIDE, y=ROD[0], z=ROD[1], sides=24)))
    made += [slotted(x, z, way, 8.1, r, FIRE, INSIDE, 0.8, turn) for x, z, way, r, turn in ((36, 6.4, 1, 2.6, 0.3), (12, 12, 1, 2.8, -0.7), (-10, 18, 1, 3, 1.0), (36, 6.4, -1, 2.6, 0.9), (-10, 18, -1, 3, -0.4))]
    pin = lathe('pin', [(66, 3.4), (90, 3.4), (90.4, 4.2), (96, 4.2), (97, 3)], BRIGHT, z=CORE - 5, sides=28)
    catch = lathe('catch', [(-10.4, 2), (-10, 3), (10, 3), (10.4, 2)], FIRE, z=CORE - 5, axis='Y', at=75, sides=22)
    return [*made, pin, catch]


def gate():
    door = cheek('door')
    cut(door, block('up', (0, 40), (-40, 40), (46.2, 90), FRAME, 0), block('down', (0, 40), (-40, 40), (-20, 23), FRAME, 0), block('in', (0, 40), (-7.8, 40), (-20, 90), FRAME, 0))
    cut(door, lathe('way', [(12, 6.8), (40, 6.8)], INSIDE, y=-RING + 1.6, z=CORE, sides=36))
    tab = slab('tab', [(9, 41, 2), (18, 41, 2), (18, 45.6, 2), (10, 45.6, 2)], -23.8, -17, FRAME, 1.2, 3)
    return [door, tab]


def hilt():
    rows = [(16, -15, 8.2, 11, 3), (4, -15.4, 11.4, 16, 2.8), (-14, -18.6, 14, 18, 2.6), (-34, -26, 15.4, 18, 2.5), (-56, -38, 16.6, 19.4, 2.5), (-74, -50, 18, 22.6, 2.6), (-86, -57, 18.4, 25.4, 2.8), (-90, -58, 16.6, 24, 2.8)]
    hold = loft('hold', rows, WOOD, 44, 6, across='Z', bevel=1.2)
    back = strap('back', [(-19, 42), (-25.6, 30, 8), (-31, 8, 18), (-37, -14, 20), (-45, -36, 20), (-59, -60, 16), (-75, -78, 6), (-84, -88)], 13.4, 3.6, STRAP, bevel=1.4, curve=9)
    fore = strap('fore', [(3, 2), (-1.6, -14, 14), (-9.4, -34, 16), (-19.4, -56, 16), (-28, -74, 10), (-31.8, -89)], 11.4, 3.2, STRAP, bevel=1.2, curve=9)
    foot = slab('foot', [(-84.6, -86, 2), (-84.6, -91.4, 3), (-31, -91.4, 3), (-30, -87, 2)], -6.6, 6.6, STRAP, 1.4, 3)
    bow = strap('bow', [(3, 2), (4.4, -9, 8), (15, -24.4, 11), (42, -26, 13), (56, -12, 10), (57, 4)], 10, 3, STRAP, bevel=1.2, curve=9)
    return [hold, back, fore, foot, bow, *[slotted(x, z, way, 5.8, 2.2, FIRE, INSIDE, 0.7, 0.5) for x, z, way in ((-22, 36, 1), (-22, 36, -1))]]


def barrel():
    pipe = lathe('barrel', [(80.6, 9.4), (82, 10.4), (88, 10.2), (150, 9.2), (MUZZLE - 1.4, 8.5), (MUZZLE, 7.2)], SHELL, z=BORE, sides=60)
    cut(pipe, lathe('bore', [(150, 5.7), (MUZZLE - 2.4, 5.7), (MUZZLE + 1, 7.4)], INSIDE, z=BORE, sides=44))
    for k in range(6):
        turn = math.tau * k / 6
        cut(pipe, lathe('groove', [(160, 0.9), (MUZZLE + 8, 0.9)], INSIDE, y=math.cos(turn) * 5.8, z=BORE + math.sin(turn) * 5.8, sides=8))
    blade = slab('sight', [(195, 55), (214, 54), (212.6, 60, 4), (207, 64.6, 4), (201, 63, 5), (196, 57.4, 2)], -1.25, 1.25, SHELL, 0.4, 2, 6)
    tube = lathe('tube', [(81, 5.4), (82, 6), (172, 5.8), (174, 5), (174.4, 2.6)], SHELL, y=ROD[0], z=ROD[1], sides=40)
    cut(tube, slab('slot', [(88, 33.4, 1.6), (171, 33.4, 1.6), (171, 36.8, 1.6), (88, 36.8, 1.6)], -30, ROD[0] - 1, INSIDE, 0, 1, 5))
    web = slab('web', [(84, 36, 2), (172, 36, 3), (168, 43, 2), (84, 43, 2)], -10.4, -4.4, SHELL, 1, 2)
    screw = lathe('screw', [(29.4, 2.2), (30, 2.8), (31, 2.8)], FIRE, axis='Z', y=ROD[0], at=166, sides=20)
    throat = lathe('throat', [(66.4, 7.6), (81, 7.6)], BRIGHT, z=BORE, sides=36)
    cut(throat, lathe('hole', [(60, 5.8), (90, 5.8)], INSIDE, z=BORE, sides=30))
    return [pipe, blade, tube, web, screw, throat]


def ejector():
    rod = lathe('rod', [(80, 2.4), (170, 2.4)], BRIGHT, y=ROD[0], z=ROD[1], sides=20)
    stem = slab('stem', [(164.6, 33.8), (169.6, 33.8), (169.6, 36.4), (164.6, 36.4)], -17, ROD[0], BRIGHT, 0.4)
    head = lathe('head', [(163.4, 3.6), (164.4, 4.8), (169.6, 4.8), (170.8, 3.6)], FIRE, y=-15.6, z=34.4, sides=34)
    cut(head, lathe('dish', [(170, 2.8), (173, 4)], FIRE, y=-15.6, z=34.4, sides=26))
    return [rod, stem, head]


def drum():
    body = lathe('drum', [(25, 19.4), (25.8, 21.4), (26.6, 21.8), (62, 21.8), (65, 21), (66.4, 19.6)], DRUM, z=CORE, sides=96)
    cut(body, *[lathe('chamber', [(20, 6), (75, 6)], INSIDE, y=x * RING, z=CORE + y * RING, sides=32) for x, y in ring(6)])
    cut(body, *[lathe('flute', [(40, 0.4), (41.6, 3.2), (45, 5.2), (50, 6), (75, 6)], DRUM, y=x * 24.2, z=CORE + y * 24.2, sides=30) for x, y in ring(6, math.pi / 6)])
    cut(body, *[lathe('stop', [(29.4, 2), (35, 2)], INSIDE, y=x * 21.8, z=CORE + y * 21.8, sides=14) for x, y in ring(6, 0.22)])
    hub = lathe('hub', [(23.2, 6), (23.8, 6.8), (26, 6.8)], BRIGHT, z=CORE, sides=36)
    cut(hub, *[lathe('bite', [(20, 1.8), (30, 1.8)], INSIDE, y=x * 7, z=CORE + y * 7, sides=12) for x, y in ring(6)])
    nose = lathe('nose', [(64, 6), (67.4, 6), (67.8, 5.4)], BRIGHT, z=CORE, sides=32)
    return [body, hub, nose]


def cases():
    made = []
    for x, y in ring(6):
        at = {'y': x * RING, 'z': CORE + y * RING}
        made.append(lathe('case', [(23.4, 2.6), (23.4, 5.7), (23.7, 6.3), (24.8, 6.3), (25.1, 5.7), (57, 5.7), (57.4, 5.2)], BRASS, sides=28, **at))
        made.append(lathe('primer', [(23.2, 0.5), (23.2, 2.1), (23.5, 2.5), (24.2, 2.5)], COPPER, sides=18, **at))
        made.append(lathe('bullet', [(56, 5.5), (59.6, 5.3), (62.6, 4), (63.6, 3), (63.8, 0.3)], LEAD, sides=24, **at))
    return made


def trigger():
    return [slab('trigger', [(24, 9, 1), (31, 9, 1), (31.6, -1, 7), (30.4, -9, 7), (35.4, -17.4, 1.4), (32.6, -19, 1), (26, -10, 8), (25, 0, 7)], -3.4, 3.4, FIRE, 1.2, 3)]


def hammer():
    body = slab('hammer', [(-20, 18, 2), (-8, 18, 2), (3, 42, 1), (-5, 51, 2), (-13, 48, 4), (-24, 49, 6), (-37, 57.6, 4), (-41, 55, 2), (-33, 44, 8), (-22, 36, 5)], -4, 4, FRAME, 1.1, 3, 7)
    spur = slab('spur', [(-41.6, 56, 1), (-38, 59.2, 2), (-26, 51.4, 3), (-30, 48.4, 3)], -5.2, 5.2, FRAME, 1.3, 3)
    cut(spur, *[slab('line', [(-41 + i * 2, 62), (-40.2 + i * 2, 62), (-42.2 + i * 2, 57.8 - i * 1.2), (-43 + i * 2, 57.8 - i * 1.2)], -7, 7, INSIDE, 0) for i in range(6)])
    point = lathe('point', [(0, 2), (3.4, 1.8), (5.4, 0.8)], BRIGHT, z=46, sides=16)
    return [body, spur, point]


made = {'body': [*frame(), *hilt(), *barrel()], 'lid': gate(), 'bolt': ejector(), 'drum': drum(), 'cases': cases(), 'trigger': trigger(), 'hammer': hammer()}
marks = {'leftGrip': (12 * MM, 12 * MM, -40 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (14 * MM, -RING * MM, CORE * MM), 'sights': (14 * MM, 0, 64.6 * MM), 'rightGrip': (-38 * MM, -29.6 * MM, -24 * MM), 'finger': (39 * MM, -1 * MM, -4 * MM)}
notes = {'style': 'revolver', 'long': False, 'stroke': 60 * MM}
facts = {
    'poses': {
        'barrel': {'at': [-52, 50, 166], 'along': [0.2, -0.8, 0.45], 'across': [0, -0.5, -0.85]},
        'back': {'at': [-52, 50, 108], 'along': [0.2, -0.8, 0.45], 'across': [0, -0.5, -0.85]},
    },
}
pivots = {'trigger': (28 * MM, 0, 7 * MM), 'hammer': (-12 * MM, 0, 20 * MM), 'drum': (0, 0, CORE * MM), 'lid': (0, -18 * MM, 22 * MM)}
work('colt', made, paints, marks, notes, pivots, {'cases': 0.6, 'body': 1, 'drum': 1.2, 'lid': 1.2, 'bolt': 0.7}, {'trigger': ('body',), 'hammer': ('body',), 'body': ('trigger', 'lid'), 'lid': ('body',), 'bolt': (), 'drum': ('cases',), 'cases': ('drum',)}, facts)
