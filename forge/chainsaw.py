import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from craft import deliver, hide, shell, tube
from paint import plain, steel
from shapes import block, cut, eased, lathe, loft, rivet, run, slab, strap

args = sys.argv[sys.argv.index('--') + 1:]
pack.clear()
red = shell('red', (0.36, 0.018, 0.012), 0.34, 0.8)
coal = shell('coal', (0.022, 0.022, 0.024), 0.56, 0.35, (0.07, 0.055, 0.04))
grey = shell('grey', (0.17, 0.17, 0.175), 0.5, 0.5)
rubber = hide('rubber', (0.022, 0.022, 0.023), 0.78, 900, 0.3, 0.12)
bright = steel('bright', (0.3, 0.3, 0.295), bare=(0.52, 0.51, 0.49), rough=0.3, wear=0.9, warm=(0.13, 0.09, 0.06))
dark = steel('dark', (0.06, 0.06, 0.064), rough=0.42, wear=1.1)
oily = steel('oily', (0.12, 0.105, 0.085), bare=(0.42, 0.4, 0.37), rough=0.34, wear=1.3)
leaf = shell('leaf', (0.035, 0.11, 0.03), 0.4, 0.8)
paints = [red, coal, grey, rubber, bright, dark, oily, leaf]
RED, COAL, GREY, RUBBER, BRIGHT, DARK, OILY, LEAF = (paint.material for paint in paints)
PITCH = 15


def casing():
    lower = loft('lower', [(78, -14, 44, 34, 5), (90, -14, 52, 38, 6), (200, -14, 54, 40, 6), (282, -14, 52, 38, 6), (294, -12, 44, 32, 5)], COAL, count=40, fine=4)
    cover = loft('cover', [(92, 44, 34, 20, 4), (104, 46, 46, 28, 4.5), (150, 50, 50, 34, 4.5), (215, 50, 50, 34, 4.5), (264, 42, 47, 28, 4.5), (290, 32, 38, 18, 4)], RED, count=40, fine=5)
    vents = [block('vent', (166 + i * 13, 173 + i * 13), (-30, 30), (74, 100), RED, 0) for i in range(5)]
    ribs = [block('rib', (108, 150), (way * 45, way * 60), (34 + i * 8, 37.5 + i * 8), RED, 0) for way in (-1, 1) for i in range(4)]
    cut(cover, *vents, *ribs)
    under = block('grille', (160, 250), (-34, 34), (62, 76), DARK, 1)
    starter = lathe('starter', [(48, 45), (60, 45), (66, 41), (67, 20), (64, 8)], GREY, z=14, axis='Y', at=196, sides=40)
    slots = []
    for i in range(16):
        angle = i / 16 * math.tau
        c, s = math.cos(angle), math.sin(angle)
        slots.append(slab('slot', [(196 + c * 22 - s * 2, 14 + s * 22 + c * 2), (196 + c * 37 - s * 3, 14 + s * 37 + c * 3), (196 + c * 37 + s * 3, 14 + s * 37 - c * 3), (196 + c * 22 + s * 2, 14 + s * 22 - c * 2)], 58, 80, GREY, 0))
    cut(starter, *slots)
    port = lathe('port', [(54, 11), (61, 11), (63, 8)], COAL, z=44, axis='Y', at=214, sides=20)
    clutch = slab('clutch', [(176, 34, 12), (300, 26, 14), (322, 8, 12), (318, -26, 12), (290, -40, 14), (184, -40, 16)], -66, -46, RED, 3, 3)
    nuts = [lathe('nut', [(-73, 6), (-71, 7), (-65, 7.4)], BRIGHT, z=-4, axis='Y', at=x, sides=6) for x in (262, 290)]
    exhaust = [block('exhaust', (286, 306), (-38, 28), (-6, 34), DARK, 4, 2), lathe('pipe', [(-48, 8), (-36, 8)], DARK, z=20, axis='Y', at=298, sides=16)]
    caps = [lathe('cap', [(way * 50, 15), (way * 58, 15), (way * 60, 13)], COAL, z=-24, axis='Y', at=118, sides=20) for way in (1,)]
    fuel = lathe('fuel', [(52, 17), (64, 17), (67, 15)], COAL, y=-34, axis='Z', at=136, sides=22)
    bolts = [rivet('bolt', x, z, way, 53.4 if x < 150 else 52, 3.4, BRIGHT, 1.8) for way in (1, -1) for x, z in ((100, 6), (100, -36), (150, -42))]
    spikes = slab('spikes', [(296, 34), (304, 40), (300, 26), (312, 24), (303, 12), (315, 6), (303, -4), (313, -14), (300, -20), (306, -32), (294, -30)], -9, -5, DARK, 0.4)
    return [lower, cover, under, starter, port, clutch, *nuts, *exhaust, *caps, fuel, *bolts, spikes]


def handles():
    rear = tube('rear', [(96, 0, 46), (60, 0, 48), (30, 0, 43), (-4, 0, 34), (-38, 0, 12), (-62, 0, -20), (-60, 0, -48), (-30, 0, -60), (30, 0, -58), (92, 0, -44)], 14.5, COAL, sides=18, fine=6)
    pad = tube('pad', [(24, 0, 41), (-4, 0, 34), (-34, 0, 15), (-52, 0, -8)], 16.2, RUBBER, sides=18, fine=6)
    guard = slab('guard', [(-58, -44, 10), (86, -40, 10), (86, -56, 6), (-58, -66, 10)], -32, 32, COAL, 3, 2)
    trigger = strap('trigger', [(20, 24), (22, 12), (12, 2), (4, 0)], 11, 6, DARK, bevel=1.2)
    lock = slab('lock', [(26, 58, 3), (0, 48, 4), (4, 44), (30, 52)], -6, 6, DARK, 1.2)
    bar = tube('bar', [(140, 60, -44), (128, 72, -20), (124, 74, 40), (126, 73, 82), (130, 60, 106), (134, 30, 112), (134, 0, 112), (134, -30, 112), (130, -60, 106), (126, -73, 82), (122, -72, 40), (118, -64, 4)], 10.5, COAL, sides=16, fine=6)
    grip = tube('grip', [(131, 46, 110.5), (134, 25, 112), (134, 0, 112), (134, -25, 112), (131, -46, 110.5)], 12.2, RUBBER, sides=18, fine=6)
    rings = [tube('ring', [(134, y, 112 + 12.6), (134 + 12.6, y, 112), (134, y, 112 - 12.6), (134 - 12.6, y, 112)], 1.3, RUBBER, sides=6, closed=True, fine=5) for y in range(-36, 40, 9)]
    feet = [lathe('foot', [(way * 56, 9), (way * 80, 9), (way * 82, 7)], DARK, z=-34 if way > 0 else 6, axis='Y', at=132 if way > 0 else 119, sides=14) for way in (1, -1)]
    shield = run('shield', [(-52, 92, 14), (-40, 142, 14), (40, 142, 14), (52, 92, 14), (46, 88), (34, 130, 10), (-34, 130, 10), (-46, 88)], 0, 8, COAL, 1.6, 2)
    shield.data.transform(__import__('mathutils').Matrix(((1, 0, 0.32, 0.170), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1))))
    legs = [strap('leg', [(214, 60), (212, 78), (202, 94)], 8, 8, COAL, y=way * 48, bevel=1.4) for way in (-1, 1)]
    return [rear, pad, guard, trigger, lock, bar, grip, *rings, *feet, shield, *legs]


def rail():
    line = [(270, 14), (300, 17), (500, 19), (690, 17, 10), (724, 9, 12), (733, -5, 10), (724, -19, 12), (690, -27, 10), (500, -29), (300, -27), (270, -24)]
    blade = slab('blade', line, -2.4, 2.4, BRIGHT, 0.5)
    cut(blade, slab('window', [(560, -1, 5), (640, -1, 5), (640, -9, 5), (560, -9, 5)], -9, 9, DARK, 0))
    plate = [slab('tip', [(684, 10, 6), (712, 6, 8), (720, -5, 8), (712, -16, 8), (684, -20, 6), (674, -5, 4)], way * 2.3, way * 2.9, DARK, 0.1) for way in (-1, 1)]
    rivets = [rivet('stud', x, z, way, 2.8, 2.6, BRIGHT, 0.6) for way in (-1, 1) for x, z in ((704, -5), (690, 3), (690, -13))]
    nose = []
    for i in range(9):
        angle = math.radians(-80 + i * 20)
        x, z = 708 + math.cos(angle) * 27, -5 + math.sin(angle) * 25
        nose += link(x, z, angle - math.pi / 2, i % 2)
    return [blade, *plate, *rivets, *nose]


def link(x, z, turn, toothed, way=1):
    c, s = math.cos(turn), math.sin(turn)
    move = lambda spots: [(x + a * c - b * s, z + a * s + b * c) for a, b in spots]
    pieces = [slab('drive', move([(-6.6, -2.4), (6.6, -2.4), (7.4, 1.4), (4, 3.4), (-4, 3.4), (-7.4, 1.4)]), -3.4, 3.4, OILY, 0)]
    if toothed:
        pieces.append(slab('tooth', move([(-5 * way, 2), (5 * way, 2), (5.8 * way, 8.6), (-3 * way, 7.2)]), -4.6, 4.6, BRIGHT, 0))
        pieces.append(slab('rake', move([(8 * way, 2), (11.5 * way, 2), (11 * way, 6.4), (8.6 * way, 6)]), -2, 2, OILY, 0))
    return pieces


def chain(top):
    parts = []
    for i in range(26):
        x = 316 + i * PITCH
        lift = 18.6 if top else -28.6
        parts += link(x, lift, 0 if top else math.pi, True, 1)
    return parts


def toggle():
    grip = lathe('toggle', [(-32, 5), (-29, 7.4), (-12, 6.6), (0, 7.6), (12, 6.6), (29, 7.4), (32, 5)], RUBBER, axis='Y', sides=16)
    return [grip, lathe('knot', [(-2, 5), (5, 5), (8, 2.4)], RUBBER, sides=10)]


def can():
    body = lathe('can', [(-70, 34), (-66, 38), (-60, 38), (-56, 37), (30, 37), (36, 38), (42, 37), (56, 24), (62, 15), (66, 14)], LEAF, axis='Z', sides=32)
    neck = lathe('neck', [(64, 15.5), (74, 15.5), (76, 11), (88, 8), (89, 6)], COAL, axis='Z', sides=20)
    label = lathe('label', [(-44, 37.3), (18, 37.3)], GREY, axis='Z', sides=32)
    return [body, neck, label]


made = {'body': [*casing(), *handles(), *rail()], 'chainTop': chain(True), 'chainLow': chain(False), 'cord': toggle(), 'round': can()}
pivots = {'cord': (0, 0, 0)}
eyes = [(-380, 260, 420), (520, 620, 330), (-120, 60, 420), (560, -520, 300)]
deliver('chainsaw', args, made, paints, pivots, eyes, [(260, 0, 20), (260, 0, 10), (260, 20, 10), (240, 0, 10)], 2048, {'body': 1, 'round': 0.7, 'cord': 0.8, 'chainTop': 0.6, 'chainLow': 0.5}, apart={'cord': (214, 58, 44), 'round': (40, 260, 80)})
