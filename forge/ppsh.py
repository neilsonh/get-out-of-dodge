import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, laminate, plain, steel
from rounds import pistol
from shapes import MM, block, cut, lathe, loft, rivet, run, slab, strap
from smithy import work

BORE = 51
MUZZLE = 460

pack.clear()
over = etched('over', [('ШЛ 4172', -40, 50, 6.4), ('1943 г.', 4, 50, 6.4)], (-70, 44), (24, 60), 1)
faces = etched('faces', [('71', 110, -98, 9)], (90, -106), (130, -84), 1)
frame = steel('frame', (0.122, 0.119, 0.113), rough=0.43, wear=1.3, warm=(0.12, 0.098, 0.078), marks=(over,), ridge=4)
shroud = steel('shroud', (0.128, 0.125, 0.118), rough=0.45, wear=1.4, warm=(0.13, 0.1, 0.075), ridge=3)
dark = steel('dark', (0.066, 0.067, 0.07), rough=0.38, wear=1.0)
bright = steel('bright', (0.38, 0.375, 0.365), bare=(0.56, 0.55, 0.53), rough=0.27, wear=0.6, warm=(0.27, 0.25, 0.22))
tin = enamel('tin', (0.07, 0.069, 0.066), rough=0.44, wear=1.4, under=(0.34, 0.33, 0.31), marks=(faces,))
wood = laminate('wood', (0.36, 0.165, 0.058), (0.19, 0.074, 0.024), 14.0)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.23, 0.1), 0.3, 1.0)
paints = [frame, shroud, dark, bright, tin, wood, brass, copper]
FRAME, SHROUD, DARK, BRIGHT, TIN, WOOD, BRASS, COPPER = (paint.material for paint in paints)


def turned(radius, first, last, count, squash=1.0):
    return [(math.cos(math.radians(first + (last - first) * i / count)) * radius, BORE + math.sin(math.radians(first + (last - first) * i / count)) * radius * squash) for i in range(count + 1)]


def stock():
    rows = [(178, 23, 15, 12, 3.4), (172, 22.6, 17.4, 14.4, 3.2), (130, 21.6, 18, 15.4, 3), (60, 19.6, 18, 16.6, 3), (10, 16, 17.8, 18.6, 2.8), (-28, 9, 17.4, 21, 2.6), (-58, 0, 16.8, 21.4, 2.4), (-88, -10, 16.6, 20.8, 2.3), (-120, -19, 17, 22.6, 2.3), (-160, -28, 18, 29, 2.3), (-210, -37, 19.4, 39, 2.5), (-262, -46, 20.8, 50, 2.7), (-318, -54.6, 21.6, 60, 2.9)]
    body = loft('stock', rows, WOOD, 48, 5)
    cut(body, block('well', (82, 140), (-24, 24), (-20, 60), DARK, 0), block('slot', (4, 34), (-4, 4), (-20, 40), DARK, 0))
    plate = loft('plate', [(-317, -54.6, 21.8, 60.2, 2.9), (-321, -55, 21.8, 60.2, 2.9), (-323.6, -55.2, 20.2, 58.6, 2.9)], DARK, 48, 1)
    door = lathe('door', [(-325, 8), (-324.2, 9), (-321, 9)], BRIGHT, z=-46, sides=30)
    screws = [lathe('screw', [(-325, 3), (-324.4, 4.2), (-321, 4.2)], BRIGHT, z=z, sides=20) for z in (-12, -98)]
    bolt = [rivet('bolt', 60, 20, way, 17.6, 5, BRIGHT, 1.4) for way in (-1, 1)]
    cut(bolt[1], block('slit', (54, 66), (18.4, 24), (19.2, 20.8), DARK, 0))
    loop = strap('loop', [(-236, -78), (-246, -104, 7), (-214, -96, 7), (-222, -74)], 22, 3.6, DARK, bevel=1)
    return [body, plate, door, *screws, *bolt, loop]


def shell():
    arch = [(-18, 31), *turned(18, 180, 0, 22), (18, 31)]
    inner = [(15.8, 31), *turned(15.8, 0, 180, 22), (-15.8, 31)]
    top = run('shell', arch + inner, -78, 200, FRAME, 0.6, 2)
    cut(top, slab('port', [(84, 47, 3), (134, 47, 3), (134, 90), (84, 90)], -15, 12, DARK, 0), slab('track', [(38, 53, 2), (124, 53, 2), (124, 60, 2), (38, 60, 2)], -30, -8, DARK, 0))
    lip = run('lip', [(-19.4, 30), (-19.4, 36), (-17, 36), (-17, 30)], -70, 196, FRAME, 0.8, 2)
    lap = run('lap', [(19.4, 30), (17, 30), (17, 36), (19.4, 36)], -70, 196, FRAME, 0.8, 2)
    cap = loft('cap', [(-74, 49.6, 18.8, 19.6, 3), (-84, 49.6, 18.8, 19.6, 3), (-92, 49, 16.4, 17.4, 3), (-95, 49, 12, 13, 2.8)], FRAME, 44, 3)
    latch = slab('latch', [(-97, 42, 2), (-90, 40, 2), (-86, 52, 3), (-90, 62, 3), (-97, 60, 3)], -7, 7, DARK, 1.4, 3)
    cut(latch, *[block('line', (-99, -96), (-9, 9), (z, z + 1.2), DARK, 0) for z in (45, 48.4, 51.8, 55.2)])
    guide = block('guide', (-60, 84), (-10, 10), (30, 40), DARK, 1)
    ring = run('ring', [(-19.6, 30), (-19.6, 51), *turned(19.6, 180, 0, 22), (19.6, 30), (18, 30), (18, 51), *turned(17.6, 0, 180, 22), (-18, 30)], 192, 202, FRAME, 0.7, 2)
    hinge = lathe('hinge', [(-20.6, 4), (-20, 5), (20, 5), (20.6, 4)], BRIGHT, z=32, axis='Y', at=186, sides=26)
    pins = [rivet('pin', x, z, way, 17.6, 2.6, DARK, 1) for way in (-1, 1) for x, z in ((-52, 42), (150, 40))]
    house = slab('house', [(82, 30), (82, -2, 2), (138, -2, 2), (138, 30)], -20, 20, FRAME, 1.8, 2)
    cut(house, block('hollow', (87, 133), (-17.4, 17.4), (-10, 40), DARK, 0))
    return [top, lip, lap, cap, latch, guide, ring, hinge, *pins, house]


def jacket():
    outer = [(-14.4, 36), *turned(17.4, 200, -20, 26), (14.4, 36)]
    inner = [(12.4, 36), *turned(15.6, -20, 200, 26), (-12.4, 36)]
    shell_ = run('jacket', outer + inner, 200, 462, SHROUD, 0.4)
    tools = []
    for i in range(5):
        x = 222 + i * 42
        for way in (-1, 1):
            tools.append(slab('slot', [(x, 47, 4), (x + 28, 47, 4), (x + 28, 56, 4), (x, 56, 4)], *sorted((way * 8, way * 30)), SHROUD, 0))
        if i < 4:
            tools.append(slab('vent', [(x + 2, 60), (x + 26, 60), (x + 26, 80), (x + 2, 80)], -4.6, 4.6, SHROUD, 0))
    cut(shell_, *tools)
    cut(shell_, slab('slant', [(470, 20), (470, 90), (430, 90), (455, 20)], -40, 40, SHROUD, 0))
    face = slab('face', [(452.6, 34), (454.6, 34), (438.4, 67.6), (436.4, 67.6)], -14.6, 14.6, SHROUD, 0.4)
    cut(face, lathe('mouth', [(420, 9), (470, 9)], DARK, z=BORE, sides=32))
    pipe = lathe('barrel', [(120, 11), (206, 11), (207, 8.4), (MUZZLE - 24, 7.6), (MUZZLE - 23, 6.8), (MUZZLE - 13, 6.8), (MUZZLE - 12, 6)], DARK, z=BORE, sides=36)
    cut(pipe, lathe('bore', [(400, 3.9), (MUZZLE - 14, 3.9), (MUZZLE - 11, 5)], DARK, z=BORE, sides=24))
    loop = strap('loop', [(262, 46), (254, 46, 4), (254, 30, 5), (282, 30, 5), (282, 46, 4), (274, 46)], 4, 3.4, DARK, y=19.6, bevel=0.9)
    return [shell_, face, pipe, loop]


def sights():
    base = slab('base', [(26, 66), (72, 66), (70, 71, 2), (28, 71, 2)], -9, 9, DARK, 1, 2)
    ears = [slab('ear', [(34, 70), (34, 84, 5), (48, 84, 5), (56, 70)], *sorted((way * 7, way * 9.4)), DARK, 0.7, 2) for way in (-1, 1)]
    leaf = slab('leaf', [(39, 69), (42, 69), (42, 86.4, 1), (39, 86.4, 1)], -6.4, 6.4, DARK, 0.6, 2)
    cut(leaf, slab('notch', [(30, 84), (50, 84), (50, 90), (30, 90)], -1.7, 1.7, DARK, 0))
    foot = slab('foot', [(408, 66), (436, 66), (433, 72, 2), (411, 72, 2)], -6, 6, DARK, 1, 2)
    hood = lathe('hood', [(414, 9), (415, 10), (431, 10), (432, 9)], DARK, z=80, sides=36)
    cut(hood, lathe('hollow', [(400, 8.2), (440, 8.2)], DARK, z=80, sides=36), block('open', (400, 440), (-3, 3), (86, 96), DARK, 0))
    post = lathe('post', [(70, 2), (77, 2), (77.6, 1.1), (84, 1.1)], DARK, axis='Z', at=423, sides=16)
    return [base, *ears, leaf, foot, hood, post]


def under():
    bow = strap('bow', [(-28, 0), (-24, -20, 10), (-8, -29, 12), (22, -29, 10), (34, -20, 7), (35, 8)], 13, 3, FRAME, bevel=1, curve=7)
    switch = slab('switch', [(27.6, 6, 1), (32.6, 6, 1), (32, -5, 2), (28.6, -5, 2)], -4.6, 4.6, DARK, 1.2, 2)
    return [bow, switch]


def action():
    body = lathe('bolt', [(56, 13), (57, 14.4), (124, 14.4), (125, 13.4)], BRIGHT, z=BORE, sides=40)
    stem = lathe('stem', [(-30, 4), (-12, 4)], BRIGHT, z=56, axis='Y', at=104, sides=20)
    knob = lathe('knob', [(-43, 4), (-42, 6), (-40, 7), (-31, 6.4), (-24, 4.4), (-22, 4)], BRIGHT, z=56, axis='Y', at=104, sides=28)
    tab = slab('tab', [(100, 58, 1), (114, 58, 1), (114, 62.6, 1), (100, 62.6, 1)], -29, -20, DARK, 0.8, 2)
    return [body, stem, knob, tab]


def trigger():
    return [slab('blade', [(12, 6, 2), (25, 6, 2), (27, -5, 6), (24, -15, 8), (28, -24, 2), (25.6, -25.4, 1), (19, -15, 8), (20, -5, 6), (13, 1, 4)], -3.4, 3.4, BRIGHT, 1.3, 2)]


def magazine():
    x, z = 110, -48
    drum = lathe('drum', [(-20, 60), (-19.4, 69), (-17, 72), (-16, 74), (-13, 74), (-12, 72.6), (12, 72.6), (13, 74), (16, 74), (17, 72), (19.4, 69), (20, 60)], TIN, axis='Y', at=x, z=z, sides=88, bevel=0.5)
    front = lathe('front', [(17, 63), (20.6, 63), (22, 61), (22, 48), (20.4, 46), (20.4, 28), (22.4, 26), (22.4, 15), (23.4, 13), (23.4, 0.5)], TIN, axis='Y', at=x, z=z, sides=72)
    back = lathe('back', [(-23, 0.5), (-23, 16), (-21, 18), (-21, 44), (-22, 46), (-22, 60), (-20.6, 62), (-17, 62)], TIN, axis='Y', at=x, z=z, sides=72)
    ribs = []
    for way in (-1, 1):
        for i in range(8):
            turn = math.tau * (i + 0.5) / 8
            c, s = math.cos(turn), math.sin(turn)
            line = [(x + c * a - s * b, z + s * a + c * b, 2) for a, b in ((27, -2.4), (45, -2.4), (45, 2.4), (27, 2.4))]
            ribs.append(slab('rib', line, *sorted((way * 19.6, way * 22)), TIN, 0.7, 2))
    hub = lathe('hub', [(22.6, 9), (25, 9), (26, 7.6), (26, 0.5)], BRIGHT, axis='Y', at=x, z=z, sides=32)
    key = slab('key', [(x - 3, z - 26, 3), (x + 3, z - 26, 3), (x + 3, z + 6, 3), (x - 3, z + 6, 3)], 23, 25, DARK, 0.7, 2)
    hinge = slab('hinge', [(x - 74, z - 9, 2), (x - 78, z - 7, 2), (x - 78, z + 7, 2), (x - 74, z + 9, 2)], -12, 12, DARK, 1, 2)
    neck = slab('neck', [(90, 24, 1), (90, 8), (84, -2, 3), (84, -14), (136, -14), (136, -2, 3), (130, 8), (130, 24, 1)], -16.4, 16.4, TIN, 1.6, 3)
    cut(neck, block('mouth', (94, 126), (-8, 8), (12, 30), DARK, 0))
    return [drum, front, back, *ribs, hub, key, hinge, neck]


made = {'body': [*stock(), *shell(), *jacket(), *sights(), *under()], 'action': action(), 'trigger': trigger(), 'mag': magazine(), 'rounds': [*pistol(109, 3, 23, BRASS, COPPER), *pistol(109, -3, 16, BRASS, COPPER)]}
marks = {
    'finger': (19 * MM, 0, -11 * MM), 'rightGrip': (-66 * MM, 0, -16 * MM), 'magazine': (110 * MM, 0, 0), 'leftGrip': (242 * MM, 0, 32 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (110 * MM, 0, 73 * MM), 'sights': (42 * MM, 0, 85 * MM), 'pull': (104 * MM, -56 * MM, 56 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 60 * MM, 'pull': 'R'}
work('ppsh', made, paints, marks, notes, {'trigger': (16 * MM, 0, 4 * MM)}, {'rounds': 0.6, 'action': 0.8}, {'trigger': ('body',), 'body': ('trigger',), 'action': (), 'mag': (), 'rounds': ('mag',)})
