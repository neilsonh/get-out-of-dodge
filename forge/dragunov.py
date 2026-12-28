import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, laminate, plain, polymer, steel
from rounds import rifle
from shapes import MM, apply, block, cut, lathe, loft, rivet, run, slab, strap
from smithy import work

BORE = 44
GLASS = 112
MUZZLE = 772

pack.clear()
left = etched('left', [('1971 г.', 176, 27, 5), ('Г 2084', 176, 19.5, 5)], (150, 14), (204, 40), 1)
frame = steel('frame', (0.098, 0.096, 0.094), rough=0.34, wear=1.0, marks=(left,))
dark = steel('dark', (0.078, 0.076, 0.075), rough=0.34, wear=1.0)
tube = steel('tube', (0.1, 0.099, 0.097), rough=0.29, wear=0.8, soft=0.4)
bright = steel('bright', (0.33, 0.325, 0.315), bare=(0.52, 0.51, 0.49), rough=0.26, wear=0.7, warm=(0.2, 0.18, 0.16))
tin = steel('tin', (0.118, 0.115, 0.11), rough=0.38, wear=1.2, warm=(0.16, 0.145, 0.13), grime=0.8)
optic = enamel('optic', (0.088, 0.096, 0.086), rough=0.42, wear=1.4, dust=0.3)
wood = laminate('wood', (0.36, 0.155, 0.05), (0.17, 0.056, 0.018), 1.7)
rubber = polymer('rubber', (0.022, 0.022, 0.022), rough=0.74, grain=0.7, wear=0.4)
lens = plain('lens', (0.03, 0.016, 0.045), 0.05, 0.0)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [frame, dark, tube, bright, tin, optic, wood, rubber, lens, brass, copper]
FRAME, DARK, TUBE, BRIGHT, TIN, OPTIC, WOOD, RUBBER, LENS, BRASS, COPPER = (paint.material for paint in paints)


def receiver():
    shell = slab('shell', [(-62, 52), (-62, 20, 5), (-54, 12, 5), (200, 12, 2), (200, 52)], -16, 16, FRAME, 1.6, 3)
    cut(shell, block('well', (88, 166), (-13.4, 13.4), (0, 60), DARK, 0), block('trough', (-46, 170), (-13.4, 13.4), (18, 60), DARK, 0))
    for way in (-1, 1):
        cut(shell, slab('dimple', [(98, 17, 4), (154, 17, 4), (154, 30, 4), (98, 30, 4)], *sorted((way * 15, way * 20)), FRAME, 0, 1, 5))
    profile = [(15.4, 50), (15.4, 59), *[(math.cos(math.radians(a)) * 15.4, 60 + math.sin(math.radians(a)) * 13.6) for a in range(12, 90, 13)]]
    lid = run('cover', [*profile, (0, 73.6), *[(-y, z) for y, z in profile[::-1]]], -63, 152, FRAME, 1)
    hollow = [(13.6, 40), (13.6, 60), (9, 69), (-9, 69), (-13.6, 60), (-13.6, 40)]
    cut(lid, run('hollow', hollow, -56, 170, DARK, 0), slab('port', [(46, 40), (46, 58, 3), (78, 58, 3), (86, 66, 4), (166, 66), (166, 40)], -24, -6, DARK, 0))
    ribs = [slab('rib', [(x, 71.6), (x + 9, 71.6), (x + 7.6, 74.6, 1), (x + 1.4, 74.6, 1)], -7, 7, FRAME, 0.6) for x in (-40, -14, 12, 38)]
    trunnion = run('trunnion', [(-15.4, 34), (-15.4, 54), (-12, 63, 3), (12, 63, 3), (15.4, 54), (15.4, 34)], 152, 204, FRAME, 1, 2)
    cut(trunnion, lathe('breech', [(140, 11), (176, 11)], DARK, z=BORE + 2, sides=24))
    button = run('button', [(-5, 54, 1), (5, 54, 1), (5, 63, 2), (-5, 63, 2)], -67, -60, DARK, 0.6)
    pins = [rivet('pin', x, z, way, 15.8, r, DARK, 1.2) for way in (-1, 1) for x, z, r in ((-48, 26, 3), (14, 22, 3), (46, 26, 3), (176, 44, 3.4), (190, 22, 3))]
    rail = slab('rail', [(-24, 22, 2), (84, 22, 2), (84, 40, 2), (-24, 40, 2)], 15.6, 19.4, DARK, 1, 2)
    return [shell, lid, *ribs, trunnion, button, *pins, rail]


def guard():
    bow = strap('bow', [(0, 13), (13, 11, 3), (16, -14, 9), (30, -22, 9), (64, -22, 9), (74, -10, 6), (76, 13)], 15, 2, FRAME, bevel=0.6, curve=8)
    catch = slab('catch', [(78, 14), (87, 14), (87, 2, 2), (84, -14, 2), (80, -18, 2), (77, -16, 1)], -6, 6, DARK, 1, 2)
    arm = slab('arm', [(-12, 34, 6), (-10, 24, 5), (4, 22, 6), (16, 28, 6), (74, 38, 3), (106, 41, 1), (106, 48, 1), (44, 48, 3), (0, 43, 8)], -18.4, -16.8, FRAME, 0.5, 1)
    hub = lathe('hub', [(-20, 4), (-19.4, 5.6), (-15, 5.6)], FRAME, z=32, axis='Y', at=-2, sides=24)
    tab = slab('tab', [(97, 38, 1), (106, 39, 1), (106, 45, 1), (97, 45, 1)], -23.4, -17.4, FRAME, 0.8, 2)
    return [bow, catch, arm, hub, tab]


def stock():
    side = [(6, 14), (-58, 50), (-312, 40), (-312, -88), (-292, -92, 16), (-116, -78, 40), (-82, -100, 18), (-40, -98, 18), (-22, -44, 40)]
    body = slab('stock', side, -17.4, 17.4, WOOD, 0, 1, 5)
    cut(body, slab('hollow', [(-54, 4, 14), (-66, -42, 26), (-84, -58, 18), (-140, -54, 20), (-282, -68, 16), (-284, -2, 16), (-180, 8, 20)], -40, 40, WOOD, 0, 1, 5))
    apply(body, 'BEVEL', width=6.4 * MM, segments=4, limit_method='ANGLE', angle_limit=math.radians(50), use_clamp_overlap=False)
    cut(body, block('bed', (-59, 20), (-15.6, 15.6), (13, 70), DARK, 0))
    cheek = slab('cheek', [(-272, 38, 4), (-150, 42, 4), (-160, 60, 9), (-262, 58, 9)], -15.6, 15.6, WOOD, 6, 5, 8)
    band = slab('band', [(-222, 24, 2), (-211, 24, 2), (-211, 47, 2), (-222, 47, 2)], -19, 19, DARK, 2, 2)
    plate = slab('plate', [(-310, 40, 9), (-310, -86, 9), (-319, -84, 8), (-319, 37, 8)], -17.6, 17.6, RUBBER, 3.6, 4, 8)
    cut(plate, *[block('line', (-324, -317), (-30, 30), (z, z + 1.8), RUBBER, 0) for z in range(-74, 30, 9)])
    loop = strap('loop', [(-268, -88), (-268, -104, 7), (-240, -102, 7), (-240, -85)], 4, 3.4, DARK, bevel=0.9)
    return [body, cheek, band, plate, loop]


def handguard():
    made = []
    rows = [(206, 50, 21, 25, 3.4), (216, 50, 23.4, 27, 3.2), (300, 51, 23, 26.6, 3.1), (400, 53, 20.4, 24, 3), (440, 54, 18.4, 22, 3)]
    body = loft('guard', rows, WOOD, 48, 5, bevel=0.6)
    slots = []
    for way in (-1, 1):
        for x in (244, 286, 328, 370):
            slots.append(slab('slot', [(x, 57, 4), (x + 28, 57, 4), (x + 28, 65, 4), (x, 65, 4)], *sorted((way * 12, way * 40)), DARK, 0, 1, 5))
        slots.append(block('seam', (200, 450), sorted((way * 17, way * 40)), (46, 47), DARK, 0))
    cut(body, *slots)
    made.append(body)
    made.append(loft('ferrule', [(200, 50, 21, 24, 3.4), (207, 50, 22, 25.6, 3.4), (209, 50, 21, 25, 3.4)], DARK, 40, 1))
    made.append(loft('cap', [(438, 54, 19.4, 23, 3), (450, 54, 19.4, 23, 3), (452, 54, 17, 20, 3)], DARK, 40, 1))
    return made


def barrel():
    pipe = lathe('barrel', [(200, 12), (450, 9.6), (560, 9), (686, 8.4), (690, 8.4)], TUBE, z=BORE, sides=40)
    gas = lathe('gas', [(446, 7), (464, 7)], TUBE, z=68, sides=28)
    chest = slab('gasblock', [(456, 34, 3), (492, 34, 3), (492, 54, 3), (484, 78, 5), (462, 78, 5), (456, 60, 3)], -10.4, 10.4, DARK, 2.4, 3)
    plug = lathe('plug', [(452, 8), (454, 9.8), (492, 9.8), (500, 8), (501, 5)], DARK, z=68, sides=30)
    hoop = strap('hoop', [(470, 36), (470, 22, 6), (488, 22, 6), (488, 36)], 4, 3.4, DARK, y=0, bevel=0.9)
    sleeve = lathe('sleeve', [(664, 10), (665, 11.4), (700, 11.4), (701, 10)], DARK, z=BORE, sides=36)
    tower = slab('tower', [(666, 50), (698, 50), (694, 66, 4), (690, 82), (674, 82), (670, 66, 4)], -5.6, 5.6, DARK, 1.4, 2)
    ears = lathe('ears', [(674, 9), (674.6, 10), (689.4, 10), (690, 9)], DARK, z=90, sides=34)
    cut(ears, lathe('hole', [(660, 7.8), (700, 7.8)], DARK, z=90, sides=30), block('open', (660, 700), (-3, 3), (92, 110), DARK, 0))
    post = lathe('post', [(80, 2.4), (84, 2.2), (84.4, 1.1), (92, 1.1)], DARK, axis='Z', at=682, sides=14)
    hider = lathe('hider', [(700, 9.6), (701, 11), (706, 11), (708, 10), (712, 10), (714, 11.6), (MUZZLE - 2, 11.6), (MUZZLE, 10)], DARK, z=BORE, sides=40)
    cut(hider, lathe('bore', [(716, 4.4), (724, 8), (MUZZLE - 2, 8.6), (MUZZLE + 1, 9.6)], DARK, z=BORE, sides=32))
    slots = []
    for i in range(5):
        turn = math.tau * (i + 0.25) / 5
        slots.append(lathe('slot', [(720, 0.8), (724, 2.7), (757, 2.7), (761, 0.8)], DARK, y=math.cos(turn) * 10.4, z=BORE + math.sin(turn) * 10.4, sides=14))
    cut(hider, *slots)
    base = slab('base', [(196, 62), (236, 62), (232, 80, 3), (222, 84, 3), (200, 82, 3)], -11, 11, DARK, 1.8, 2)
    leaf = slab('leaf', [(166, 82), (228, 81), (228, 84.6), (166, 86)], -6, 6, TUBE, 0.6)
    notch = run('notch', [(-6.4, 83), (6.4, 83), (6.4, 91, 1), (1.4, 91), (1.4, 88), (-1.4, 88), (-1.4, 91), (-6.4, 91, 1)], 164, 168, DARK, 0.3)
    return [pipe, gas, chest, plug, hoop, sleeve, tower, ears, post, hider, base, leaf, notch]


def scope():
    pipe = lathe('scope', [(-82, 17), (-80, 19.4), (-54, 19.4), (-48, 15.4), (-36, 14.6), (72, 14.6), (86, 16), (108, 20.4), (112, 22), (180, 22), (182, 20.6)], OPTIC, z=GLASS, sides=52)
    cut(pipe, lathe('hood', [(136, 19.4), (190, 20.4)], DARK, z=GLASS, sides=48), lathe('back', [(-90, 16.4), (-72, 15.6)], DARK, z=GLASS, sides=44))
    glass = [lathe('glass', [(134, 20.4), (137, 18.6), (139, 10), (139.6, 1)], LENS, z=GLASS, sides=44), lathe('glass', [(-75.6, 1), (-75, 9), (-73, 16.4)], LENS, z=GLASS, sides=40)]
    cup = [(-76, 20), (-77, 21.4)]
    for i in range(3):
        cup += [(-80 - i * 6, 21.6), (-83 - i * 6, 19.8)]
    cup += [(-99, 21.8), (-105, 22.6), (-106, 21.2), (-98, 18), (-78, 17.6)]
    eye = lathe('eyecup', cup, RUBBER, z=GLASS, sides=48)
    cut(eye, lathe('hole', [(-112, 19.2), (-100, 17), (-68, 17)], RUBBER, z=GLASS, sides=44))
    block_ = slab('house', [(-24, GLASS - 17, 6), (28, GLASS - 17, 6), (28, GLASS + 17, 6), (-24, GLASS + 17, 6)], -17, 17, OPTIC, 5, 4)
    knob = [(0, 12), (1, 14), (9, 14), (10, 12), (11, 9), (16, 9), (17, 7.6)]
    turrets = [lathe('top', [(GLASS + 16 + a, r) for a, r in knob], DARK, axis='Z', at=4, sides=40), lathe('side', [(-16 - a, r) for a, r in knob[::-1]], DARK, z=GLASS, axis='Y', at=4, sides=40)]
    cell = [lathe('cell', [(28, 7), (30, 8.4), (58, 8.4), (60, 7)], OPTIC, y=-15, z=GLASS - 12, sides=28), lathe('cellcap', [(58, 7), (59, 8), (66, 8), (67, 6.6)], DARK, y=-15, z=GLASS - 12, sides=24)]
    lamp = slab('switch', [(-46, GLASS - 4, 2), (-32, GLASS - 4, 2), (-32, GLASS + 4, 2), (-46, GLASS + 4, 2)], 14, 20, DARK, 1.2, 2)
    foot = slab('foot', [(-20, 20, 4), (80, 20, 4), (80, 42, 4), (46, 58, 8), (30, 96, 6), (-22, 96, 6), (-24, 58, 8)], 19, 26, OPTIC, 2, 3, 6)
    cut(foot, slab('gap', [(-8, 56, 5), (26, 56, 5), (18, 84, 5), (-8, 84, 5)], 10, 40, OPTIC, 0, 1, 6))
    arm = slab('arm', [(-22, GLASS - 18, 3), (26, GLASS - 18, 3), (26, GLASS - 6, 3), (-22, GLASS - 6, 3)], 6, 26, OPTIC, 2.4, 3)
    lever = slab('lever', [(20, 27, 4), (74, 24, 4), (76, 31, 4), (24, 36, 4)], 26, 31, DARK, 1.6, 2)
    axle = lathe('axle', [(25, 6.4), (32, 6.4), (33, 5)], BRIGHT, z=31, axis='Y', at=28, sides=26)
    return [pipe, *glass, eye, block_, *turrets, *cell, lamp, foot, arm, lever, axle]


def carrier():
    body = run('carrier', [(-10.8, 50, 2), (-10.8, 60, 3), (-7, 66, 4), (7, 66, 4), (10.8, 60, 3), (10.8, 50, 2)], 40, 152, BRIGHT, 1, 2)
    bolt = lathe('boltbody', [(96, 7), (142, 7), (143, 8.6), (158, 8.6)], BRIGHT, y=-1, z=51, sides=28)
    stem = lathe('stem', [(-44, 3.6), (-42, 5.6), (-34, 6), (-24, 5), (-10, 5.8)], BRIGHT, z=59, axis='Y', at=132, sides=26)
    root = slab('root', [(118, 52, 2), (144, 52, 2), (142, 65, 3), (122, 65, 3)], -15.6, -8, BRIGHT, 1.2, 2)
    return [body, bolt, stem, root]


def trigger():
    return [slab('blade', [(32, 22, 3), (40, 22, 3), (44, 10, 5), (43.6, -2, 8), (47.6, -13, 2), (45.4, -14.4, 1), (40, -4, 7), (39, 7, 6), (33, 15, 4)], -4, 4, DARK, 1.3, 2)]


def magazine():
    body = slab('magbody', [(89, 38), (89, 10), (93, -34, 30), (103, -76), (174, -62), (166, -22, 30), (163, 10), (163, 38)], -12.6, 12.6, TIN, 2, 3, 7)
    cut(body, block('mouth', (94, 159), (-9.4, 9.4), (30, 50), DARK, 0))
    ribs = []
    for way in (-1, 1):
        for x in (100, 119, 138):
            ribs.append(slab('rib', [(x, 4, 3), (x + 13, 4, 3), (x + 17.4, -52, 3), (x + 5.4, -54, 3)], *sorted((way * 11.8, way * 14.4)), TIN, 1.1, 2))
    floor = slab('floor', [(100, -80, 2), (175.4, -65.6, 2), (174.6, -60, 1), (99, -74.6, 1)], -14.4, 14.4, TIN, 1.4, 2)
    return [body, *ribs, floor]


made = {'body': [*receiver(), *guard(), *stock(), *handguard(), *barrel(), *scope()], 'action': carrier(), 'trigger': trigger(), 'mag': magazine(), 'rounds': [*rifle(127, -4, 36, BRASS, COPPER), *rifle(127, 4, 31, BRASS, COPPER)]}
marks = {
    'finger': (53 * MM, 0, -5 * MM), 'rightGrip': (-22 * MM, 0, -22 * MM), 'magazine': (128 * MM, 0, 6 * MM), 'leftGrip': (290 * MM, 0, 24 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (116 * MM, -17 * MM, 58 * MM), 'sights': (0, 0, GLASS * MM), 'pull': (132 * MM, -58 * MM, 58 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 80 * MM, 'pull': 'R'}
rear = {'along': [0.35, -0.1, 1], 'across': [0, 1, 0]}
facts = {'poses': {'pull': {'at': [-58, 58, 52], **rear}, 'back': {'at': [-58, 58, 40], **rear}}}
work('dragunov', made, paints, marks, notes, {'trigger': (35 * MM, 0, 21 * MM)}, {'action': 0.8, 'rounds': 0.5}, {'trigger': ('body',), 'body': ('trigger',), 'action': (), 'mag': (), 'rounds': ('mag',)}, facts)
