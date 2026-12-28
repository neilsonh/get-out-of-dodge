import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import etched, laminate, plain, steel
from rounds import rifle
from shapes import MM, block, cut, lathe, loft, rivet, run, slab, strap
from smithy import work

BORE = 58
GAS = 34
MUZZLE = 692

pack.clear()
left = etched('left', [('M1918 A2', 16, 64, 6.4), ('CAL. .30', 16, 55, 5.4), ('No. 548213', 16, 46.6, 5.4), ('F', -34, 17, 4.4), ('A', -14, 21, 4.4), ('S', 6, 17, 4.4)], (-50, 10), (70, 74), 1)
frame = steel('frame', (0.112, 0.118, 0.112), rough=0.5, wear=1.15, warm=(0.12, 0.108, 0.088), marks=(left,))
dark = steel('dark', (0.082, 0.085, 0.083), rough=0.46, wear=1.0)
tube = steel('tube', (0.102, 0.106, 0.102), rough=0.46, wear=0.8, warm=(0.12, 0.1, 0.08), soft=0.4)
leg = steel('leg', (0.12, 0.124, 0.116), rough=0.52, wear=1.4, warm=(0.13, 0.108, 0.082))
bright = steel('bright', (0.38, 0.375, 0.365), bare=(0.56, 0.55, 0.53), rough=0.27, wear=0.6, warm=(0.27, 0.25, 0.22))
wood = laminate('wood', (0.225, 0.09, 0.034), (0.1, 0.036, 0.0135), 13.0)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [frame, dark, tube, leg, bright, wood, brass, copper]
FRAME, DARK, TUBE, LEG, BRIGHT, WOOD, BRASS, COPPER = (paint.material for paint in paints)


def receiver():
    body = slab('receiver', [(-70, 70, 3), (-70, 12, 4), (-56, 2, 5), (76, 0, 2), (80, -14, 2), (148, -14, 2), (152, 10, 3), (196, 14, 3), (196, 74, 2), (-40, 74, 2)], -19, 19, FRAME, 1.8, 3)
    cut(body, block('hollow', (-50, 180), (-12.6, 12.6), (30, 68), DARK, 0), block('mouth', (88, 142), (-12.6, 12.6), (-20, 40), DARK, 0), block('slot', (22, 52), (-4, 4), (-10, 16), DARK, 0))
    cut(body, slab('port', [(84, 44, 3), (158, 44, 3), (158, 64, 3), (84, 64, 3)], -26, -10, DARK, 0), slab('track', [(72, 53, 2), (156, 53, 2), (156, 59.4, 2), (72, 59.4, 2)], 10, 26, DARK, 0))
    cut(body, *[slab('step', [(-80, 29, 1), (70, 29, 1), (70, 31, 1), (-80, 31, 1)], *sorted((way * 18.2, way * 24)), FRAME, 0) for way in (-1, 1)])
    cut(body, *[slab('relief', [(160, 24, 4), (188, 24, 4), (188, 64, 4), (160, 64, 4)], *sorted((way * 17.8, way * 24)), FRAME, 0) for way in (-1, 1)])
    cut(body, *[block('line', (x, x + 1.3), (-9, 9), (73.2, 80), DARK, 0) for x in range(20, 176, 6)])
    lips = [slab('lip', [(82, -15, 2), (148, -15, 2), (148, -9, 2), (82, -9, 2)], *sorted((way * 17.4, way * 20.6)), FRAME, 1.2, 2) for way in (-1, 1)]
    pins = [rivet('pin', x, z, way, 18.6, r, BRIGHT, 1.1) for way in (-1, 1) for x, z, r in ((-52, 62, 3.6), (-56, 14, 4), (66, 10, 3.6), (164, 18, 3.4), (182, 18, 3.4))]
    hub = lathe('hub', [(18, 7), (22, 7), (23, 6)], DARK, z=11, axis='Y', at=-14, sides=30)
    lever = slab('lever', [(-18, 7, 3), (6, 8, 2), (8, 14, 2), (-18, 15, 3)], 20.6, 24.4, DARK, 1.1, 2)
    catch = slab('catch', [(76, 6, 2), (82, 6, 2), (82, -22, 2), (76, -26, 3), (72, -22, 2), (76, -10, 3)], -7, 7, DARK, 1.2, 2)
    bow = strap('bow', [(10, 4), (10, -14, 8), (22, -26, 8), (56, -26, 8), (70, -18, 6), (74, 0)], 13, 3.2, FRAME, bevel=1, curve=7)
    guide = slab('guide', [(150, 8, 2), (196, 13, 2), (196, 24, 2), (150, 24, 2)], -16, 16, FRAME, 1.6, 2)
    return [body, *lips, *pins, hub, lever, catch, bow, guide]


def woods():
    rows = [(8, -10, 13, 21, 3.2), (0, -11, 14.8, 21, 3), (-14, -14.6, 16, 20, 2.7), (-36, -20.6, 16.8, 20.4, 2.6), (-60, -27.4, 17, 21, 2.6), (-82, -33, 17, 22, 2.8), (-93, -35.6, 16.4, 21.6, 3), (-97, -36.6, 14, 19.4, 3)]
    grip = loft('grip', rows, WOOD, 40, 4, across='Z')
    lines = []
    for way in (-1, 1):
        for i in range(9):
            for lean in (-1, 1):
                x, z = -12 - i * 1.4, -22 - i * 6.4
                lines.append(slab('check', [(x - 13, z - lean * 6), (x + 13, z + lean * 6), (x + 13, z + lean * 6 + 0.9), (x - 13, z - lean * 6 + 0.9)], *sorted((way * 16.2, way * 24)), WOOD, 0))
    cut(grip, *lines)
    rows = [(-68, 40, 14, 27, 3.8), (-72, 39.6, 16.6, 30, 3.4), (-94, 35, 17.4, 29, 3), (-130, 24, 18, 31, 2.7), (-190, 5, 19, 41, 2.6), (-250, -14, 20, 51, 2.7), (-322, -32, 20.8, 62, 2.9)]
    butt = loft('butt', rows, WOOD, 48, 5)
    plate = loft('plate', [(-321, -32, 21, 62.4, 2.9), (-325, -32.4, 21, 62.4, 2.9), (-328, -32.6, 19.4, 60.4, 2.9)], DARK, 48, 1)
    cut(plate, *[block('line', (-330, -327.4), (-24, 24), (z, z + 1.1), DARK, 0) for z in range(-88, 26, 5)])
    flap = slab('flap', [(-326, 27, 2), (-286, 35, 2), (-286, 38.4, 2), (-326, 31, 3)], -9, 9, DARK, 1.2, 2)
    screws = [lathe('screw', [(-329.6, 3), (-329, 4.4), (-325, 4.4)], BRIGHT, z=z, sides=20) for z in (10, -78)]
    rows = [(196, 34, 19, 22, 3.6), (200, 33.6, 22.4, 25, 3.4), (220, 33, 24, 26, 3.2), (300, 33, 24, 25.4, 3.2), (350, 34, 22, 24, 3), (386, 36, 19.6, 21.6, 2.8), (394, 36.6, 16, 18, 2.8)]
    fore = loft('fore', rows, WOOD, 48, 5)
    cut(fore, block('gap', (180, 420), (-10.6, 10.6), (50, 80), DARK, 0))
    grooves = [slab('groove', [(212, z, 1), (330, z, 1), (330, z + 2.2, 1), (212, z + 2.2, 1)], *sorted((way * 22.2, way * 30)), WOOD, 0) for way in (-1, 1) for z in (24, 30, 36, 42)]
    cut(fore, *grooves)
    loops = [strap('loop', [(-268, -72), (-278, -96, 7), (-246, -88, 7), (-254, -66)], 24, 3.6, DARK, bevel=1), strap('loop', [(384, 18), (378, 0, 7), (410, 0, 7), (404, 20)], 24, 3.6, DARK, bevel=1)]
    return [grip, butt, plate, flap, *screws, fore, *loops]


def barrel():
    pipe = lathe('barrel', [(190, 15), (206, 15), (214, 13.4), (400, 11.4), (634, 9.2), (635, 10.4), (638, 12), (688, 12), (MUZZLE, 10.6)], TUBE, z=BORE, sides=48)
    cut(pipe, lathe('bore', [(640, 8), (688, 8), (MUZZLE + 1, 9.6)], DARK, z=BORE, sides=32))
    slots = []
    for i in range(5):
        turn = math.tau * (i + 0.25) / 5
        slots.append(lathe('slot', [(646, 0.6), (649, 2.2), (678, 2.2), (681, 0.6)], DARK, y=math.cos(turn) * 11, z=BORE + math.sin(turn) * 11, sides=12))
    cut(pipe, *slots)
    gas = lathe('gas', [(384, 10.4), (385, 11.6), (534, 11.6), (535, 9), (548, 9), (549, 11), (562, 11), (563, 9.6)], TUBE, z=GAS, sides=40)
    bracket = slab('bracket', [(514, 26, 3), (548, 26, 3), (548, 56, 3), (544, 70, 4), (520, 70, 4), (514, 56, 3)], -9.4, 9.4, DARK, 2, 3)
    ramp = slab('ramp', [(596, 66), (626, 66), (622, 74, 2), (600, 74, 2)], -6, 6, DARK, 1, 2)
    ears = [slab('ear', [(602, 72), (620, 72), (618, 92, 4), (604, 92, 4)], *sorted((way * 7.6, way * 10)), DARK, 0.8, 2) for way in (-1, 1)]
    seat = slab('seat', [(600, 70), (622, 70), (621, 76, 1), (601, 76, 1)], -10, 10, DARK, 0.8, 2)
    post = slab('post', [(609, 74), (614, 74), (613, 89), (610, 89)], -1.2, 1.2, DARK, 0.2)
    return [pipe, gas, bracket, ramp, *ears, seat, post]


def bipod():
    collar = lathe('collar', [(626, 12), (627, 14.4), (640, 14.4), (641, 12)], DARK, z=BORE, sides=40)
    yoke = slab('yoke', [(624, 48, 2), (644, 48, 2), (642, 36, 3), (626, 36, 3)], -15, 15, DARK, 1.6, 2)
    made = [collar, yoke]
    for way in (-1, 1):
        y = way * 19
        hub = lathe('hub', [(y - 5.4, 6), (y - 4.4, 7.4), (y + 4.4, 7.4), (y + 5.4, 6)], DARK, z=41, axis='Y', at=634, sides=28)
        nut = slab('nut', [(630, 30, 3), (638, 30, 3), (640, 41, 3), (634, 49, 3), (628, 41, 3)], *sorted((way * 24, way * 27.4)), LEG, 1, 2)
        leg_ = slab('leg', [(634, 46, 3), (634, 36, 3), (500, 20, 1), (500, 29, 1)], y - 4, y + 4, LEG, 1.6, 3)
        inner = slab('inner', [(504, 28, 1), (504, 21.6, 1), (400, 12, 2), (400, 18, 2)], y - 2.6, y + 2.6, LEG, 1, 2)
        lock = lathe('lock', [(y - 6, 3.4), (y - 5, 4.6), (y + 5, 4.6), (y + 6, 3.4)], BRIGHT, z=24.6, axis='Y', at=508, sides=24)
        foot = slab('foot', [(402, 22, 2), (392, 22, 3), (386, 6, 3), (392, 4, 3), (404, 8, 2)], y - 9, y + 9, LEG, 1.6, 2)
        made += [hub, nut, leg_, inner, lock, foot]
    return made


def sights():
    base = slab('base', [(-62, 72), (-16, 72), (-18, 79, 2), (-60, 79, 2)], -11, 11, DARK, 1.2, 2)
    ears = [slab('ear', [(-58, 76), (-54, 90, 5), (-46, 97, 5), (-34, 97, 6), (-24, 88, 5), (-20, 76)], *sorted((way * 8.6, way * 11.2)), DARK, 0.8, 2) for way in (-1, 1)]
    leaf = run('leaf', [(-6.4, 77), (6.4, 77), (6.4, 91, 4), (3, 95, 3), (-3, 95, 3), (-6.4, 91, 4)], -44, -40, DARK, 0.6, 2)
    cut(leaf, lathe('hole', [(-50, 2.8), (-34, 2.8)], DARK, z=88, sides=26))
    knob = lathe('knob', [(11, 6), (12, 7.6), (18, 7.6), (19, 6)], DARK, z=82, axis='Y', at=-34, sides=18)
    return [base, *ears, leaf, knob]


def handle():
    stem = lathe('stem', [(14, 4.4), (30, 4.4)], BRIGHT, z=56, axis='Y', at=144, sides=20)
    knob = lathe('knob', [(28, 4.6), (29.4, 6.4), (42, 6.8), (44.4, 5.8), (45.4, 4)], BRIGHT, z=56, axis='Y', at=144, sides=30)
    slide = slab('slide', [(134, 52, 1), (154, 52, 1), (154, 60, 1), (134, 60, 1)], 13, 18, BRIGHT, 0.8, 2)
    return [stem, knob, slide]


def bolt():
    body = slab('bolt', [(80, 42, 2), (160, 42, 2), (160, 66, 4), (80, 66, 4)], -11.6, 9, BRIGHT, 2.4, 3)
    claw = slab('claw', [(132, 54, 1), (161, 54, 1), (161, 60, 1), (132, 60, 1)], -13, -9, DARK, 0.7, 2)
    return [body, claw]


def trigger():
    return [slab('blade', [(28, 11, 3), (40, 11, 3), (44, 0, 6), (41, -11, 8), (45, -21, 2), (42.4, -22, 1), (36, -11, 8), (37, 0, 6), (29, 6, 4)], -4, 4, DARK, 1.4, 2)]


def magazine():
    body = slab('magbody', [(89, 34), (89, -92), (141, -92), (141, 34)], -11.8, 11.8, DARK, 2.6, 4)
    cut(body, block('mouth', (92, 138), (-8, 8), (24, 44), DARK, 0))
    ribs = [slab('rib', [(x, -20, 1.8), (x + 4.4, -20, 1.8), (x + 4.4, -84, 1.8), (x, -84, 1.8)], *sorted((way * 11.2, way * 13)), DARK, 0.8, 2) for x in (97, 112.8, 128.6) for way in (-1, 1)]
    floor = slab('floor', [(86.4, -91, 1), (143.6, -91, 1), (143.6, -96, 1), (86.4, -96, 1)], -13.4, 13.4, DARK, 1, 2)
    return [body, *ribs, floor]


made = {'body': [*receiver(), *woods(), *barrel(), *bipod(), *sights()], 'action': handle(), 'bolt': bolt(), 'trigger': trigger(), 'mag': magazine(), 'rounds': [*rifle(118, 3.4, 33, BRASS, COPPER), *rifle(118, -3.4, 26, BRASS, COPPER)]}
marks = {
    'finger': (38 * MM, 0, -9 * MM), 'rightGrip': (-14 * MM, 0, -20 * MM), 'magazine': (115 * MM, 0, -10 * MM), 'leftGrip': (272 * MM, 0, 7 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (122 * MM, -21 * MM, 56 * MM), 'sights': (-42 * MM, 0, 88 * MM), 'pull': (144 * MM, 58 * MM, 56 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 66 * MM, 'pull': 'L'}
work('bar1918', made, paints, marks, notes, {'trigger': (34 * MM, 0, 16 * MM)}, {'rounds': 0.6, 'action': 0.8, 'bolt': 0.8}, {'trigger': ('body',), 'body': ('trigger',), 'action': (), 'bolt': (), 'mag': (), 'rounds': ('mag',)})
