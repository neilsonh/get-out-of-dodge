import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import etched, laminate, plain, steel
from rounds import rifle
from shapes import MM, block, cut, lathe, loft, rivet, run, slab, strap
from smithy import work

BORE = 46
MUZZLE = 780

pack.clear()
top = etched('top', [('U.S. RIFLE', 0, -77, 3), ('CAL. .30 M1', 0, -81, 3), ('SPRINGFIELD', 0, -85, 3), ('ARMORY', 0, -89, 3), ('1942307', 0, -93.6, 3.4)], (-15, -98), (15, -70), 0, 20)
park = steel('park', (0.1, 0.107, 0.104), rough=0.47, wear=0.9, warm=(0.112, 0.108, 0.094), marks=(top,))
dark = steel('dark', (0.08, 0.084, 0.088), rough=0.4, wear=0.9)
tube = steel('tube', (0.12, 0.126, 0.122), rough=0.42, wear=0.7, soft=0.4, grime=0.8)
bright = steel('bright', (0.33, 0.325, 0.315), bare=(0.55, 0.54, 0.52), rough=0.28, wear=0.7, warm=(0.22, 0.2, 0.17))
wood = laminate('wood', (0.21, 0.088, 0.036), (0.094, 0.036, 0.015), 12.0)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [park, dark, tube, bright, wood, brass, copper]
PARK, DARK, TUBE, BRIGHT, WOOD, BRASS, COPPER = (paint.material for paint in paints)


def knurled(x, z, radius, low, high, paint, count=26):
    ring = [(x + math.cos(math.tau * i / (count * 2)) * (radius - (i % 2) * 0.9), z + math.sin(math.tau * i / (count * 2)) * (radius - (i % 2) * 0.9)) for i in range(count * 2)]
    return slab('knurl', ring, low, high, paint, 0.35)


def stock():
    rows = [(396, 29, 15, 13.6, 3), (384, 28, 17, 16.6, 3), (300, 24.4, 18.6, 18.6, 2.8), (220, 20, 20, 20.4, 2.8), (150, 15.6, 21.6, 22, 3), (70, 12, 22.4, 24, 3.4), (0, 10.6, 21.6, 26, 3.2), (-40, 7, 20.6, 27, 2.8), (-80, 0, 19.2, 27.4, 2.4), (-108, -12, 18, 24.6, 2.2), (-138, -25, 17.4, 23.4, 2.2), (-175, -33, 18.6, 29.6, 2.3), (-215, -39, 20, 39, 2.5), (-262, -45.4, 21, 50, 2.7), (-311, -52, 21.6, 59.4, 2.9)]
    body = loft('stock', rows, WOOD, 48, 5)
    cut(body, block('well', (-5, 107), (-11.2, 11.2), (-4, 70), DARK, 0))
    plate = loft('plate', [(-310.6, -52, 21.8, 59.6, 2.9), (-314, -52.2, 21.8, 59.6, 2.9), (-316.4, -52.4, 20.4, 58, 2.9)], DARK, 48, 1)
    cut(plate, *[block('line', (-318, -315.8), (-24, 24), (z, z + 1.1), DARK, 0) for z in range(-106, 2, 4)])
    trap = slab('trap', [(-317.2, -76, 1), (-315, -76), (-315, -28), (-317.2, -28, 1)], -10.6, 10.6, DARK, 0.6, 2)
    screw = lathe('screw', [(-318, 3), (-317.6, 4), (-314, 4)], BRIGHT, z=-100, sides=18)
    swivel = strap('swivel', [(-252, -88), (-264, -112, 7), (-234, -106, 7), (-246, -86)], 24, 3.4, DARK, bevel=1)
    base = slab('base', [(-272, -98, 3), (-224, -83, 3), (-224, -79), (-272, -91)], -8, 8, DARK, 1, 2)
    return [body, plate, trap, screw, swivel, base]


def receiver():
    heel = loft('heel', [(-4, 41, 17.4, 16.6, 6), (-34, 41, 17.6, 17, 5), (-58, 39.6, 17.6, 17.6, 4.4), (-76, 34.6, 17.4, 17.6, 3.6), (-94, 26.6, 16.6, 15, 3), (-107, 19.6, 15, 11, 2.8), (-113, 17, 11, 7, 2.6)], PARK, 44, 4)
    cut(heel, block('path', (-30, 2), (-10, 10), (36.6, 70), DARK, 0))
    left = slab('left', [(-6, 22), (108, 22), (108, 50, 3), (96, 53, 3), (4, 53, 3), (-6, 50, 2)], 11.4, 17.6, PARK, 1, 2)
    cut(left, slab('step', [(14, 46.6), (88, 46.6), (88, 60), (14, 60)], 15, 22, PARK, 0))
    right = slab('right', [(-6, 22), (108, 22), (108, 50, 3), (98, 50, 3), (92, 41.4, 3), (6, 41.4, 3), (0, 50, 3), (-6, 50, 2)], -17.6, -11.4, PARK, 1, 2)
    ring = run('ring', [(-17.6, 24), (-17.6, 50, 5), (-10, 61, 5), (10, 61, 5), (17.6, 50, 5), (17.6, 24)], 104, 153, PARK, 1.2, 2)
    cut(ring, lathe('breech', [(100, 10.4), (122, 10.4)], DARK, z=BORE + 1, sides=32), slab('ramp', [(100, 30), (118, 30), (108, 44), (100, 44)], -9, 9, DARK, 0))
    lines = [block('line', (128, 129), (-20, 20), (20, 64), DARK, 0)]
    cut(ring, *lines)
    lips = [slab('lip', [(-30, 54), (-30, 61, 2), (4, 61, 2), (11, 54, 2)], *sorted((way * 10.6, way * 17.4)), PARK, 1.2, 2) for way in (-1, 1)]
    pins = [rivet('pin', x, z, 1, 17.4, r, DARK, 0.9) for x, z, r in ((8, 34, 3.2), (96, 34, 3.2), (62, 30, 2.4))]
    latch = slab('latch', [(80, 27, 2), (80, 39, 3), (97, 42, 3), (102, 30, 3)], 17.2, 20.6, DARK, 1, 2)
    cut(latch, *[block('groove', (x, x + 1.2), (19.8, 22), (20, 50), DARK, 0) for x in (84, 87.4, 90.8, 94.2)])
    return [heel, left, right, ring, *lips, *pins, latch]


def sights():
    ears = [slab('ear', [(-68, 52), (-65, 63, 6), (-55, 74, 9), (-40, 74, 9), (-30, 63, 6), (-28, 52)], *sorted((way * 8.4, way * 11.4)), PARK, 1, 2) for way in (-1, 1)]
    knobs = [knurled(-47, 63, 10.4, 12.6, 19.6, DARK), knurled(-47, 63, 9.4, -20.2, -12.6, DARK)]
    caps = [lathe('cap', [(way * 11, 5), (way * 21, 5), (way * 21.6, 4)], BRIGHT, z=63, axis='Y', at=-47, sides=24) for way in (-1, 1)]
    cut(caps[1], slab('slot', [(-53, 62), (-41, 62), (-41, 64), (-53, 64)], 20.4, 24, DARK, 0))
    cut(caps[0], slab('slot', [(-53, 62), (-41, 62), (-41, 64), (-53, 64)], -24, -20.4, DARK, 0))
    slide = slab('slide', [(-72, 53, 3), (-60, 61.6, 6), (-34, 61.6, 6), (-26, 54, 3)], -7.6, 7.6, DARK, 0.8, 2)
    cut(slide, *[block('line', (x, x + 1.2), (-9, 9), (61, 66), DARK, 0) for x in range(-58, -36, 3)])
    stem = slab('stem', [(-52, 58), (-42, 58), (-43.4, 68, 2), (-50.6, 68, 2)], -3.4, 3.4, DARK, 0.8, 2)
    ring = lathe('peep', [(-51, 5), (-50, 6.2), (-44, 6.2), (-43, 5.2)], DARK, z=74, sides=32)
    cut(ring, lathe('hole', [(-54, 5), (-49.6, 2.1), (-40, 2.1)], DARK, z=74, sides=24))
    base = slab('sightbase', [(730, 34), (758, 34), (758, 57, 3), (732, 57, 3)], -8.4, 8.4, PARK, 1.6, 2)
    foot = slab('foot', [(734, 56), (754, 56), (753, 61, 1), (735, 61, 1)], -10.8, 10.8, PARK, 1, 2)
    wings = [run('wing', [(way * 7, 57), (way * 11, 57, 1), (way * 11.8, 66, 3), (way * 15, 74.6, 1), (way * 13, 75.4, 1), (way * 9, 67, 3)][::way], 736, 752, PARK, 0.6, 2) for way in (-1, 1)]
    blade = slab('blade', [(739, 58), (750, 58), (748.6, 74), (742, 74)], -1, 1, DARK, 0.25)
    return [*ears, *knobs, *caps, slide, stem, ring, base, foot, *wings, blade]


def guard():
    bow = strap('bow', [(-28, -15), (-24, -27, 7), (-10, -40, 12), (22, -41, 12), (37, -30, 8), (42, -15)], 13, 2.6, PARK, bevel=0.8, curve=7)
    house = slab('house', [(-36, -14), (104, -8), (104, -14, 3), (44, -20, 3), (-36, -20, 3)], -9, 9, PARK, 1.4, 2)
    cut(house, block('slot', (4, 34), (-4.6, 4.6), (-30, -5), DARK, 0))
    safe = slab('safe', [(39, -16), (45, -16), (47, -34, 2), (43, -36, 2), (38.6, -30, 2)], -5, 5, DARK, 0.8, 2)
    cut(safe, lathe('hole', [(-9, 2.2), (9, 2.2)], DARK, z=-29, axis='Y', at=42.8, sides=16))
    catch = slab('catch', [(-36, -18), (-24, -18), (-26, -24, 2), (-34, -23, 2)], -4, 4, DARK, 0.8, 2)
    return [bow, house, safe, catch]


def front():
    rear = loft('rear', [(156, 48, 16, 12.6, 2.6), (160, 48, 17, 13.6, 2.6), (240, 47, 17, 13.4, 2.6), (384, 45.6, 15, 12.6, 2.6), (390, 45.6, 14, 11.6, 2.6)], WOOD, 44, 4)
    band = loft('band', [(388, 37, 16.8, 23.6, 2.8), (390, 37, 18, 24.8, 2.8), (408, 37, 18, 24.8, 2.8), (410, 37, 16.8, 23.6, 2.8)], PARK, 44, 1)
    clasp = slab('clasp', [(391, 13), (407, 13), (405, 6, 3), (393, 6, 3)], -5, 5, PARK, 1, 2)
    swivel = strap('swivel', [(396, 9), (386, -14, 6), (416, -14, 6), (403, 9)], 25, 3.4, DARK, bevel=1)
    fore = loft('fore', [(409, 37.6, 14.6, 19, 2.7), (414, 37.6, 15.8, 20.4, 2.7), (520, 37.6, 15.2, 19.4, 2.7), (612, 37.4, 13.8, 17.8, 2.7), (620, 37.4, 12.6, 16.4, 2.7)], WOOD, 44, 4)
    ferrule = loft('ferrule', [(617, 37.4, 13, 17, 2.8), (619, 37.4, 14.4, 18.6, 2.8), (631, 37.4, 14.4, 18.6, 2.8), (633, 37.4, 13, 17, 2.8)], PARK, 44, 1)
    pipe = lathe('barrel', [(150, 12), (612, 9), (740, 8.4), (MUZZLE - 1.4, 8.2), (MUZZLE, 7)], TUBE, z=BORE, sides=36)
    cut(pipe, lathe('bore', [(700, 3.8), (MUZZLE - 2, 3.8), (MUZZLE + 1, 5.4)], DARK, z=BORE, sides=24))
    gas = lathe('gas', [(630, 8.6), (632, 10), (746, 10), (748, 9.4)], TUBE, z=27, sides=36)
    lock = lathe('lock', [(747, 11), (748, 12), (756, 12), (757, 11)], DARK, z=27, sides=8)
    plug = lathe('plug', [(756, 7.4), (757, 8.4), (767, 8.4), (768.6, 7)], DARK, z=27, sides=30)
    cut(plug, block('slot', (764, 772), (-9, 9), (25.8, 28.2), DARK, 0), block('slot', (764, 772), (-1.2, 1.2), (18, 36), DARK, 0))
    collar = lathe('collar', [(722, 10.6), (723, 11.4), (757, 11.4), (758, 10.4)], PARK, z=BORE, sides=32)
    lug = slab('lug', [(690, 19), (724, 19), (724, 11, 2), (690, 11, 2)], -4.4, 4.4, PARK, 1, 2)
    stack = strap('stack', [(721, 14), (712, -5, 6), (738, -5, 6), (729, 14)], 4, 3.2, DARK, y=9, bevel=0.9)
    return [rear, band, clasp, swivel, fore, ferrule, pipe, gas, lock, plug, collar, lug, stack]


def action():
    bolt = lathe('bolt', [(-8, 6), (-7, 7.4), (6, 7.4), (8, 9.2), (90, 9.2), (91, 8.2), (100, 8.2)], BRIGHT, z=47, sides=36)
    cut(bolt, slab('flat', [(20, 52.6), (64, 52.6), (64, 60), (20, 60)], -12, 12, BRIGHT, 0))
    lugs = [slab('lug', [(74, 43, 2), (93, 43, 2), (93, 52, 2), (74, 52, 2)], *sorted((way * 7, way * 13)), BRIGHT, 1.4, 2) for way in (-1, 1)]
    claw = slab('claw', [(70, 53, 1), (99, 53, 1), (99, 57.2, 1), (74, 57.2, 2)], -5.6, 0, DARK, 0.7, 2)
    pin = lathe('eject', [(98, 2), (101, 2)], DARK, y=5, z=44, sides=12)
    hump = slab('hump', [(58, 36, 2), (58, 45, 3), (76, 48, 4), (88, 55, 5), (100, 55, 4), (108, 45, 4), (124, 42.6, 2), (124, 35, 2)], -21.6, -17.4, PARK, 1.1, 2)
    hook = run('hook', [(-17.8, 47, 1), (-17.8, 53, 2), (-27, 58, 4), (-37, 65, 4), (-44, 66, 1.4), (-44.4, 62.6, 1.4), (-38, 61, 4), (-29, 53.4, 4), (-21, 47, 1)], 86, 101, PARK, 1.4, 3)
    rod = slab('rod', [(120, 35, 1), (120, 42.6, 1), (330, 39, 2), (330, 32, 2)], -21.4, -17.2, PARK, 1.1, 2)
    neck = slab('neck', [(326, 39, 1), (326, 32, 1), (392, 24, 1), (392, 33, 1)], -19.4, -14, PARK, 1.4, 2)
    return [bolt, *lugs, claw, pin, hump, hook, rod, neck]


def clip():
    shell = [slab('sheet', [(10, -8, 3), (30, -8, 3), (30, 34, 3), (24, 39, 3), (10, 39, 3)], *sorted((way * 10.4, way * 11.2)), PARK, 0.3) for way in (-1, 1)]
    back = slab('back', [(8.6, -8, 1), (10, -8, 1), (10, 39, 1), (8.6, 39, 1)], -11.2, 11.2, PARK, 0.3)
    shots = [item for i in range(4) for way in (-1, 1) for item in rifle(46, way * 5.1, -2 + i * 10.4 + (4.6 if way > 0 else 0), BRASS, COPPER, 14)]
    return [*shell, back, *shots]


def trigger():
    return [slab('blade', [(8, -8, 3), (18, -8, 3), (22, -18, 6), (19.6, -28, 8), (23, -36, 2), (20.4, -37.2, 1), (14.4, -28, 8), (15, -18, 6), (9, -13, 4)], -3.8, 3.8, DARK, 1.4, 2)]


made = {'body': [*stock(), *receiver(), *sights(), *guard(), *front()], 'action': action(), 'trigger': trigger(), 'mag': clip()}
marks = {
    'finger': (14 * MM, 0, -24 * MM), 'rightGrip': (-72 * MM, 0, -20 * MM), 'leftGrip': (218 * MM, 0, 0), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (52 * MM, -14 * MM, 54 * MM), 'sights': (-46 * MM, 0, 74 * MM), 'magazine': (46 * MM, 0, 20 * MM), 'pull': (92 * MM, -48 * MM, 57 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 74 * MM, 'pull': 'R'}
facts = {'poses': {'mag': {'at': [-22, 86, 44], 'along': [0.8, -0.3, 0.4], 'across': [-0.4, 0, -0.9]}, 'pulled': {'at': [-30, 134, 36], 'along': [0.8, -0.3, 0.4], 'across': [-0.4, 0, -0.9]}}}
work('garand', made, paints, marks, notes, {'trigger': (14 * MM, 0, -8 * MM)}, {'action': 0.9, 'mag': 0.45}, {'trigger': ('body',), 'body': ('trigger',), 'action': (), 'mag': ()}, facts)
