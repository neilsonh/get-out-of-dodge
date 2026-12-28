import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from craft import deliver, hide, shell, tube
from paint import plain, steel
from shapes import block, cut, eased, lathe, loft, rivet, slab, strap

args = sys.argv[sys.argv.index('--') + 1:]
pack.clear()
paintwork = shell('paint', (0.03, 0.12, 0.125), 0.4, 0.9)
coal = shell('coal', (0.024, 0.024, 0.026), 0.55, 0.4)
rubber = hide('rubber', (0.02, 0.02, 0.021), 0.8, 800, 0.3, 0.14)
alloy = steel('alloy', (0.24, 0.24, 0.238), bare=(0.48, 0.475, 0.46), rough=0.42, wear=0.8)
dark = steel('dark', (0.06, 0.06, 0.064), rough=0.4, wear=1.1)
brass = plain('brass', (0.62, 0.42, 0.15), 0.3, 1.0)
warn = shell('warn', (0.45, 0.15, 0.01), 0.42, 0.7)
paints = [paintwork, coal, rubber, alloy, dark, brass, warn]
PAINT, COAL, RUBBER, ALLOY, DARK, BRASS, WARN = (paint.material for paint in paints)


def housing():
    barrel = lathe('barrel', [(-44, 20), (-40, 27), (8, 29), (62, 29), (70, 27)], PAINT, z=40, sides=36)
    cap = lathe('cap', [(-56, 17), (-53, 21), (-42, 24), (-36, 27)], COAL, z=40, sides=36)
    ribs = [lathe('rib', [(12 + i * 9, 29), (13 + i * 9, 30.6), (16 + i * 9, 30.6), (17 + i * 9, 29)], PAINT, z=40, sides=36) for i in range(5)]
    collar = lathe('collar', [(68, 27), (70, 30), (80, 30), (84, 24), (98, 17), (120, 14), (124, 13)], ALLOY, z=39, sides=32)
    bolts = [lathe('bolt', [(60, 4), (85, 4), (87, 3)], DARK, y=math.cos(a) * 27, z=39 + math.sin(a) * 27, sides=6) for a in (math.pi / 4, 3 * math.pi / 4, 5 * math.pi / 4, 7 * math.pi / 4)]
    nose = [block('nose', (118, 172), (-9, 9), (26, 50), ALLOY, 2, 2), lathe('drive', [(170, 7), (176, 6.6), (178, 5)], DARK, z=38, sides=18)]
    shoe = [strap('shoe', [(92, 60), (150, 57), (168, 50), (180, 44)], 9, 3.2, DARK, bevel=0.6), slab('foot', [(166, 50), (183, 47), (183, 27), (176, 25), (174, 40)], -7, 7, DARK, 0.8)]
    saddle = loft('saddle', [(-30, 16, 15, 14, 4), (0, 14, 17, 16, 4), (40, 16, 16, 16, 4), (62, 20, 14, 12, 4)], PAINT, count=28)
    sight = [block('rear', (-33, -26), (-7, 7), (62, 77), DARK, 0.8), block('front', (126, 130), (-1.4, 1.4), (48, 78), DARK, 0.5)]
    cut(sight[0], block('notch', (-50, 0), (-2, 2), (71, 90), DARK, 0))
    screws = [rivet('screw', x, z, way, r, 3, DARK, 1.6) for way in (-1, 1) for x, z, r in ((-24, 12, 14), (44, 12, 14.5))]
    return [barrel, cap, *ribs, collar, *bolts, *nose, *shoe, saddle, *sight, *screws]


def handle():
    grip = slab('grip', [(-26, 18), (20, 18), (19, 0, 8), (13, -40, 20), (10, -88, 10), (12, -100), (-32, -100), (-30, -60, 20), (-32, -20, 14)], -14.5, 14.5, COAL, 6, 3)
    pads = [slab('pad', [(-24, 0, 6), (10, 0, 6), (7, -46, 10), (5, -88, 6), (-24, -88, 6), (-22, -46, 10)], way * 14, way * 16.4, RUBBER, 1.2, 2) for way in (-1, 1)]
    ridges = [block('ridge', (-20, 5), (way * 16, way * 17.3), (-80 + i * 8, -76.5 + i * 8), RUBBER, 0.6) for way in (-1, 1) for i in range(9)]
    trigger = strap('trigger', [(31, 14), (35, 2), (34, -8), (39, -17)], 10, 5.4, WARN, bevel=1.2)
    foot = block('foot', (-40, 26), (-20, 20), (-114, -99), PAINT, 4, 2)
    pack_ = block('pack', (-50, 42), (-25, 25), (-140, -113), COAL, 5, 3)
    stripe = block('stripe', (-46, 38), (-25.6, 25.6), (-131, -126), WARN, 0.4)
    latch = [block('latch', (-22, 6), (way * 24.6, way * 27), (-122, -115), DARK, 0.8) for way in (-1, 1)]
    return [grip, *pads, *ridges, trigger, foot, pack_, stripe, *latch]


FROM, TO = (150, 24), (44, -102)


def along(share, off=0):
    dx, dz = TO[0] - FROM[0], TO[1] - FROM[1]
    long = math.hypot(dx, dz)
    return FROM[0] + dx * share + dz / long * off, FROM[1] + dz * share - dx / long * off


def quad(a, b, low, high):
    return [along(a, low), along(b, low), along(b, high), along(a, high)]


def magazine():
    sides = []
    for way in (-1, 1):
        wall = slab('wall', quad(-0.02, 1.02, -26, 25), way * 5.6, way * 7.4, ALLOY, 0.5)
        cut(wall, slab('gap', [along(0.12, -9), along(0.92, -9), along(0.92, 13), along(0.12, 13)], way * 2, way * 12, ALLOY, 0))
        sides.append(wall)
    spine = [slab('spine', quad(0, 1.02, 22, 26), -6, 6, ALLOY, 0.5), slab('lip', quad(0, 1.02, -27, -23), -6, 6, ALLOY, 0.5)]
    tail = slab('tail', quad(1.0, 1.05, -28, 28), -9, 9, COAL, 1.6)
    joint = block('joint', (24, 60), (-10, 10), (-116, -98), COAL, 3)
    return [*sides, *spine, tail, joint]


def nails():
    items = []
    for i in range(19):
        x, z = along(0.05 + i * 0.05)
        items.append(lathe('nail', [(-20, 3.6), (-18.6, 3.6), (-18.5, 1.7), (17, 1.7), (22, 0.3)], BRASS, z=0, sides=8))
        items[-1].location = (x * 0.001, 0, z * 0.001)
    papers = [slab('paper', [along(0.02, off), along(0.98, off), along(0.98, off + 4), along(0.02, off + 4)], -2.1, 2.1, WARN, 0) for off in (-5, 7)]
    return [*items, *papers]


made = {'body': [*housing(), *handle(), *magazine()], 'load': nails()}
pivots = {'load': (82, 0, 18)}
eyes = [(-300, 260, 240), (260, 420, 60), (420, -260, 160), (-60, 300, -200)]
deliver('nailgun', args, made, paints, pivots, eyes, [(50, 0, -20), (50, 0, -25), (50, 0, -20), (60, 0, -30)], 1024, {'load': 0.9}, apart={'load': (40, 90, -40)})
