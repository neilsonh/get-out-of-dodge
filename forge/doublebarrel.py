import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import etched, laminate, plain, steel
from shapes import MM, block, cut, lathe, loft, rivet, slab, strap
from smithy import work

BORE = 41
APART = 11.8
MUZZLE = 523
HINGE = (58, 4)

pack.clear()
left = etched('left', [('12 GA', 2, 24, 4.6), ('30418', 2, 16, 3.8)], (-20, -8), (72, 40), 1)
case = steel('case', (0.36, 0.35, 0.33), bare=(0.56, 0.55, 0.53), rough=0.3, wear=0.9, warm=(0.17, 0.16, 0.2), marks=(left,), grime=0.9)
dark = steel('dark', (0.075, 0.078, 0.09), rough=0.32, wear=1.0)
tube = steel('tube', (0.092, 0.08, 0.072), rough=0.27, wear=0.8, warm=(0.15, 0.09, 0.055), soft=0.4)
bright = steel('bright', (0.38, 0.375, 0.365), bare=(0.56, 0.55, 0.53), rough=0.25, wear=0.6, warm=(0.27, 0.25, 0.22))
wood = laminate('wood', (0.225, 0.084, 0.03), (0.085, 0.028, 0.011), 15.0)
horn = laminate('horn', (0.03, 0.024, 0.02), (0.016, 0.012, 0.01), 6.0)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
paints = [case, dark, tube, bright, wood, horn, brass]
CASE, DARK, METAL, BRIGHT, WOOD, HORN, BRASS = (paint.material for paint in paints)


def stock():
    rows = [(-10, 18, 16, 26, 3.6), (-14, 17, 18.4, 27, 3.4), (-32, 11, 18.4, 24, 2.8), (-54, 2, 17.2, 20, 2.4), (-84, -10, 16.6, 18.6, 2.2), (-112, -20, 16.8, 20, 2.2), (-150, -28, 17.8, 26, 2.3), (-200, -37, 19.4, 37, 2.5), (-250, -46, 20.8, 48, 2.7), (-318, -56, 21.8, 61, 2.9)]
    body = loft('stock', rows, WOOD, 48, 5)
    checks = []
    for way in (-1, 1):
        for i in range(11):
            x = -110 + i * 5
            checks.append(slab('check', [(x, -30), (x + 0.9, -30), (x + 22.9, 6), (x + 22, 6)], *sorted((way * 15.7, way * 24)), WOOD, 0))
            checks.append(slab('check', [(x + 22, -30), (x + 22.9, -30), (x + 0.9, 6), (x, 6)], *sorted((way * 15.7, way * 24)), WOOD, 0))
    cut(body, *checks)
    pad = loft('pad', [(-317, -56, 22, 61.2, 2.9), (-321, -56.4, 22, 61.2, 2.9), (-324.6, -56.8, 20.4, 59.4, 2.9)], HORN, 48, 1)
    cut(pad, *[block('line', (-328, -323.8), (-24, 24), (z, z + 1.2), HORN, 0) for z in range(-110, 0, 5)])
    screws = [lathe('screw', [(-326, 3), (-325.4, 4), (-321, 4)], BRIGHT, z=z, sides=20) for z in (-18, -94)]
    tang = slab('tang', [(-84, 7, 3), (-56, 20, 6), (-12, 43), (-12, 49), (-54, 26, 8), (-84, 11, 3)], -6, 6, CASE, 1.2, 2)
    under = slab('under', [(-76, -25, 3), (-40, -12, 4), (-16, -7), (-16, -11), (-40, -16, 4), (-76, -29, 3)], -6, 6, DARK, 1.2, 2)
    loop = strap('loop', [(-268, -100), (-276, -120, 7), (-246, -114, 7), (-254, -94)], 5, 3.6, DARK, bevel=1)
    return [body, pad, *screws, tang, under, loop]


def frame():
    body = slab('frame', [(-22, 48, 7), (-22, 22, 7), (-14, -3, 5), (6, -7, 4), (62, -8, 5), (72, -1, 5), (72, 14, 3), (62, 20, 2), (22, 21, 1), (22, 56, 3), (6, 58, 6), (-12, 54, 6)], -22, 22, CASE, 3.6, 4)
    cut(body, block('slot', (30, 90), (-6, 6), (4, 40), DARK, 0), block('gate', (-4, 40), (-4, 4), (-20, 2), DARK, 0))
    cut(body, *[slab('panel', [(-8, 4, 5), (54, 0, 5), (62, 12, 4), (14, 14, 5), (12, 42, 6), (-10, 42, 6)], *sorted((way * 21.5, way * 26)), CASE, 0) for way in (-1, 1)])
    balls = [lathe('ball', [(-13, 4), (-10, 9.6), (-3, 14.4), (6, 16.6), (21.6, 16.8), (22, 16)], CASE, y=way * 11, z=BORE, sides=44) for way in (-1, 1)]
    faces = [lathe('face', [(20, 13.4), (22.4, 13.4)], BRIGHT, y=way * APART, z=BORE, sides=36) for way in (-1, 1)]
    pins = [lathe('pin', [(21, 2.6), (22.8, 2.4)], DARK, y=way * APART, z=BORE, sides=16) for way in (-1, 1)]
    hinge = lathe('hinge', [(-22.8, 5), (-22.2, 6.2), (22.2, 6.2), (22.8, 5)], BRIGHT, z=HINGE[1], axis='Y', at=HINGE[0], sides=30)
    cut(hinge, *[block('slit', (HINGE[0] - 8, HINGE[0] + 8), sorted((way * 21.8, way * 26)), (HINGE[1] - 0.8, HINGE[1] + 0.8), DARK, 0) for way in (-1, 1)])
    screws = [rivet('screw', x, z, way, 21.4, 3.2, BRIGHT, 1) for way in (-1, 1) for x, z in ((-4, 34), (20, 6))]
    lever = slab('lever', [(-34, 43, 2), (-22, 49, 4), (0, 56, 4), (12, 57, 2), (12, 60.4, 2), (-2, 60.4, 4), (-24, 54, 5), (-38, 51, 3), (-40, 46, 3)], -5.4, 5.4, DARK, 1.6, 3)
    thumb = slab('thumb', [(-41, 45, 3), (-30, 45, 3), (-28, 53, 3), (-39, 53.6, 3)], -9, 9, DARK, 2, 3)
    cut(thumb, *[block('line', (x, x + 1.1), (-12, 12), (52.6, 58), DARK, 0) for x in (-38, -35.4, -32.8, -30.2)])
    post = lathe('post', [(55, 7), (60.8, 7), (61.8, 5.6)], DARK, axis='Z', at=4, sides=30)
    safe = slab('safe', [(-62, 23, 2), (-50, 30, 2), (-50, 36, 2), (-56, 33.4, 2), (-62, 29, 2)], -4.4, 4.4, BRIGHT, 1, 2)
    bow = strap('bow', [(-36, -14), (-33, -28, 9), (-16, -40, 12), (22, -41, 12), (42, -29, 9), (47, -7)], 11.4, 3, DARK, bevel=1, curve=7)
    rear = slab('rear', [(-15, -4, 3), (-4, -4, 3), (-1, -14, 6), (-4, -25, 8), (0, -34, 2), (-2.6, -35.4, 1), (-9, -25, 8), (-8, -14, 6), (-14, -9, 4)], -4.4, 0.4, BRIGHT, 1.3, 2)
    return [body, *balls, *faces, *pins, hinge, *screws, lever, thumb, post, safe, bow, rear]


def barrels():
    pipes = []
    for way in (-1, 1):
        pipe = lathe('barrel', [(23, 14.2), (24, 15), (62, 15), (110, 13), (200, 11.9), (500, 11.1), (MUZZLE - 1, 11.1), (MUZZLE, 10.4)], METAL, y=way * (APART - 0.6), z=BORE, sides=52)
        cut(pipe, lathe('bore', [(10, 11.4), (25, 11.4), (25.2, 10.5), (92, 10.3), (98, 9.4), (MUZZLE - 2, 9.2), (MUZZLE + 1, 10)], DARK, y=way * APART, z=BORE, sides=40))
        pipes.append(pipe)
    rib = slab('rib', [(24, 48), (24, 57.6), (60, 57), (200, 53.6), (520, 52.4), (520, 46)], -4.6, 4.6, METAL, 0.7, 2)
    cut(rib, slab('trough', [(20, 60), (20, 56.8), (60, 56.2), (200, 52.8), (530, 51.6), (530, 60)], -2.6, 2.6, METAL, 0))
    under = slab('under', [(80, 30), (520, 31), (520, 36), (80, 36)], -4, 4, METAL, 0.6, 2)
    bead = lathe('bead', [(50, 3), (55, 2.4), (60, 2.2), (62.4, 1.5), (63, 0.5)], BRASS, axis='Z', at=512, sides=20)
    lump = slab('lump', [(26, 32), (26, 13, 2), (44, 9, 3), (52, 13, 5), (64, 13, 5), (74, 20, 3), (84, 32)], -5.4, 5.4, BRIGHT, 1.2, 2)
    puller = slab('puller', [(22.8, 29, 2), (25.4, 29), (25.4, 53), (22.8, 53, 2)], -5.2, 5.2, BRIGHT, 0.5, 2)
    iron = slab('iron', [(66, 28), (66, 12, 4), (74, 6, 3), (84, 5, 2), (84, 28)], -17, 17, CASE, 2.4, 3)
    rows = [(80, 21, 17.4, 15, 3), (84, 20, 19.4, 17, 2.8), (110, 18, 21.4, 20, 2.7), (160, 17, 21.6, 21, 2.6), (210, 18.6, 20, 18.6, 2.6), (250, 22.4, 17.4, 14.4, 2.6), (272, 26, 14.4, 10, 2.5), (281, 29, 9, 5, 2.4)]
    hand = loft('hand', rows, WOOD, 44, 5)
    cut(hand, *[slab('check', [(x, 4 + k), (x + 1, 4 + k), (x + 21, 24 + k), (x + 20, 24 + k)] if lean else [(x + 20, 4 + k), (x + 21, 4 + k), (x + 1, 24 + k), (x, 24 + k)], *sorted((way * 19.6, way * 28)), WOOD, 0) for way in (-1, 1) for x in range(112, 190, 7) for lean in (0, 1) for k in (0,)])
    key = lathe('key', [(-4.6, 5), (-3, 6.4), (3, 6.4)], BRIGHT, axis='Z', at=150, sides=24)
    return [*pipes, rib, under, bead, lump, puller, iron, hand, key]


def trigger():
    return [slab('blade', [(12, -4, 3), (24, -4, 3), (28, -14, 6), (25, -25, 8), (29, -34, 2), (26.4, -35.4, 1), (20, -25, 8), (21, -14, 6), (13, -9, 4)], -0.4, 4.4, BRIGHT, 1.3, 2)]


made = {'body': [*stock(), *frame()], 'action': barrels(), 'trigger': trigger()}
marks = {
    'finger': (20 * MM, 0, -21 * MM), 'rightGrip': (-66 * MM, 0, -20 * MM), 'leftGrip': (168 * MM, 0, -4 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (10 * MM, 0, 44 * MM), 'sights': (24 * MM, 0, 64.4 * MM),
}
notes = {'style': 'break', 'long': True}
facts = {'poses': {'breech': {'at': [40, 58, -6], 'along': [-0.45, -0.2, 0.9], 'across': [0, 1, 0.1], 'rides': 'action'}, 'barrel': {'at': [8, -18, 168], 'along': [-0.55, 0.15, 0.85], 'across': [0.85, 0, 0.5], 'rides': 'action'}}}
work('coach', made, paints, marks, notes, {'trigger': (18 * MM, 0, -6 * MM), 'action': (HINGE[0] * MM, 0, HINGE[1] * MM)}, {}, {'trigger': ('body',), 'body': ('trigger',), 'action': ()}, facts)
