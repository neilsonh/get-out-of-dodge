import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from dial import fluted, hexed, lens, toothed
from paint import enamel, etched, plain, steel
from shapes import cut, lathe, loft, slab
from smithy import work

pack.clear()
words = etched('words', [('3 x 28', 14, 3.4, 5), ('No. 60318', 14, -4.4, 3.4)], (-20, -10), (50, 12), 1)
other = etched('other', [('100 - 600 m', 16, -0.6, 3.6)], (-20, -10), (50, 12), -1)
shell = enamel('shell', (0.024, 0.0245, 0.026), rough=0.5, wear=0.9, marks=((*words, (0.62, 0.62, 0.6)), (*other, (0.62, 0.62, 0.6))))
dark = enamel('dark', (0.017, 0.017, 0.0185), rough=0.44, wear=1.0)
bright = steel('bright', (0.14, 0.138, 0.134), rough=0.34, wear=0.9)
coated = plain('coated', (0.2, 0.07, 0.05), 0.03, 0.9)
rear = plain('rear', (0.05, 0.09, 0.14), 0.03, 0.9)
glow = plain('glow', (0.62, 0.05, 0.02), 0.25, 0.0)
hollow = plain('hollow', (0.004, 0.004, 0.005), 0.7, 0.0)
paints = [shell, dark, bright, coated, rear, glow, hollow]
SHELL, DARK, BRIGHT, COATED, REAR, GLOW, HOLLOW = (paint.material for paint in paints)


def house():
    rows = [(-52, 0, 15, 15, 2.2), (-50, 0, 16, 16, 2.2), (-34, 0, 16, 16, 2.2), (-26, -0.6, 17, 16.6, 3.2), (-20, -1, 17.6, 17.4, 4), (30, -1, 17.6, 17.4, 4), (38, 0, 18.4, 18.4, 2.8), (46, 0, 19.4, 19.4, 2.1), (72, 0, 19.4, 19.4, 2), (74, 0, 18.4, 18.4, 2)]
    body = loft('house', rows, SHELL, 56, 4)
    cut(body, lathe('back', [(-60, 13.6), (-44, 12.6)], HOLLOW, sides=44), lathe('front', [(60, 15.6), (80, 17.2)], HOLLOW, sides=44))
    for way in (-1, 1):
        cut(body, slab('panel', [(-16, 9, 3), (26, 9, 3), (30, 13, 3), (30, 13.6), (-20, 13.6), (-20, 13, 3)], *sorted((way * 16.6, way * 30)), SHELL, 0))
    strip = slab('strip', [(-14, 15.4), (36, 15.4), (34, 18.6, 1), (-12, 18.6, 1)], -3.4, 3.4, DARK, 0.7, 2)
    pipe = slab('pipe', [(-10, 18), (32, 18), (31, 19.8, 1), (-9, 19.8, 1)], -1.5, 1.5, GLOW, 0.5, 2)
    eye = lathe('eye', [(-58, 15), (-57, 16.8), (-53, 17.4), (-52, 16.2), (-50.4, 16.2), (-49.4, 17.6), (-46, 17.6), (-45, 16.4), (-43.4, 16.4), (-42.4, 17.6), (-38, 17.6), (-37, 16.4)], DARK, sides=52)
    cut(eye, lathe('hole', [(-64, 13.7), (-30, 13.7)], HOLLOW, sides=44))
    hoops = [lathe('hoop', [(x - 1.6, 18.6), (x - 1, 20.4), (x + 1, 20.4), (x + 1.6, 18.6)], SHELL, sides=52) for x in (49, 70)]
    for hoop in hoops:
        cut(hoop, lathe('hole', [(0, 17.6), (90, 17.6)], HOLLOW, sides=44))
    return [body, strip, pipe, eye, *hoops]


def dials():
    made = []
    for axis, way, at in (('Y', -1, 4), ('Z', 1, 42)):
        def line(spots):
            return [(way * along, *rest) for along, *rest in spots][::way]
        base = 14 if axis == 'Y' else 15
        made.append(lathe('neck', line([(base, 8.8), (base + 6, 8.8), (base + 6.4, 8.2)]), SHELL, axis=axis, at=at, sides=32))
        made.append(fluted('cap', line([(base + 6, 7.6), (base + 6.6, 8.4, 1), (base + 11.6, 8.4, 1), (base + 12.4, 7.4)]), DARK, 22, 0.7, axis, at))
    return made


def mount():
    neck = slab('neck', [(-22, -14), (34, -14), (31, -22, 4), (31, -27), (-20, -27), (-20, -22, 4)], -9, 9, SHELL, 1.2, 2)
    cut(neck, *[slab('window', [(x, -18.4, 2), (x + 15, -18.4, 2), (x + 13, -23.6, 2), (x + 2, -23.6, 2)], -20, 20, HOLLOW, 0) for x in (-13, 9)])
    clamp = slab('clamp', [(-22, -26, 1), (33, -26, 1), (33, -32.4, 1), (-22, -32.4, 1)], -12.6, 12.6, SHELL, 1, 2)
    jaws = [slab('jaw', [(-20, -31), (31, -31), (31, -38.6, 1), (-20, -38.6, 1)], *sorted((way * 10.4, way * 14)), SHELL, 0.9, 2) for way in (-1, 1)]
    knobs = [fluted('knob', [(12.6, 5), (13.6, 6.6, 1), (19.6, 6.6, 1), (20.4, 5.8)], DARK, 16, 0.8, 'Y', x, z=-34.4) for x in (-8, 19)]
    nuts = [hexed(x, -34.4, -1, 14, 4.2, BRIGHT, HOLLOW) for x in (-8, 19)]
    return [neck, clamp, *jaws, *knobs, *nuts]


made = {'body': [*house(), *dials(), *mount()], 'ring': [toothed(-45, 55, -32.2, DARK), slab('skirt', [(-45, -40), (55, -40), (55, -56), (-45, -56)], -9.4, 9.4, DARK, 0.8)], 'lens': [lens(-48, 13.6, -1, REAR), lens(62, 15.8, 1, COATED, 2.4)]}
work('prism', made, paints, {}, {}, {}, {}, {'body': ('lens',), 'ring': (), 'lens': ('body',)}, side=1024, samples=32)
