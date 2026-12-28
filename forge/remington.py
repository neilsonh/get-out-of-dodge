import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, laminate, plain, polymer, steel
from shapes import MM, block, cut, lathe, loft, run, slab, strap
from smithy import work

BORE = 42
GLASS = 88
MUZZLE = 562

pack.clear()
left = etched('left', [('MODEL 700', 34, 45, 5), ('G 6241870', 34, 38, 4)], (-10, 34), (90, 54), 1, 18)
blued = steel('blued', (0.082, 0.081, 0.082), rough=0.27, wear=0.8, warm=(0.09, 0.082, 0.078), marks=(left,))
dark = steel('dark', (0.07, 0.069, 0.07), rough=0.34, wear=0.8)
tube = steel('tube', (0.076, 0.075, 0.076), rough=0.24, wear=0.55, soft=0.4)
bright = steel('bright', (0.42, 0.415, 0.405), bare=(0.58, 0.57, 0.55), rough=0.2, wear=0.5, warm=(0.3, 0.28, 0.25))
scope_ = enamel('scope', (0.036, 0.0362, 0.037), rough=0.38, wear=0.7)
wood = laminate('wood', (0.235, 0.096, 0.036), (0.092, 0.033, 0.0125), 13.0)
rubber = polymer('rubber', (0.045, 0.02, 0.014), rough=0.72, grain=0.5, wear=0.5)
lens = plain('lens', (0.012, 0.018, 0.04), 0.05, 0.0)
paints = [blued, dark, tube, bright, scope_, wood, rubber, lens]
BLUED, DARK, TUBE, BRIGHT, SCOPE, WOOD, RUBBER, LENS = (paint.material for paint in paints)


def crossed(start, end, tall, wide, taper):
    long, rise = end[0] - start[0], end[1] - start[1]
    for lean in (-1, 1):
        for i in range(-int(tall / 6), int(long / 6) + int(tall / 6) + 1):
            spans = [k / 24 for k in range(25) if 0 <= i * 6 + lean * (k / 24 - 0.5) * tall * 1.3 <= long]
            if len(spans) < 5:
                continue
            ends = [(i * 6 + lean * (k - 0.5) * tall * 1.3, (k - 0.5) * tall) for k in (spans[0], spans[-1])]
            (x, z), (far, top) = [(start[0] + along, start[1] + along * rise / long + up) for along, up in ends]
            yield [(x, z), (far, top), (far, top + 1), (x, z + 1)], wide + (262 - (x + far) / 2) * taper


def stock():
    rows = [(311.4, 18.6, 15.9, 16.9, 2.5), (310, 18.4, 16, 17, 2.5), (240, 14.6, 18.6, 19.6, 2.5), (150, 10.4, 20.6, 22.4, 2.7), (70, 7.4, 21.6, 24, 3), (0, 7, 21, 24, 2.9), (-30, 4, 19.4, 24, 2.6), (-56, -5, 17.8, 23.4, 2.3), (-82, -17, 17, 25, 2.2), (-104, -27, 17.4, 28.6, 2.2), (-122, -30, 17.6, 27, 2.2), (-150, -31, 18.4, 28, 2.3), (-190, -36, 20, 36, 2.4), (-240, -43, 21, 47, 2.6), (-308, -52, 21.6, 59, 2.9)]
    body = loft('stock', rows, WOOD, 44, 4)
    cut(body, block('well', (4, 90), (-10.6, 10.6), (-30, 70), DARK, 0))
    cut(body, lathe('bed', [(-46, 16.4), (150, 16.4), (152, 14), (340, 10.8)], DARK, z=BORE, sides=44))
    cheek = slab('cheek', [(-150, -8, 8), (-176, 3, 14), (-250, -4, 10), (-284, -14, 14), (-276, -34, 16), (-226, -36, 24), (-176, -24, 16)], 12, 25.4, WOOD, 5, 5)
    checks = []
    for panel in (((160, 8), (262, 10), 24, 17.6, 0.02), ((-128, -39), (-74, -20), 25, 15.5, 0)):
        checks += [slab('check', line, *sorted((way * wide, way * 34)), WOOD, 0) for way in (-1, 1) for line, wide in crossed(*panel)]
    cut(body, *checks)
    line = loft('line', [(-307.6, -52, 21.8, 59.2, 2.9), (-310, -52.2, 21.8, 59.2, 2.9)], BRIGHT, 48, 1)
    pad = loft('pad', [(-310, -52.2, 21.8, 59.2, 2.9), (-326, -53, 21.8, 59.4, 2.9), (-330, -53.4, 19.6, 56.8, 2.9)], RUBBER, 48, 1)
    cut(pad, *[slab('vent', [(-322, z, 2), (-314, z, 2), (-314, z + 5, 2), (-322, z + 5, 2)], -40, 40, RUBBER, 0) for z in range(-98, -6, 12)])
    tip = loft('tip', [(-0.1 + x, z, w, h, 2.5) for x, z, w, h in ((311, 18.4, 16.2, 17.2), (326, 21, 13.2, 14.6), (332, 24, 9.4, 11.4), (334, 25, 6, 8))], RUBBER, 48, 4)
    cut(tip, lathe('bed', [(300, 11.2), (340, 11.2)], DARK, z=BORE, sides=40))
    studs = [lathe('stud', [(z - 9, 3), (z - 7, 4), (z + 4, 4)], BRIGHT, axis='Z', at=x, sides=20) for x, z in ((290, -2), (-262, -96))]
    return [body, cheek, line, pad, tip, *studs]


def receiver():
    body = lathe('receiver', [(-46, 14), (-44, 16), (152, 16), (154, 15)], BLUED, z=BORE, sides=48)
    cut(body, lathe('tunnel', [(-60, 9.4), (150, 9.4)], DARK, z=BORE, sides=36))
    cut(body, slab('port', [(4, 41, 4), (92, 41, 4), (92, 70), (4, 70)], -30, 9.6, DARK, 0), slab('notch', [(-40, 34, 2), (-24, 34, 2), (-24, 60, 2), (-40, 60, 2)], -30, -4, DARK, 0))
    tang = slab('tang', [(-76, 21, 3), (-44, 28, 4), (-44, 40), (-58, 33, 6), (-76, 25, 3)], -7, 7, BLUED, 1.6, 2)
    ledge = slab('ledge', [(-50, 24, 3), (152, 24, 3), (152, 36), (-50, 36)], -13.4, 13.4, BLUED, 1.6, 2)
    cut(ledge, block('well', (2, 94), (-9.4, 9.4), (0, 60), DARK, 0))
    follower = slab('follower', [(4, 21), (92, 21), (92, 25, 1), (4, 25, 1)], -8.8, 8.8, BRIGHT, 1, 2)
    safety = slab('safety', [(-50, 38, 2), (-34, 36, 2), (-32, 41, 2), (-44, 46, 2), (-50, 45, 2)], -20, -15.4, DARK, 1.2, 2)
    release = slab('release', [(16, 22, 2), (22, 22, 2), (22, 34, 2), (16, 34, 2)], 12.6, 15.4, BRIGHT, 0.8, 2)
    lug = lathe('lug', [(152, 17), (153, 18), (157, 18), (158, 17)], BLUED, z=BORE, sides=50)
    pipe = lathe('barrel', [(156, 15), (166, 14.8), (230, 11.6), (400, 9.7), (MUZZLE - 2, 8.2), (MUZZLE, 6.8)], TUBE, z=BORE, sides=44)
    cut(pipe, lathe('bore', [(500, 3.9), (MUZZLE - 3, 3.9), (MUZZLE + 1, 5.4)], DARK, z=BORE, sides=26))
    return [body, tang, ledge, follower, safety, release, lug, pipe]


def guard():
    plate = slab('plate', [(-50, -20, 3), (-34, -18, 3), (104, -18, 3), (110, -14, 3), (104, -12, 1), (-34, -12, 1), (-50, -14, 2)], -8, 8, BLUED, 1.6, 2)
    cut(plate, slab('gap', [(-4, -30), (34, -30), (34, 0), (-4, 0)], -5, 5, DARK, 0))
    seam = [block('seam', (x, x + 1.2), (-10, 10), (-19, -17.2), DARK, 0) for x in (46, 96)]
    cut(plate, *seam)
    bow = strap('bow', [(-32, -16), (-28, -32, 9), (-10, -43, 11), (18, -43, 11), (36, -32, 9), (40, -16)], 11, 3, BLUED, bevel=1, curve=7)
    screws = [lathe('screw', [(-20, 3), (-19.4, 4.4), (-16, 4.4)], BRIGHT, axis='Z', at=x, sides=22) for x in (-42, 103)]
    latch = slab('latch', [(36, -17, 1), (44, -17, 1), (43, -24, 2), (38, -24, 2)], -3.6, 3.6, BLUED, 0.8, 2)
    return [plate, bow, *screws, latch]


def scope():
    pipe = lathe('scope', [(-102, 15.4), (-101, 17.6), (-94, 18.6), (-92, 17.8), (-90, 18.6), (-58, 18.6), (-48, 14), (-46, 12.7), (142, 12.7), (150, 13.4), (190, 21.4), (194, 22.4), (214, 22.8), (218, 21.8), (222, 22.8), (234, 22.8), (236, 21)], SCOPE, z=GLASS, sides=48)
    cut(pipe, lathe('front', [(224, 20.4), (240, 21)], DARK, z=GLASS, sides=44), lathe('back', [(-110, 16.6), (-94, 15.8)], DARK, z=GLASS, sides=48))
    glass = [lathe('glass', [(222, 21), (226, 19), (227, 10), (227.4, 1)], LENS, z=GLASS, sides=48), lathe('glass', [(-98.4, 1), (-98, 8), (-97, 14), (-93, 16.4)], LENS, z=GLASS, sides=40)]
    power = lathe('power', [(-56, 17.6), (-55, 18.6), (-47, 18.6), (-46, 17.6)], DARK, z=GLASS, sides=24)
    bead = lathe('bead', [(GLASS + 17, 2.4), (GLASS + 21, 2.4), (GLASS + 22, 1.6)], DARK, axis='Z', at=-51, sides=16)
    saddle = slab('saddle', [(34, GLASS - 14, 5), (66, GLASS - 14, 5), (66, GLASS + 14, 5), (34, GLASS + 14, 5)], -14, 14, SCOPE, 4, 4)
    knob = [(0, 9), (1, 10), (4, 10), (5, 9), (6, 9.6), (16, 9.6), (17, 8.4)]
    turrets = [lathe('top', [(GLASS + 12 + a, r) for a, r in knob], DARK, axis='Z', at=50, sides=24), lathe('side', [(-12 - a, r) for a, r in knob[::-1]], DARK, z=GLASS, axis='Y', at=50, sides=24)]
    mounts = []
    for x in (-24, 118):
        base = slab('base', [(x - 13, 55, 1), (x + 13, 55, 1), (x + 12, 62, 2), (x + 7, 72), (x - 7, 72), (x - 12, 62, 2)], -9, 9, BLUED, 1.2, 2)
        ring = lathe('ring', [(x - 9, 13), (x - 8, 16.4), (x + 8, 16.4), (x + 9, 13)], BLUED, z=GLASS, sides=44)
        ears = [slab('ear', [(x - 8, GLASS - 5, 1), (x + 8, GLASS - 5, 1), (x + 8, GLASS + 5, 1), (x - 8, GLASS + 5, 1)], *sorted((way * 14, way * 20)), BLUED, 1.2, 2) for way in (-1, 1)]
        cut(ears[0], block('split', (x - 12, x + 12), (-24, -12), (GLASS - 0.5, GLASS + 0.5), DARK, 0))
        heads = [lathe('head', [(GLASS + 4, 2.6), (GLASS + 7, 2.6), (GLASS + 7.6, 2)], BRIGHT, y=way * 17.4, axis='Z', at=x + k, sides=16) for way in (-1, 1) for k in (-4, 4)]
        mounts += [base, ring, *ears, *heads]
    return [pipe, *glass, power, bead, saddle, *turrets, *mounts]


def action():
    body = lathe('bolt', [(-48, 8.7), (100, 8.7), (101, 8)], BRIGHT, z=BORE, sides=40)
    shroud = lathe('shroud', [(-90, 5), (-88, 8), (-70, 11.6), (-50, 12.6), (-47, 11.6)], BLUED, z=BORE, sides=40)
    collar = lathe('collar', [(-47, 10.4), (-46, 11.4), (-26, 11.4), (-25, 10)], BRIGHT, z=BORE, sides=40)
    stem = run('stem', [(-6, 49, 3), (-18, 48, 7), (-38, 37, 8), (-57, 22, 1), (-53, 15.6, 1), (-33, 29, 8), (-16, 37, 6), (-6, 38, 3)], -43, -32, BRIGHT, 3, 3)
    knob = lathe('knob', [(-72, 1), (-71, 5), (-67, 8.8), (-62, 10), (-56, 8.8), (-51, 5.4)], BLUED, axis='Y', at=-37.5, z=16, sides=36)
    return [body, shroud, collar, stem, knob]


def trigger():
    return [slab('blade', [(4, -10, 3), (17, -10, 3), (20, -19, 6), (17, -29, 8), (21, -38, 2), (18.4, -39, 1), (12, -29, 8), (13, -19, 6), (5, -14, 4)], -4, 4, BRIGHT, 1.4, 2)]


made = {'body': [*stock(), *receiver(), *guard(), *scope()], 'action': action(), 'trigger': trigger()}
marks = {
    'finger': (13 * MM, 0, -26 * MM), 'rightGrip': (-74 * MM, 0, -22 * MM), 'leftGrip': (236 * MM, 0, -5 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (48 * MM, -12 * MM, 50 * MM), 'sights': (0, 0, GLASS * MM), 'pull': (-37 * MM, -66 * MM, 28 * MM),
}
notes = {'style': 'bolt', 'long': True, 'stroke': 92 * MM, 'pull': 'R'}
facts = {'poses': {'port': {'at': [-24, 100, 40], 'along': [0.8, -0.3, 0.4], 'across': [-0.4, 0, -0.9]}, 'pressed': {'at': [-22, 82, 46], 'along': [0.8, -0.3, 0.4], 'across': [-0.4, 0, -0.9]}}}
work('remington', made, paints, marks, notes, {'trigger': (10 * MM, 0, -12 * MM), 'action': (0, 0, BORE * MM)}, {'action': 0.9}, {'trigger': ('body',), 'body': ('trigger',), 'action': ()}, facts)
