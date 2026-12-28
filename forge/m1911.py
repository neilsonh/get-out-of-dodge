import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, plain, steel
from shapes import MM, block, cut, lathe, run, slab, strap
from sidearm import checkered, combed, dome, slotted, stack
from smithy import work

BORE = 44
MUZZLE = 139
LEAN = 0.27

pack.clear()
left = etched('left', [('MODEL OF 1911 U.S. ARMY', 84, 43.6, 4.4), ('CAL. .45', 84, 37.2, 3.6)], (50, 34), (120, 50), 1, 20)
right = etched('right', [('M1911A1  U.S. ARMY', 52, 24.4, 3.5), ('NO. 1274806', 52, 19, 3.5)], (24, 16), (84, 29), -1, 20)
shell = enamel('shell', (0.094, 0.094, 0.088), rough=0.46, wear=1.7, ridge=1.8, marks=(left,))
frame_ = enamel('frame', (0.084, 0.085, 0.08), rough=0.5, wear=1.6, ridge=1.8, marks=(right,))
dark = enamel('dark', (0.06, 0.06, 0.058), rough=0.42, wear=1.5, ridge=1.4)
bright = steel('bright', (0.36, 0.355, 0.34), bare=(0.55, 0.54, 0.52), rough=0.28, wear=0.8, warm=(0.25, 0.23, 0.2))
grip_ = checkered('grip', (0.082, 0.036, 0.018), rough=0.42)
plain_ = checkered('plain', (0.082, 0.036, 0.018), rough=0.4, deep=0.0)
inside = plain('inside', (0.016, 0.016, 0.016), 0.6, 0.6)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [shell, frame_, dark, bright, grip_, plain_, inside, brass, copper]
SHELL, FRAME, DARK, BRIGHT, GRIP, PLAIN, INSIDE, BRASS, COPPER = (paint.material for paint in paints)


def frame():
    body = slab('frame', [(-44, 31), (-47, 25), (-60, 21, 2), (-61, 17, 2), (-47, 12, 6), (-40, 0, 8), (-43, -24), (-55, -58, 10), (-65, -95, 3), (-22, -103, 3), (-3, -44), (13, 3, 6), (22, 8, 3), (66, 8, 2), (70, 13, 2), (94, 14, 1), (94, 31)], -10, 10, FRAME, 3, 3, 6)
    cut(body, slab('well', [(-28, 30), (-58, -110), (-28, -110), (-6, 0), (0, 30)], -7.4, 7.4, INSIDE, 0))
    cut(body, slab('window', [(27, 20), (27, 2), (43, 2), (43, 20)], -4.6, 4.6, INSIDE, 0), slab('cocked', [(-70, 23), (-38, 23), (-38, 40), (-70, 40)], -4.4, 4.4, INSIDE, 0))
    cut(body, lathe('channel', [(56, 8), (96, 8)], INSIDE, z=31, sides=32))
    cut(body, *[slab('line', [(-62, -32 - i * 3.4), (-50.8 - i * 1.05, -32 - i * 3.4), (-50.8 - i * 1.05, -33.4 - i * 3.4), (-62, -33.4 - i * 3.4)], -6.6, 6.6, INSIDE, 0) for i in range(14)])
    cut(body, slab('part', [(-70, -25), (-36, -25), (-36, -26), (-70, -26)], -12, 12, INSIDE, 0))
    spur = slab('spur', [(-40, 30), (-46, 26, 2), (-62, 23, 2), (-65, 20, 2), (-62, 17.4, 2), (-49, 13, 6), (-43.6, 2, 8), (-46, -22, 2), (-38, -23, 2), (-36, 2), (-36, 26)], -6.6, 6.6, FRAME, 2.6, 3, 6)
    cut(spur, slab('cocked', [(-70, 22.6), (-30, 22.6), (-30, 40), (-70, 40)], -4.4, 4.4, INSIDE, 0))
    bow = strap('bow', [(9, 6), (11, -5, 8), (24, -16.4, 10), (54, -16.4, 11), (66, -4, 8), (68, 11)], 10, 3, FRAME, bevel=1.1, curve=8)
    loop = strap('loop', [(-60, -96), (-69, -99, 5), (-68, -110, 5), (-56, -108, 5), (-54, -99)], 5, 2.6, DARK, bevel=0.9)
    return [body, spur, bow, loop]


def panels():
    made = []
    for way in (-1, 1):
        spread = lambda a, b: sorted((way * a, way * b))
        made.append(slab('panel', [(-36, 2, 3), (-39, -22, 6), (-58, -88, 3), (-27, -97, 3), (-9, -44, 6), (6, 1, 4)], *spread(9.6, 14.4), PLAIN, 2, 3, 6))
        face = slab('face', [(-32, -4, 2), (-35.6, -22, 6), (-53, -84, 2), (-29, -91, 2), (-13, -44, 6), (0, -4, 2)], *spread(12, 15.6), GRIP, 1.6, 3, 6)
        cut(face, *[lathe('bare', [(way * 10, 6.2), (way * 20, 6.2)], PLAIN, z=z, axis='Y', at=x, sides=4) for x, z in ((-16, -8), (-42, -83))])
        made.append(face)
        made += [lathe('boss', [(way * 10, 5.6), (way * 14.8, 5.6), (way * 15.4, 5)], PLAIN, z=z, axis='Y', at=x, sides=4) for x, z in ((-16, -8), (-42, -83))]
        made += [slotted(x, z, way, 14.6, 3.1, BRIGHT, INSIDE, 1.4, turn) for x, z, turn in ((-16, -8, 0.5), (-42, -83, -0.9))]
    return made


def controls():
    stop = slab('stop', [(4, 27, 1), (6, 20.6, 2), (30, 20.6, 2), (45, 24.6, 2), (45, 28.6, 1), (22, 29.4, 1), (10, 30.6, 1)], 9.6, 13.8, DARK, 1.1, 2)
    combs = [block('comb', (x, x + 1), (12.4, 16), (24, 32), INSIDE, 0) for x in (7, 9, 11, 13, 15)]
    cut(stop, *combs)
    pin = lathe('pin', [(-11.2, 2), (-10.4, 2.9), (10, 2.9)], BRIGHT, z=24, axis='Y', at=36, sides=20)
    safety = slab('safety', [(-35, 27, 2), (-35, 20, 3), (-26, 17, 2), (-20, 20, 2), (-9, 22.6, 2), (-8, 27, 2), (-20, 28.4, 2)], 9.6, 13.2, DARK, 1, 2)
    shelf = slab('shelf', [(-23, 21.4, 1), (-8.6, 23, 1), (-8.6, 26.6, 1), (-23, 26, 1)], 12, 16.6, DARK, 0.9, 2)
    cut(shelf, *[block('comb', (x, x + 0.8), (10, 20), (25.4, 30), INSIDE, 0) for x in (-21, -19, -17, -15, -13, -11)])
    button = lathe('button', [(9, 4), (12, 4), (12.6, 3.2)], DARK, z=12, axis='Y', at=14, sides=24)
    far = lathe('button', [(-11.4, 2.4), (-11, 3.6), (-9, 3.6)], DARK, z=12, axis='Y', at=14, sides=24)
    pins = [lathe('pin', [(-10.6, 1.2), (-10.2, 1.9), (10.2, 1.9), (10.6, 1.2)], BRIGHT, z=z, axis='Y', at=x, sides=14) for x, z in ((-24, 18), (-34, 4), (-52, -88))]
    return [stop, pin, safety, shelf, button, far, *pins]


def barrel():
    pipe = lathe('barrel', [(24, 8.6), (62, 8.6), (63, 7.3), (118, 7.3), (122, 7.7), (MUZZLE - 1, 7.7), (MUZZLE, 6.6)], BRIGHT, z=BORE, sides=40)
    hood = slab('hood', [(23, 40), (60, 40), (60, 55.4, 1), (23, 55.4, 1)], -8.4, 8.4, BRIGHT, 2.6, 3)
    cut(pipe, lathe('bore', [(60, 5.3), (MUZZLE - 2, 5.3), (MUZZLE + 1, 6.4)], INSIDE, z=BORE, sides=32))
    for k in range(6):
        turn = math.tau * k / 6
        cut(pipe, lathe('groove', [(70, 1), (MUZZLE + 2, 1)], INSIDE, y=math.cos(turn) * 5.4, z=BORE + math.sin(turn) * 5.4, sides=8))
    rod = lathe('rod', [(30, 3), (126, 3)], BRIGHT, z=30.6, sides=16)
    return [pipe, hood, rod]


def slide():
    body = run('slide', dome(11.6, 46, 58, 30.4, 2.5, 18), -50, 136, SHELL, 0.8, 2)
    cut(body, lathe('tunnel', [(20, 8.9), (128, 8.9)], INSIDE, z=BORE, sides=40), lathe('mouth', [(126, 10), (140, 10)], INSIDE, z=BORE, sides=40))
    cut(body, lathe('spring', [(46, 6.4), (140, 6.4)], INSIDE, z=30.6, sides=36), block('under', (-60, 48), (-7.4, 7.4), (24, 38), INSIDE, 0))
    cut(body, slab('port', [(24, 41, 1.6), (60, 41, 1.6), (60, 70), (24, 70)], -20, 3.6, INSIDE, 0, 1, 5))
    cut(body, slab('cocked', [(-60, 24), (-44, 24), (-44, 50), (-60, 50)], -4.4, 4.4, INSIDE, 0))
    combed(body, [-46.4 + i * 2.7 for i in range(11)], 1.35, 33, 53, 11.6, 0.9, SHELL)
    for way in (-1, 1):
        cut(body, slab('relief', [(96, 26), (140, 26), (140, 35.4, 3), (96, 35.4, 5)], *sorted((way * 10.9, way * 20)), SHELL, 0))
    bush = lathe('bush', [(128, 9.9), (136.4, 9.9), (138.4, 10.6), (139, 9.8)], SHELL, z=BORE, sides=44)
    cut(bush, lathe('hole', [(120, 7.9), (137, 7.9), (141, 8.8)], INSIDE, z=BORE, sides=40))
    skirt = slab('skirt', [(136, 26), (138.6, 26), (138.6, 36), (136, 36)], -6.6, 6.6, SHELL, 0.8, 2)
    plug = lathe('plug', [(100, 6), (138, 6), (139, 5), (138.4, 3.4), (136, 2.6)], DARK, z=30.6, sides=32)
    claw = slab('claw', [(-48, 49.6, 1), (24, 49.6, 1), (24, 53, 1), (-48, 53, 1)], -11.9, -8, DARK, 0.6)
    stop = slab('stop', [(-50.6, 40, 1), (-49, 40, 1), (-49, 56, 1), (-50.6, 56, 1)], -5, 5, DARK, 0.4)
    pin = lathe('pin', [(-51.4, 1.4), (-49, 1.6)], BRIGHT, z=48, sides=14)
    front = slab('sight', [(118.6, 56.6), (130, 56.6), (127.4, 62.4, 1), (121, 62.4, 1.6)], -1.6, 1.6, DARK, 0.4, 2)
    rear = slab('sight', [(-44, 56, 1), (-32, 56, 1), (-33, 61, 1.6), (-41, 63.4, 1), (-44, 63.4, 1)], -9, 9, DARK, 0.8, 2)
    cut(rear, block('notch', (-50, -30), (-2.2, 2.2), (60, 70), INSIDE, 0))
    return [body, bush, skirt, plug, claw, stop, pin, front, rear]


def magazine():
    box = slab('box', [(-24.6, 23), (-30, 0), (-57, -98), (-27, -104), (-6, -2), (-0.4, 21), (-8, 23.6)], -6.7, 6.7, BRIGHT, 1.8, 3)
    cut(box, slab('mouth', [(-23, 12), (-3, 8), (0, 30), (-24, 30)], -5.4, 5.4, INSIDE, 0))
    for i in range(6):
        for way in (-1, 1):
            cut(box, lathe('hole', [(way * 5.8, 1.7), (way * 9, 1.7)], INSIDE, z=-14 - i * 14, axis='Y', at=-20.6 - i * 3.9, sides=18))
    foot = slab('foot', [(-66, -97, 1), (-66, -100, 1), (-23, -107.8, 1), (-21, -103, 1)], -9, 9, DARK, 1, 2)
    return [box, foot]


def trigger():
    blade = slab('trigger', [(32.4, 14.3, 1), (39, 14.3, 1), (38.4, 5, 5), (36.4, -1, 5), (39.1, -9, 1.4), (36.8, -9.8, 1), (32.2, -1, 7), (31.8, 6, 4)], -4, 4, BRIGHT, 1.1, 2)
    return [cut(blade, *[slab('line', [(35, 8 - i * 2.4), (44, 8 - i * 2.4), (44, 7.2 - i * 2.4), (35, 7.2 - i * 2.4)], -2.8, 2.8, INSIDE, 0) for i in range(5)])]


def hammer():
    body = slab('hammer', [(-44, 22.4, 2), (-36.4, 24, 2), (-39, 40, 3), (-46, 46.6, 1.6), (-59.4, 52.7, 1), (-60, 48.4, 1.4), (-49, 38.6, 4)], -3.7, 3.7, DARK, 0.9, 2)
    return [cut(body, *[slab('line', [(-58.4 + i * 2, 56), (-57.6 + i * 2, 56), (-57.6 + i * 2, 51.4 - i * 0.9), (-58.4 + i * 2, 51.4 - i * 0.9)], -5, 5, INSIDE, 0) for i in range(5)])]


made = {
    'body': [*frame(), *panels(), *controls(), *barrel()], 'action': slide(), 'trigger': trigger(), 'hammer': hammer(), 'mag': magazine(),
    'rounds': stack((-19.6, 0), (-12.6, 21.4), LEAN, 3, 5, BRASS, COPPER, scale=1.08, long=0.92),
}
marks = {'leftGrip': (12 * MM, 12 * MM, -40 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (42 * MM, -13 * MM, 50 * MM), 'sights': (-38 * MM, 0, 65 * MM), 'pull': (-22 * MM, 0, 80 * MM), 'rightGrip': (-40.9 * MM, -29.6 * MM, -28 * MM), 'finger': (44.9 * MM, -1 * MM, 3.5 * MM), 'magazine': (-18 * MM, 0 * MM, 0 * MM)}
notes = {'style': 'slide', 'long': False, 'low': True, 'stroke': 40 * MM, 'pull': 'over'}
facts = {'butt': 66}
work('m1911', made, paints, marks, notes, {'trigger': (36 * MM, 0, 16 * MM), 'hammer': (-40 * MM, 0, 26 * MM)}, {'mag': 0.7, 'rounds': 0.6, 'body': 1, 'action': 1.15}, {'trigger': ('body',), 'hammer': ('body',), 'body': ('trigger', 'action'), 'action': (), 'mag': ('rounds',), 'rounds': ('mag',)}, facts)
