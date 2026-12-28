import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from mathutils import Matrix, Vector

import pack
from paint import enamel, etched, plain, steel
from rounds import pistol
from shapes import MM, block, cut, eased, lathe, loft, rivet, run, slab, strap
from smithy import work

BORE = 52
MUZZLE = 312
WELL = 118

pack.clear()
top = etched('top', [('STEN MK II', 0, 24, 5), ('F 40817', 0, 16.6, 4.2)], (-40, 12), (40, 30), 1, 24)
shell = enamel('shell', (0.092, 0.094, 0.092), rough=0.44, wear=2.0, dust=0.6)
case_ = enamel('case', (0.08, 0.082, 0.08), rough=0.48, wear=1.9, dust=0.7, marks=(top,))
frame_ = steel('frame', (0.105, 0.102, 0.096), rough=0.42, wear=1.7, warm=(0.15, 0.115, 0.08), ridge=4)
tube_ = steel('tube', (0.09, 0.089, 0.087), rough=0.34, wear=0.9, soft=0.4)
weld_ = steel('weld', (0.15, 0.145, 0.135), rough=0.5, wear=0.9, warm=(0.19, 0.14, 0.09))
bright = steel('bright', (0.38, 0.375, 0.365), bare=(0.56, 0.55, 0.53), rough=0.26, wear=0.6, warm=(0.27, 0.25, 0.22))
tin = steel('tin', (0.12, 0.118, 0.114), rough=0.38, wear=1.3, warm=(0.145, 0.125, 0.105))
inside = plain('inside', (0.016, 0.016, 0.016), 0.6, 0.6)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [shell, case_, frame_, tube_, weld_, bright, tin, inside, brass, copper]
SHELL, CASE, FRAME, TUBE, WELD, BRIGHT, TIN, INSIDE, BRASS, COPPER = (paint.material for paint in paints)


def bead(name, spots, thick=1.5):
    made = []
    for (a, b, c), (d, e, f) in zip(spots, spots[1:]):
        count = max(2, round(math.dist((a, b, c), (d, e, f)) / 3.2))
        for k in range(count):
            t = k / count
            x, y, z = a + (d - a) * t, b + (e - b) * t, c + (f - c) * t
            made.append(lathe(name, [(x - 1.7, 0.5), (x - 0.9, thick), (x + 0.9, thick), (x + 1.7, 0.5)], WELD, y=y, z=z, sides=9))
    return made


def receiver():
    body = lathe('receiver', [(-116, 17.4), (-115, 18.8), (160, 18.8), (161, 18)], SHELL, z=BORE, sides=64)
    cut(body, lathe('tunnel', [(-60, 15.6), (156, 15.6)], INSIDE, z=BORE, sides=44))
    cut(body, slab('port', [(94, 45, 5), (142, 45, 5), (142, 66, 5), (94, 66, 5)], -30, -6, INSIDE, 0, 1, 6))
    cut(body, slab('track', [(-14, 57, 2), (92, 57, 2), (92, 63.4, 2), (6, 63.4), (6, 72, 2), (-14, 72, 2)], -30, -7, INSIDE, 0, 1, 5))
    cut(body, lathe('mouth', [(8, 14), (24, 14)], INSIDE, z=BORE, axis='Y', at=WELL, sides=40))
    cap = lathe('cap', [(-121, 13), (-120, 16), (-118, 17), (-112, 17)], FRAME, z=BORE, sides=60)
    cut(cap, lathe('dish', [(-124, 9), (-118.6, 8)], INSIDE, z=BORE, sides=40))
    button = lathe('button', [(-123.4, 4.4), (-122.6, 5.8), (-117, 6.4)], BRIGHT, z=BORE, sides=34)
    rings = [lathe('ring', [(x, 18.6), (x + 0.8, 20.2), (x + 5, 20.2), (x + 5.8, 18.6)], SHELL, z=BORE, sides=64) for x in (-114,)]
    seam = slab('seam', [(-104, 70), (88, 70), (88, 71.3), (-104, 71.3)], -1.6, 1.6, WELD, 0.5, 2)
    return [body, cap, button, *rings, seam]


def well():
    hub = lathe('hub', [(86, 19), (86.8, 21.6), (149.2, 21.6), (150, 19)], CASE, z=BORE, sides=64)
    cut(hub, slab('port', [(93, 44, 5), (143, 44, 5), (143, 67, 5), (93, 67, 5)], -30, -4, INSIDE, 0, 1, 6))
    box = slab('box', [(WELL - 23, BORE - 15.4, 3), (WELL + 23, BORE - 15.4, 3), (WELL + 23, BORE + 15.4, 3), (WELL - 23, BORE + 15.4, 3)], 12, 62, CASE, 1.4, 3)
    cut(box, block('mouth', (WELL - 18, WELL + 18), (18, 80), (BORE - 11.4, BORE + 11.4), INSIDE, 0))
    lip = slab('lip', [(WELL - 25, BORE - 17.4, 3), (WELL + 25, BORE - 17.4, 3), (WELL + 25, BORE + 17.4, 3), (WELL - 25, BORE + 17.4, 3)], 56, 62.6, CASE, 1.4, 3)
    cut(lip, block('mouth', (WELL - 18, WELL + 18), (18, 80), (BORE - 11.4, BORE + 11.4), INSIDE, 0))
    catch = slab('catch', [(WELL - 32, BORE - 7, 2), (WELL - 24, BORE - 7, 2), (WELL - 24, BORE + 7, 2), (WELL - 32, BORE + 7, 2)], 28, 66, FRAME, 1.4, 3)
    cut(catch, *[slab('line', [(WELL - 40, z), (WELL - 30.8, z), (WELL - 30.8, z + 1.2), (WELL - 40, z + 1.2)], 48, 70, INSIDE, 0) for z in (BORE - 4, BORE - 1.4, BORE + 1.2, BORE + 3.8)])
    ribs = [slab('rib', [(WELL - 14, z, 1), (WELL + 14, z, 1), (WELL + 14, z + 2.4, 1), (WELL - 14, z + 2.4, 1)], 26, 50, CASE, 0.8, 2) for z in (BORE + 14, BORE - 16.4)]
    plunger = lathe('plunger', [(20, 3), (23, 4.4), (28, 4.4), (29, 3.4)], BRIGHT, axis='Z', at=100, sides=24)
    return [hub, box, lip, catch, *ribs, plunger, *bead('bead', [(WELL - 22, 20, BORE + 14.6), (WELL + 22, 20, BORE + 14.6)])]


def lower():
    box = slab('case', [(-62, 36), (-62, 16, 4), (-54, 9, 4), (58, 9, 4), (68, 18, 4), (68, 36)], -13.6, 13.6, CASE, 1.8, 3)
    cut(box, block('slot', (22, 50), (-4, 4), (0, 18), INSIDE, 0))
    cut(box, *[slab('panel', [(-52, 13.4, 2), (56, 13.4, 2), (60, 20, 2), (60, 30, 2), (-52, 30, 2)], *sorted((way * 13, way * 18)), CASE, 0, 1, 5) for way in (-1, 1)])
    made = [box]
    select = lathe('select', [(-19, 3.4), (-18, 4.6), (18, 4.6), (19, 3.4)], BRIGHT, z=22, axis='Y', at=22, sides=28)
    cut(select, *[lathe('ring', [(way * 18, 2), (way * 22, 2)], INSIDE, z=22, axis='Y', at=22, sides=18) for way in (-1, 1)])
    made += [select, *[rivet('pin', x, z, way, 13, 2.6, BRIGHT, 1.2) for x, z in ((44, 25), (-42, 24)) for way in (-1, 1)]]
    bow = strap('bow', [(8, 10), (9, -8, 8), (20, -21, 9), (52, -21, 9), (63, -9, 7), (64, 12)], 11, 3, CASE, bevel=1, curve=8)
    for way in (-1, 1):
        made += bead('bead', [(-58, way * 13.4, 34.4), (62, way * 13.4, 34.4)], 1.4)
    return [*made, bow]


def stock():
    rows = [(18, -14, 9, 15, 2.6), (8, -14, 11.6, 17, 2.4), (-10, -17, 13, 18, 2.3), (-32, -23, 13.4, 18.4, 2.3), (-56, -30, 13.6, 19, 2.3), (-80, -37, 13.8, 20, 2.3), (-90, -40, 13, 19.6, 2.3), (-93, -40.6, 11, 17, 2.3)]
    grip = loft('grip', rows, FRAME, 44, 5, across='Z')
    cut(grip, *[slab('flute', [(-30 - i * 4.6, -22 - i * 15, 2.4), (-8 - i * 4.6, -18 - i * 15, 2.4), (-8 - i * 4.6, -13 - i * 15, 2.4), (-30 - i * 4.6, -17 - i * 15, 2.4)], *sorted((way * 11.8, way * 20)), FRAME, 0, 1, 6) for i in range(5) for way in (-1, 1)])
    clip = slab('clip', [(-128, 34, 3), (-118, 30, 3), (-60, 30, 2), (-60, 37), (-118, 37), (-118, 70, 3), (-126, 72, 3)], -9, 9, FRAME, 1.4, 3, 6)
    line = [(-122, 34), (-168, 27, 20), (-250, 16, 20), (-326, 6)]
    upper = strap('upper', line, 15, 15, FRAME, bevel=0, curve=8)
    low = strap('low', [(-46, -84), (-110, -52, 34), (-200, -58, 30), (-326, -84)], 15, 15, FRAME, bevel=0, curve=9)
    for tube in (upper, low):
        eased(tube, 6.4, 5)
    plate = slab('plate', [(-322, 30, 3), (-329, 30, 3), (-333, -30, 20), (-329, -104, 3), (-322, -104, 3)], -17, 17, FRAME, 1.6, 3, 9)
    cut(plate, *[slab('hole', [(-340, z - 7, 6), (-300, z - 7, 6), (-300, z + 7, 6), (-340, z + 7, 6)], -5, 5, INSIDE, 0) for z in (-30,)])
    joints = [*bead('bead', [(-321, 7, 13), (-321, -7, 13)], 2), *bead('bead', [(-321, 7, -76), (-321, -7, -76)], 2), *bead('bead', [(-48, 6.6, -78), (-58, 6.6, -72)], 2), *bead('bead', [(-48, -6.6, -78), (-58, -6.6, -72)], 2)]
    return [grip, clip, upper, low, plate, *joints]


def barrel():
    line = [(158, 19), (159, 21), (170, 21), (171, 20)]
    nut = lathe('nut', line, SHELL, z=BORE, sides=60)
    cut(nut, *[lathe('knurl', [(156, 1), (174, 1)], INSIDE, y=math.cos(math.tau * i / 40) * 21.5, z=BORE + math.sin(math.tau * i / 40) * 21.5, sides=6) for i in range(40)])
    sleeve = lathe('sleeve', [(168, 18.6), (240, 18.6), (241.6, 17), (241.6, 8)], SHELL, z=BORE, sides=64)
    cut(sleeve, lathe('hollow', [(166, 16.4), (239, 16.4)], INSIDE, z=BORE, sides=48))
    for row, x in enumerate((183, 204, 225)):
        for k in range(6):
            turn = math.tau * (k + 0.5 * (row % 2)) / 6
            hole = lathe('hole', [(12, 5), (24, 5)], INSIDE, sides=28, axis='Z', at=0)
            hole.data.transform(Matrix.Translation(Vector((x * MM, 0, BORE * MM))) @ Matrix.Rotation(turn, 4, 'X'))
            cut(sleeve, hole)
    pipe = lathe('barrel', [(166, 8.4), (296, 7.6), (297, 9), (306, 9), (MUZZLE - 1.2, 8.4), (MUZZLE, 7.2)], TUBE, z=BORE, sides=44)
    cut(pipe, lathe('bore', [(250, 4.6), (MUZZLE - 2, 4.6), (MUZZLE + 1, 6.2)], INSIDE, z=BORE, sides=32))
    return [nut, sleeve, pipe]


def sights():
    foot = slab('foot', [(-106, 68), (-86, 68), (-88, 75, 2), (-104, 75, 2)], -8.6, 8.6, FRAME, 1.2, 2)
    leaf = slab('leaf', [(-100, 72), (-95.6, 72), (-95.6, 88, 4), (-100, 88, 4)], -8, 8, FRAME, 0.7, 2)
    cut(leaf, lathe('eye', [(-110, 2.5), (-80, 2.5)], INSIDE, z=82, sides=28), lathe('dish', [(-104, 4.4), (-99, 2.6)], INSIDE, z=82, sides=28))
    front = slab('front', [(148, 72), (158, 72), (156.4, 83, 1), (152, 83, 1)], -1.5, 1.5, FRAME, 0.4, 2)
    base = slab('base', [(144, 69), (160, 69), (158, 75, 1), (146, 75, 1)], -7, 7, FRAME, 1, 2)
    ears = [slab('ear', [(146, 73), (158, 73), (156, 84, 3), (149, 84, 3)], *sorted((way * 5.2, way * 7)), FRAME, 0.6, 2) for way in (-1, 1)]
    return [foot, leaf, front, base, *ears, *bead('bead', [(-104, 8.6, 69), (-88, 8.6, 69)], 1.3), *bead('bead', [(-104, -8.6, 69), (-88, -8.6, 69)], 1.3)]


def action():
    body = lathe('bolt', [(62, 13), (63, 15), (146, 15), (147, 14)], BRIGHT, z=BORE, sides=44)
    stem = lathe('stem', [(-34, 4), (-12, 4)], BRIGHT, z=60, axis='Y', at=86, sides=22)
    knob = lathe('knob', [(-51, 3), (-50, 5), (-47, 5.8), (-36, 5.4), (-33, 4.4)], BRIGHT, z=60, axis='Y', at=86, sides=32)
    return [body, stem, knob]


def trigger():
    return [slab('blade', [(28, 16, 3), (40, 16, 3), (43, 4, 6), (40, -7, 8), (44, -16, 2), (41.4, -17, 1), (35, -7, 8), (36, 4, 6), (29, 10, 4)], -3.6, 3.6, BRIGHT, 1.3, 2)]


def magazine():
    box = slab('box', [(WELL - 16, BORE - 10.4, 2.4), (WELL + 16, BORE - 10.4, 2.4), (WELL + 16, BORE + 10.4, 2.4), (WELL - 16, BORE + 10.4, 2.4)], 20, 214, TIN, 0.6, 2)
    cut(box, block('mouth', (WELL - 13, WELL + 13), (10, 28), (BORE - 7, BORE + 7), INSIDE, 0))
    beads = [slab('bead', [(x, z - 0.8), (x + 3.6, z - 0.8), (x + 3.6, z + 0.8), (x, z + 0.8)], 66, 204, TIN, 0.6, 2) for x in (WELL - 9, WELL + 4) for z in (BORE - 10.6, BORE + 10.6)]
    cut(box, *[lathe('hole', [(BORE + 8, 1.9), (BORE + 14, 1.9)], INSIDE, axis='Z', at=WELL - 0.6, y=y, sides=16) for y in range(76, 206, 20)])
    foot = slab('foot', [(WELL - 19, BORE - 12.6, 2), (WELL + 19, BORE - 12.6, 2), (WELL + 19, BORE + 12.6, 2), (WELL - 19, BORE + 12.6, 2)], 213, 219, TIN, 1.4, 3)
    return [box, *beads, foot]


def rounds():
    made = []
    for y, z in ((19, BORE - 2.6), (24, BORE + 2.8)):
        made += pistol(WELL, y, z, BRASS, COPPER)
    return made


made = {'body': [*receiver(), *well(), *lower(), *stock(), *barrel(), *sights()], 'action': action(), 'trigger': trigger(), 'mag': magazine(), 'rounds': rounds()}
marks = {
    'finger': (38 * MM, 0, -4 * MM), 'rightGrip': (-14 * MM, 0, -20 * MM), 'magazine': (WELL * MM, 120 * MM, BORE * MM), 'leftGrip': (206 * MM, 0, 32 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (WELL * MM, -20 * MM, 56 * MM),
    'sights': (-98 * MM, 0, 82 * MM), 'pull': (86 * MM, -62 * MM, 62 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 62 * MM, 'pull': 'R'}
facts = {'held': [104, BORE - 10.4, 176, BORE + 10.4, WELL], 'drawn': [120, -10, 0]}
work('sten', made, paints, marks, notes, {'trigger': (34 * MM, 0, 18 * MM)}, {'rounds': 0.6, 'action': 0.8}, {'trigger': ('body',), 'body': ('trigger',), 'action': (), 'mag': (), 'rounds': ('mag',)}, facts)
