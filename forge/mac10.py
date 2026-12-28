import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from craft import hide
from paint import enamel, etched, plain, polymer, steel
from rounds import pistol
from shapes import MM, block, cut, lathe, rivet, run, slab, strap
from sidearm import both, slotted
from smithy import work

BORE = 62
REAR, FRONT, MUZZLE = -112, 130, 160

pack.clear()
left = etched('left', [('M10  CAL. .45 ACP', 46, 40, 4.6), ('S.M.G.  S/N 2-4071', 46, 33.4, 3.6)], (0, 28), (92, 46), 1, 20)
modes = etched('modes', [('FIRE', 58, 25, 3.2), ('SAFE', 76, 25, 3.2)], (48, 20), (88, 30), -1, 20)
upper_ = enamel('upper', (0.074, 0.076, 0.074), rough=0.5, wear=1.9, dust=0.6)
lower_ = enamel('lower', (0.064, 0.066, 0.064), rough=0.54, wear=1.8, dust=0.7, marks=(left, modes))
dark = enamel('dark', (0.052, 0.053, 0.053), rough=0.44, wear=1.7, dust=0.3)
wire = steel('wire', (0.12, 0.12, 0.117), rough=0.36, wear=1.3, warm=(0.14, 0.125, 0.11))
barrel_ = steel('barrel', (0.1, 0.1, 0.1), rough=0.32, wear=0.9, soft=0.3)
bright = steel('bright', (0.34, 0.335, 0.325), bare=(0.54, 0.53, 0.51), rough=0.27, wear=0.8, warm=(0.22, 0.2, 0.18))
tin = steel('tin', (0.115, 0.114, 0.111), rough=0.37, wear=1.3, warm=(0.14, 0.125, 0.11))
plastic = polymer('plastic', (0.034, 0.034, 0.034), rough=0.5, wear=1.5, dust=0.6)
web = hide('web', (0.105, 0.1, 0.066), 0.84, 1500, 0.5, 0.16)
thread = polymer('thread', (0.15, 0.145, 0.105), rough=0.9, wear=0.4, dust=0.8)
inside = plain('inside', (0.016, 0.016, 0.016), 0.6, 0.6)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [upper_, lower_, dark, wire, barrel_, bright, tin, plastic, web, thread, inside, brass, copper]
UPPER, LOWER, DARK, WIRE, BARREL, BRIGHT, TIN, PLASTIC, WEB, THREAD, INSIDE, BRASS, COPPER = (paint.material for paint in paints)


def upper():
    body = run('upper', both([(19.4, 47), (19.4, 80, 5), (14, 84.4, 3)]), REAR, FRONT, UPPER, 1.4, 3, 6)
    cut(body, block('hollow', (REAR + 8, FRONT - 14), (-16.4, 16.4), (40, 80.6), INSIDE, 0))
    cut(body, slab('slot', [(-24, 78, 0), (-24, 90), (92, 90), (92, 78)], -4.4, 4.4, INSIDE, 0))
    cut(body, slab('port', [(36, 55, 3), (88, 55, 3), (88, 74, 3), (36, 74, 3)], -30, -10, INSIDE, 0, 1, 5))
    cut(body, *[slab('bead', [(-100, z, 1.4), (-30, z, 1.4), (-30, z + 3, 1.4), (-100, z + 3, 1.4)], *sorted((way * 18.6, way * 24)), UPPER, 0, 1, 5) for z in (56, 66) for way in (-1, 1)])
    cut(body, *[slab('bead', [(102, z, 1.4), (122, z, 1.4), (122, z + 3, 1.4), (102, z + 3, 1.4)], *sorted((way * 18.6, way * 24)), UPPER, 0, 1, 5) for z in (56, 66) for way in (-1, 1)])
    made = [body]
    made += [rivet('weld', x, 51, way, 19.2, 2, UPPER, 0.5) for x in (-96, -64, -32, 24, 104, 120) for way in (-1, 1)]
    face = run('face', both([(18.4, 32, 3), (18.4, 79, 5), (13.4, 83.2, 3)]), FRONT - 1, FRONT + 2.6, UPPER, 1, 2, 6)
    made.append(face)
    rims = [slab('rim', [(-24, 83.4, 1), (92, 83.4, 1), (92, 85.4, 1), (-24, 85.4, 1)], *sorted((way * 4.4, way * 6.4)), UPPER, 0.6, 2) for way in (-1, 1)]
    return made + rims


def back():
    plate = run('plate', both([(18.2, 33, 3), (18.2, 78, 5), (13, 82.4, 3)]), REAR - 3.4, REAR + 1, LOWER, 1.1, 3, 6)
    cut(plate, run('inset', both([(12.6, 52, 2), (12.6, 74, 3)]), REAR - 8, REAR - 2.2, LOWER, 0, 1, 5))
    disc = lathe('disc', [(REAR - 4.8, 5.4), (REAR - 4.2, 6.6), (REAR - 1, 7)], BRIGHT, z=BORE, sides=36)
    cut(disc, lathe('dish', [(REAR - 9, 3.4), (REAR - 3.6, 3)], INSIDE, z=BORE, sides=26))
    studs = [lathe('stud', [(REAR - 4.6, 1.6), (REAR - 4, 2.4), (REAR - 2, 2.6)], BRIGHT, y=y, z=z, sides=18) for y in (-13, 13) for z in (44, 78 - 2)]
    ribs = [run('rib', [(y - 1, 53), (y + 1, 53), (y + 1, 73), (y - 1, 73)], REAR - 3.4, REAR - 2, LOWER, 0.5) for y in (-9.6, 9.6)]
    return [plate, disc, *studs, *ribs]


def lower():
    body = run('lower', [(-18.6, 49), (-18.6, 31, 3), (18.6, 31, 3), (18.6, 49)], REAR + 1, FRONT, LOWER, 1, 3, 6)
    cut(body, block('line', (REAR - 4, FRONT + 4), (-30, 30), (48, 60), INSIDE, 0))
    cut(body, slab('window', [(30, 40), (30, 20), (52, 20), (52, 40)], -4.6, 4.6, INSIDE, 0))
    made = [body]
    for way in (-1, 1):
        spread = lambda a, b: sorted((way * a, way * b))
        made.append(slab('press', [(-98, 36, 2.6), (-34, 36, 2.6), (-34, 42, 2.6), (-98, 42, 2.6)], *spread(17.6, 20), LOWER, 1.1, 3, 6))
        made.append(slab('press', [(98, 36, 2.6), (122, 36, 2.6), (122, 42, 2.6), (98, 42, 2.6)], *spread(17.6, 20), LOWER, 1.1, 3, 6))
        made += [rivet('pin', x, z, way, 18.2, r, BRIGHT, 1) for x, z, r in ((-22, 38, 2.8), (20, 44, 2.2), (92, 44, 2.6))]
    safety = slab('safety', [(60, 28, 2), (74, 28, 2), (74, 32, 1), (60, 32, 1)], -6, 6, DARK, 1, 2)
    cut(safety, *[block('line', (x, x + 0.9), (-9, 9), (26, 28.8), INSIDE, 0) for x in (62, 64.6, 67.2, 69.8)])
    switch = slab('switch', [(84, 36, 3), (92, 36, 3), (92, 42, 3), (84, 42, 3)], 18, 22, DARK, 1.1, 2)
    cut(switch, slab('slit', [(83, 38.4), (93, 38.4), (93, 39.6), (83, 39.6)], 21, 26, INSIDE, 0))
    bow = strap('bow', [(20, 32), (22, 6, 5), (32, 0, 9), (62, 0, 10), (78, 14, 8), (81, 32)], 14, 2.6, LOWER, bevel=0.9, curve=8)
    hook = strap('hook', [(112, 32), (112, 20, 5), (126, 20, 5), (127, 32)], 11, 2.4, DARK, bevel=0.7, curve=6)
    return [*made, safety, switch, bow, hook]


def grip():
    shaft = slab('shaft', [(-22, 34), (-23, 0, 6), (-22, -74, 2), (24, -74, 2), (22, 0, 4), (22, 34)], -14.2, 14.2, LOWER, 2.6, 4, 6)
    cut(shaft, block('well', (-17.6, 18.4), (-11.4, 11.4), (-90, -52), INSIDE, 0))
    cut(shaft, *[slab('panel', [(-14, 16, 3), (-14, -62, 3), (15, -62, 3), (15, 16, 3)], *sorted((way * 13.4, way * 20)), LOWER, 0, 1, 6) for way in (-1, 1)])
    ribs = [slab('rib', [(-10.6, z, 1.2), (11.6, z, 1.2), (11.6, z + 2.6, 1.2), (-10.6, z + 2.6, 1.2)], *sorted((way * 12.8, way * 14.4)), LOWER, 0.8, 2) for z in range(-56, 12, 9) for way in (-1, 1)]
    spine = slab('spine', [(-20, 26), (-32, 22, 6), (-28.6, 6, 8), (-30, -28, 14), (-30, -72, 4), (-20, -72)], -13.6, 13.6, PLASTIC, 3.2, 4, 8)
    cut(spine, *[slab('line', [(-40, z), (-27.8, z), (-27.8, z + 1.5), (-40, z + 1.5)], -20, 20, INSIDE, 0) for z in range(-62, 4, 6)])
    catch = slab('catch', [(-28, -72, 2), (-20, -72), (-20, -82, 2), (-27, -84, 3)], -7, 7, DARK, 1.2, 2)
    lip = slab('lip', [(-23.4, -70, 1), (25.4, -70, 1), (25.4, -75.6, 1), (-23.4, -75.6, 1)], -15.4, 15.4, LOWER, 1, 2)
    cut(lip, block('well', (-17.6, 18.4), (-11.4, 11.4), (-90, -52), INSIDE, 0))
    return [shaft, *ribs, spine, catch, lip]


def barrel():
    collar = lathe('collar', [(FRONT, 15), (FRONT + 4, 15), (FRONT + 5, 14)], DARK, z=BORE, sides=44)
    line = [(FRONT + 4, 10.8)]
    for k in range(9):
        x = FRONT + 6 + k * 2.3
        line += [(x, 9.8), (x + 1.1, 10.9)]
    pipe = lathe('barrel', [*line, (MUZZLE - 1.4, 9.8), (MUZZLE, 8.4)], BARREL, z=BORE, sides=44)
    cut(pipe, lathe('bore', [(FRONT - 10, 5.8), (MUZZLE - 2.4, 5.8), (MUZZLE + 1, 7.6)], INSIDE, z=BORE, sides=32))
    return [collar, pipe]


def sling():
    loop = strap('loop', [(114, 23.6), (113.4, 10, 14), (113, -30, 20), (114.6, -66, 9), (121, -74, 7), (128.4, -66, 9), (129.6, -30, 20), (127, 10, 14), (124.6, 23.6)], 24, 2.8, WEB, bevel=0.8, curve=8)
    head = strap('head', [(113.4, 14), (113.8, 24.4, 5), (119, 27.6, 5), (124.8, 24.4, 5), (125.4, 14)], 24, 2.6, WEB, bevel=0.7, curve=7)
    made = [loop, head]
    for y in range(-10, 12, 2):
        for x, z in ((110.9, 9), (111.2, 5), (111.1, -56), (130.4, 9), (130.8, 5), (130.6, -56)):
            made.append(slab('stitch', [(x - 0.9, z - 0.5), (x + 0.9, z - 0.5), (x + 0.9, z + 0.5), (x - 0.9, z + 0.5)], y - 0.7, y + 0.7, THREAD, 0.3, 1))
    ribs = [slab('line', [(110.4, -62), (112.4, -62), (112.4, 2), (110.4, 2)], y - 0.5, y + 0.5, WEB, 0.3, 1) for y in (-8, -4, 0, 4, 8)]
    return [*made, *ribs]


def sights():
    ears = [slab('ear', [(REAR + 2, 80), (REAR + 18, 80), (REAR + 14, 95, 4), (REAR + 5, 97, 4)], *sorted((way * 8.4, way * 10.6)), UPPER, 0.8, 2) for way in (-1, 1)]
    leaf = slab('leaf', [(REAR + 7, 80), (REAR + 10, 80), (REAR + 10, 98, 1), (REAR + 7, 98, 1)], -8.6, 8.6, UPPER, 0.6, 2)
    cut(leaf, lathe('eye', [(REAR, 2.7), (REAR + 20, 2.7)], INSIDE, z=93, sides=28))
    wings = [slab('wing', [(106, 80), (124, 80), (120, 94, 4), (112, 97, 4)], *sorted((way * 6.8, way * 9)), UPPER, 0.8, 2) for way in (-1, 1)]
    post = slab('post', [(113, 82), (118, 82), (117, 93, 0.6), (114, 93, 0.6)], -1.2, 1.2, DARK, 0.3)
    foot = slab('foot', [(104, 82), (126, 82), (124, 86, 1), (106, 86, 1)], -9, 9, UPPER, 0.8, 2)
    return [*ears, leaf, *wings, post, foot]


def stock():
    made = [lathe('rail', [(REAR - 168, 3), (REAR + 6, 3)], WIRE, y=way * 15, z=40, sides=20) for way in (-1, 1)]
    made += [run('sleeve', [(way * 15 - 4.6, 35.4, 2), (way * 15 + 4.6, 35.4, 2), (way * 15 + 4.6, 44.6, 2), (way * 15 - 4.6, 44.6, 2)], REAR - 8, REAR + 2, DARK, 0.8, 2) for way in (-1, 1)]
    made += [strap('arm', [(REAR - 166, 42), (REAR - 176, 38, 7), (REAR - 178, 20, 8), (REAR - 178, -44, 9), (REAR - 170, -54)], 6, 6, WIRE, y=way * 15, bevel=2.4, curve=8) for way in (-1, 1)]
    bar = lathe('bar', [(-15, 3), (15, 3)], WIRE, z=-53, axis='Y', at=REAR - 171, sides=18)
    hub = lathe('hub', [(-18.6, 4), (-18, 5.4), (18, 5.4), (18.6, 4)], DARK, z=39, axis='Y', at=REAR - 171, sides=28)
    pad = slab('pad', [(REAR - 183, 12, 2), (REAR - 175.6, 12, 2), (REAR - 175.6, -40, 2), (REAR - 183, -40, 2)], -18, 18, PLASTIC, 1.8, 3)
    cut(pad, *[slab('line', [(REAR - 190, z), (REAR - 181.8, z), (REAR - 181.8, z + 1.6), (REAR - 190, z + 1.6)], -30, 30, INSIDE, 0) for z in range(-34, 10, 6)])
    return [*made, bar, hub, pad]


def handle():
    stem = slab('stem', [(66, 78), (78, 78), (78, 88), (66, 88)], -3.6, 3.6, DARK, 0.6)
    knob = lathe('knob', [(85.6, 7), (86.6, 9.4), (89, 9.6), (89.6, 8.6), (91.2, 8.6), (91.8, 9.8), (93.4, 9.8), (94, 8.8), (95.6, 8.8), (96.2, 9.8), (99, 9.6), (100.6, 8.4), (101, 2)], DARK, axis='Z', at=72, sides=44)
    cut(knob, slab('sight', [(50, 88.6), (96, 88.6), (96, 110), (50, 110)], -3.2, 3.2, INSIDE, 0))
    return [stem, knob]


def bolt():
    body = slab('bolt', [(28, 50, 1), (92, 50, 1), (92, 76, 2), (28, 76, 2)], -16, 14, BRIGHT, 1.2, 2)
    cut(body, *[slab('line', [(x, 44), (x + 1.6, 44), (x + 1.6, 80), (x, 80)], -20, -15, INSIDE, 0) for x in (36, 41, 46)])
    return [body, block('claw', (68, 91), (-16.4, -14), (60, 63.4), DARK, 0.5)]


def trigger():
    return [slab('blade', [(34, 38, 3), (44, 38, 3), (48.6, 26, 6), (46.4, 13, 9), (51, 4, 2), (48.2, 2.6, 1), (41.6, 13, 8), (42, 25, 6), (35, 32, 4)], -4.4, 4.4, DARK, 1.3, 2)]


def magazine():
    box = slab('box', [(-16, 30), (-16, -206), (17, -206), (17, 30)], -10.4, 10.4, TIN, 2.4, 4)
    cut(box, slab('mouth', [(-13, 40), (14, 40), (14, 20), (-13, 20)], -7.4, 7.4, INSIDE, 0))
    beads = [slab('bead', [(x, 10, 1.4), (x + 3.4, 10, 1.4), (x + 3.4, -196, 1.4), (x, -196, 1.4)], *sorted((way * 9.8, way * 11.2)), TIN, 0.7, 2) for x in (-8, 5.4) for way in (-1, 1)]
    cut(box, *[lathe('hole', [(way * 7, 2), (way * 13, 2)], INSIDE, z=z, axis='Y', at=0.4, sides=16) for z in range(-186, 0, 24) for way in (-1, 1)])
    foot = slab('foot', [(-20, -205, 1), (21, -205, 1), (21.6, -211, 1.6), (-20.6, -211, 1.6)], -12.8, 12.8, TIN, 1.2, 3)
    return [box, *beads, foot, lathe('boss', [(-212.4, 4), (-211, 4.8), (-210, 4.8)], DARK, axis='Z', at=0.4, sides=22)]


made = {
    'body': [*upper(), *back(), *lower(), *grip(), *barrel(), *sling(), *sights(), *stock()],
    'action': handle(), 'bolt': bolt(), 'trigger': trigger(), 'mag': magazine(), 'rounds': [*pistol(1, -2, 30, BRASS, COPPER), *pistol(1, 2.4, 24, BRASS, COPPER)],
}
marks = {
    'finger': (54 * MM, 0, 16 * MM), 'rightGrip': (-4 * MM, 0, -12 * MM), 'magazine': (0, 0, -90 * MM), 'leftGrip': (121 * MM, 0, -24 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (62 * MM, -20 * MM, 64 * MM),
    'sights': (-104 * MM, 0, 93 * MM), 'pull': (72 * MM, 0, 112 * MM),
}
notes = {'style': 'gas', 'long': True, 'low': True, 'stroke': 56 * MM, 'pull': 'over'}
work('mac10', made, paints, marks, notes, {'trigger': (40 * MM, 0, 36 * MM)}, {'action': 0.9, 'rounds': 0.6, 'bolt': 0.8}, {'trigger': ('body',), 'bolt': ('body',), 'body': ('trigger',)}, {'upright': True})
