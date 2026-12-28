import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, plain, polymer, steel
from shapes import MM, block, cut, lathe, rivet, slab, strap
from smithy import work

BORE = 46
MUZZLE = 212
SIGHT = 122
TOP = 91
BACK, FRONT = -262, 86

pack.clear()
left = etched('left', [('P90', 44, 40, 7), ('CAL. 5.7 x 28', 44, 31, 4), ('FN 014826', 44, 24, 4)], (0, 20), (90, 50), 1)
hull_ = polymer('hull', (0.05, 0.054, 0.05), rough=0.5, grain=1.0, wear=1.1, dust=0.4, marks=(left,))
grey = enamel('grey', (0.1, 0.104, 0.104), rough=0.42, wear=1.5, dust=0.3)
dark = steel('dark', (0.07, 0.07, 0.072), rough=0.36, wear=1.2)
tube = steel('tube', (0.09, 0.091, 0.094), rough=0.36, wear=0.9, soft=0.4)
rubber = polymer('rubber', (0.022, 0.022, 0.022), rough=0.72, grain=0.7, wear=0.5)
smoke = polymer('smoke', (0.105, 0.068, 0.034), rough=0.16, grain=0.1, wear=0.5)
amber = plain('amber', (0.36, 0.2, 0.06), 0.2, 0.55)
tips = plain('tips', (0.24, 0.1, 0.045), 0.22, 0.5)
inside = plain('inside', (0.014, 0.014, 0.014), 0.7, 0.4)
paints = [hull_, grey, dark, tube, rubber, smoke, amber, tips, inside]
HULL, GREY, DARK, TUBE, RUBBER, SMOKE, AMBER, TIPS, INSIDE = (paint.material for paint in paints)


def hull():
    side = [(-292, 60, 10), (-292, 2, 10), (-120, 2, 8), (-60, 8, 8), (100, 8, 8), (120, 14, 10), (133, 32, 10), (128, 56, 10), (110, 62, 6), (-280, 64, 6)]
    body = slab('hull', side, -26, 26, HULL, 6, 5, 7)
    cut(body, slab('bed', [(BACK - 3, 63), (FRONT + 4, 63), (FRONT + 4, 80), (BACK - 3, 80)], -23.4, 23.4, INSIDE, 0))
    cut(body, lathe('muzzleway', [(118, 15), (140, 17)], INSIDE, z=BORE, sides=44))
    for way in (-1, 1):
        low, high = sorted((way * 24.6, way * 34))
        cut(body, slab('panel', [(-276, 52, 8), (-276, 14, 8), (-128, 14, 8), (-112, 52, 8)], low, high, HULL, 0, 1, 7))
        cut(body, slab('track', [(48, 50, 2), (108, 50, 2), (108, 56.6, 2), (48, 56.6, 2)], *sorted((way * 22, way * 34)), INSIDE, 0))
        cut(body, block('seam', (-300, 140), sorted((way * 25.3, way * 34)), (18.6, 19.5), INSIDE, 0))
    ribs = [slab('rib', [(x, 17, 2), (x + 6, 17, 2), (x + 10, 49, 2), (x + 4, 49, 2)], *sorted((way * 23.6, way * 26)), HULL, 1, 2) for x in range(-264, -140, 15) for way in (-1, 1)]
    pins = [rivet('pin', x, z, way, 25.4, 4, DARK, 1.2) for way in (-1, 1) for x, z in ((-96, 34), (18, 13))]
    return [body, *ribs, *pins]


def frame():
    line = [(-290, 14), (-291, -70, 14), (-276, -84, 12), (-214, -80, 20), (-150, -90, 26), (-90, -100, 18), (-14, -102, 16), (40, -98, 16), (92, -100, 14), (112, -88, 12), (112, -62, 16), (102, -34, 18), (102, -6, 10), (120, 8, 8), (116, 22), (-280, 22)]
    body = slab('frame', line, -17, 17, HULL, 6.4, 5, 9)
    cut(body, slab('hollow', [(6, 16, 5), (58, 16, 8), (68, 2, 12), (71, -40, 16), (68, -72, 14), (46, -84, 14), (4, -86, 12), (-13, -76, 8), (-7, -42, 16), (1, -12, 10)], -40, 40, HULL, 0, 1, 9))
    cut(body, slab('thumbhole', [(-48, 6, 10), (-92, 4, 16), (-118, -14, 16), (-118, -50, 18), (-98, -80, 16), (-68, -84, 9), (-58, -64, 14), (-48, -24, 16)], -40, 40, HULL, 0, 1, 9))
    butt = slab('butt', [(-292, 30), (-292, -72, 14), (-276, -84, 12), (-214, -80, 20), (-168, -84, 22), (-140, -40, 30), (-132, 10)], -23, 23, HULL, 7, 5, 9)
    for way in (-1, 1):
        cut(butt, slab('dish', [(-272, 2, 12), (-272, -58, 12), (-216, -58, 14), (-172, -50, 18), (-166, 2, 12)], *sorted((way * 21, way * 30)), HULL, 0, 1, 8))
    cut(butt, slab('chute', [(-176, -110), (-176, -40, 5), (-140, -40, 5), (-140, -110)], -11, 11, INSIDE, 0))
    pad = slab('pad', [(-288, 58, 8), (-288, -72, 10), (-300, -68, 9), (-300, 54, 9)], -22, 22, RUBBER, 4.4, 4, 7)
    cut(pad, *[block('line', (-303, -298.4), (-30, 30), (z, z + 1.8), INSIDE, 0) for z in range(-60, 50, 8)])
    flutes = []
    for way in (-1, 1):
        flutes += [slab('ridge', [(-40 - i * 1.3, -20 - i * 7), (-8 - i * 1.3, -20 - i * 7), (-8 - i * 1.3, -17.4 - i * 7), (-40 - i * 1.3, -17.4 - i * 7)], *sorted((way * 15.8, way * 17.8)), HULL, 0.7) for i in range(8)]
        flutes += [slab('ridge', [(78, -20 - i * 7), (99, -20 - i * 7), (99, -17.4 - i * 7), (78, -17.4 - i * 7)], *sorted((way * 15.8, way * 17.8)), HULL, 0.7) for i in range(8)]
    dial = lathe('dial', [(-8, 13), (-7, 15), (7, 15), (8, 13)], DARK, axis='Z', at=36, sides=30)
    dial.location.z = 13 * MM
    sling = strap('sling', [(-236, -78), (-242, -96, 7), (-216, -96, 7), (-222, -78)], 18, 3.4, DARK, bevel=1)
    return [body, butt, pad, *flutes, dial, sling]


def front():
    collar = lathe('collar', [(126, 14.6), (128, 16), (138, 16), (139, 13)], DARK, z=BORE, sides=48)
    pipe = lathe('barrel', [(130, 9), (166, 8.6), (167, 10.6), (170, 11.4), (MUZZLE - 3, 11.4), (MUZZLE, 9.6)], TUBE, z=BORE, sides=44)
    cut(pipe, lathe('bore', [(172, 5), (MUZZLE - 3, 6.4), (MUZZLE + 1, 7.8)], INSIDE, z=BORE, sides=30))
    slots = []
    for i in range(6):
        turn = math.tau * (i + 0.5) / 6
        slots.append(lathe('slot', [(178, 0.8), (181, 2.1), (200, 2.1), (203, 0.8)], INSIDE, y=math.cos(turn) * 10.4, z=BORE + math.sin(turn) * 10.4, sides=12))
    cut(pipe, *slots)
    return [collar, pipe]


def tower():
    rails = [slab('rail', [(-66, 60, 3), (100, 60, 3), (96, 78, 5), (70, 97, 8), (-40, 97, 8), (-62, 78, 5)], *sorted((way * 23.6, way * 28.4)), GREY, 1.6, 3, 6) for way in (-1, 1)]
    for rail in rails:
        cut(rail, slab('window', [(-36, 70, 5), (74, 70, 5), (60, 88, 5), (-26, 88, 5)], -40, 40, GREY, 0, 1, 6))
    deck = slab('deck', [(-42, 93.6, 2), (72, 93.6, 2), (70, 101, 3), (-40, 101, 3)], -28, 28, GREY, 2.4, 3)
    cut(deck, *[block('line', (x, x + 3), sorted((way * 19, way * 40)), (99, 110), INSIDE, 0) for x in range(-32, 66, 9) for way in (-1, 1)])
    housing = slab('housing', [(-34, 99, 2), (64, 99, 2), (64, 134, 5), (52, 142, 7), (-20, 142, 7), (-34, 134, 5)], -17.6, 17.6, GREY, 4, 4, 7)
    cut(housing, lathe('through', [(-60, 14.4), (-32, 14), (-24, 12.4), (56, 12.4), (62, 14), (90, 14.4)], INSIDE, z=SIGHT, sides=56))
    rims = [lathe('rim', [(a, 13), (a, 15.8), (b, 15.8), (b, 13)], RUBBER, z=SIGHT, sides=52) for a, b in ((-37, -33), (63, 67))]
    for rim in rims:
        cut(rim, lathe('hole', [(-60, 13), (90, 13)], RUBBER, z=SIGHT, sides=52))
    spine = slab('spine', [(-20, 140, 1), (52, 140, 1), (50, 145.6, 2), (-18, 145.6, 2)], -5, 5, GREY, 1, 2)
    cut(spine, block('groove', (-30, 70), (-1.4, 1.4), (143.4, 150), INSIDE, 0))
    knobs = [lathe('knob', [(way * 16, 6), (way * 20, 6), (way * 21, 5)], DARK, z=126, axis='Y', at=28, sides=20) for way in (-1, 1)]
    screws = [rivet('screw', x, 65, way, 27.6, 3, DARK, 1.4) for way in (-1, 1) for x in (-52, 88)]
    return [*rails, deck, housing, *rims, spine, *knobs, *screws]


def catch():
    body = slab('catch', [(-286, 62, 3), (-268, 62, 3), (-268, 82, 4), (-278, 86, 4), (-286, 78, 4)], -13, 13, DARK, 2, 3)
    cut(body, *[block('line', (-290, -284.8), (-20, 20), (z, z + 1.3), INSIDE, 0) for z in (66, 69.4, 72.8)])
    return [body]


def handle():
    made = []
    for way in (-1, 1):
        made.append(slab('slide', [(82, 50.6, 1), (106, 50.6, 1), (106, 56, 1), (82, 56, 1)], *sorted((way * 22, way * 28)), DARK, 0.8, 2))
        knob = slab('knob', [(84, 47, 3), (104, 47, 3), (102, 59.6, 3), (88, 59.6, 3)], *sorted((way * 27.6, way * 39)), DARK, 2, 3)
        cut(knob, *[block('line', (x, x + 1.4), sorted((way * 37.6, way * 44)), (40, 66), INSIDE, 0) for x in (88, 92, 96, 100)])
        made.append(knob)
    return made


def trigger():
    return [slab('blade', [(24, 16, 3), (42, 16, 3), (45, 2, 7), (40, -10, 10), (44, -22, 3), (39, -24, 2), (32, -10, 8), (33, 2, 6), (25, 9, 4)], -5, 5, DARK, 1.8, 3)]


def magazine():
    tray = slab('tray', [(BACK, 65, 5), (FRONT, 65, 5), (FRONT, 83, 6), (BACK + 40, 83, 3), (BACK, 83, 6)], -21.4, 21.4, SMOKE, 2.4, 3)
    cut(tray, slab('hollow', [(BACK + 46, 72), (FRONT - 9, 72), (FRONT - 9, 100), (BACK + 46, 100)], -18.6, 18.6, SMOKE, 0))
    drum = lathe('drum', [(66, 19.6), (67, 21), (TOP - 1.6, 21), (TOP, 19), (TOP, 6), (TOP - 1.4, 5)], SMOKE, axis='Z', at=BACK + 23, sides=52)
    sides = [slab('side', [(BACK + 28, 80), (FRONT - 2, 80), (FRONT - 2, TOP - 0.6, 3), (BACK + 28, TOP - 0.6, 3)], *sorted((way * 18.4, way * 21.4)), SMOKE, 1, 2) for way in (-1, 1)]
    ends = [slab('end', [(FRONT - 10, 80), (FRONT, 80), (FRONT, TOP - 3, 4), (FRONT - 10, TOP, 2)], -21, 21, SMOKE, 1.4, 2)]
    spans = [slab('span', [(x, TOP - 3), (x + 4, TOP - 3), (x + 4, TOP, 1), (x, TOP, 1)], -20, 20, SMOKE, 0.7, 2) for x in (-170, -108, -46, 16)]
    return [tray, drum, *sides, *ends, *spans]


def rounds():
    made = []
    x = BACK + 52
    while x < FRONT - 13:
        made.append(lathe('case', [(-17.6, 3.6), (-17, 3.9), (6, 3.8), (8.6, 2.9), (10.6, 2.8)], AMBER, axis='Y', at=x, z=TOP - 5, sides=10))
        made.append(lathe('tip', [(10.4, 2.7), (14, 2.2), (17.8, 0.5)], TIPS, axis='Y', at=x, z=TOP - 5, sides=8))
        x += 8
    return made


made = {'body': [*hull(), *frame(), *front(), *tower(), *catch()], 'action': handle(), 'trigger': trigger(), 'mag': magazine(), 'rounds': rounds()}
marks = {
    'finger': (36 * MM, 0, -7 * MM), 'rightGrip': (-22 * MM, 0, -24 * MM), 'magazine': (BACK * MM, 0, 78 * MM), 'leftGrip': (88 * MM, 0, -34 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (-158 * MM, 0, -74 * MM), 'sights': (0, 0, SIGHT * MM), 'pull': (94 * MM, 46 * MM, 54 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 36 * MM, 'pull': 'L'}
facts = {'upright': True, 'dot': [SIGHT, -26, 58, 12.3], 'held': [-21.4, 64, 21.4, TOP, -150], 'drawn': [30, 58, -50], 'tips': 0.28}
work('p90', made, paints, marks, notes, {'trigger': (33 * MM, 0, 16 * MM)}, {'rounds': 0.7, 'action': 0.8}, {'trigger': ('body',), 'body': ('trigger',), 'action': (), 'mag': (), 'rounds': ('mag',)}, facts)
