import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from dial import fluted, lens
from paint import enamel, etched, plain, steel
from shapes import cut, lathe, slab
from smithy import work

pack.clear()
words = etched('words', [('4 x 81', -72, 3.4, 4.6), ('Nr. 41207', -72, -4.6, 3.4)], (-100, -10), (-40, 12), 1)
clicks = etched('clicks', [('1   2   3   4', 8, 14.6, 2.6)], (-8, 10), (24, 20), 1)
blued = steel('blued', (0.05, 0.052, 0.058), rough=0.3, wear=0.8, soft=0.35, marks=(words,))
dark = enamel('dark', (0.03, 0.03, 0.032), rough=0.4, wear=0.9, marks=((*clicks, (0.75, 0.75, 0.72)),))
bright = steel('bright', (0.3, 0.295, 0.285), bare=(0.52, 0.51, 0.49), rough=0.28, wear=0.7)
coated = plain('coated', (0.03, 0.026, 0.055), 0.03, 0.9)
hollow = plain('hollow', (0.004, 0.004, 0.005), 0.7, 0.0)
paints = [blued, dark, bright, coated, hollow]
BLUED, DARK, BRIGHT, COATED, HOLLOW = (paint.material for paint in paints)
TUBE = 12.7


def tube():
    skin = lathe('tube', [(-100, 15.6), (-99, 17.2), (-58, 17.2), (-52, 16), (-42, TUBE), (54, TUBE), (66, 16.4), (74, 17.6), (109, 17.6), (110, 16.4)], BLUED, sides=52, bevel=0.3)
    cut(skin, lathe('rear', [(-110, 14.4), (-94, 13.6)], HOLLOW, sides=44), lathe('fore', [(98, 14.6), (120, 15.6)], HOLLOW, sides=44))
    rubber = fluted('rim', [(-101, 16.6), (-100.6, 18.2, 1), (-90.6, 18.2, 1), (-90, 17.4)], DARK, 34, 0.7)
    cut(rubber, lathe('hole', [(-110, 14.4), (-80, 14.4)], HOLLOW, sides=44))
    bands = [lathe('band', [(x - 1.4, 16.8), (x - 0.9, 18), (x + 0.9, 18), (x + 1.4, 16.8)], BLUED, sides=52) for x in (-60, 77, 106)]
    for band in bands:
        cut(band, lathe('hole', [(-120, 14.7), (120, 14.7)], HOLLOW, sides=44))
    return [skin, rubber, *bands]


def turrets():
    saddle = lathe('saddle', [(-6, 13.2), (-4.6, 14.6), (20.6, 14.6), (22, 13.2)], BLUED, sides=52)
    made = [saddle]
    for axis, way in (('Z', 1), ('Y', -1)):
        def line(spots):
            return [(way * along, *rest) for along, *rest in spots][::way]
        made.append(lathe('neck', line([(10, 9.6), (17.6, 9.6), (18, 9)]), BLUED, axis=axis, at=8, sides=36))
        made.append(fluted('cap', line([(17.8, 10.2), (18.4, 11, 1), (24, 11, 1), (24.6, 10.2), (26, 9.8), (26.6, 8.6)]), DARK, 30, 0.8, axis, 8))
        made.append(lathe('coin', line([(26, 6.4), (27.6, 6.2), (28, 5.6)]), BRIGHT, axis=axis, at=8, sides=28))
        made[-1] = cut(made[-1], slab('slot', [(1, 27), (15, 27), (15, 31), (1, 31)], -0.7, 0.7, HOLLOW, 0) if axis == 'Z' else slab('slot', [(1, -0.7), (15, -0.7), (15, 0.7), (1, 0.7)], -31, -27, HOLLOW, 0))
    return made


def ring():
    band = lathe('band', [(-7.6, 15), (-7, 16), (7, 16), (7.6, 15)], DARK, sides=48)
    cut(band, lathe('hole', [(-12, TUBE), (12, TUBE)], DARK, sides=44))
    ears = [slab('ear', [(-6.6, -4.6, 1), (6.6, -4.6, 1), (6.6, 4.6, 1), (-6.6, 4.6, 1)], *sorted((way * 14, way * 19.6)), DARK, 0.7, 2) for way in (-1, 1)]
    for ear in ears:
        cut(ear, slab('split', [(-9, -0.4), (9, -0.4), (9, 0.4), (-9, 0.4)], -24, 24, HOLLOW, 0))
    screws = [lathe('screw', [(4.2, 2.6), (5.6, 2.6), (6.2, 2)], BRIGHT, axis='Z', at=x, y=way * 17, sides=16) for x in (-3.4, 3.4) for way in (-1, 1)]
    stem = slab('stem', [(-6.4, -13), (6.4, -13), (6.8, -22, 2), (10, -25), (10, -46), (-10, -46), (-10, -25), (-6.8, -22, 2)], -7.6, 7.6, DARK, 0.9, 2)
    foot = slab('foot', [(-11, -46), (11, -46), (11, -26, 1), (-11, -26, 1)], -10.6, 10.6, DARK, 1.2, 2)
    head = [(8.6, 5), (13, 5), (13.8, 4)]
    bolt = fluted('bolt', [(-15.8, 4.2), (-15.2, 5.4, 1), (-11.4, 5.4, 1), (-10.4, 4.6)], BRIGHT, 14, 0.6, 'Y', 0, z=-30)
    nut = lathe('nut', head, BRIGHT, axis='Y', at=0, z=-30, sides=6)
    return [band, *ears, *screws, stem, foot, bolt, nut]


made = {'body': [*tube(), *turrets()], 'ring': ring(), 'lens': [lens(-95.4, 13.8, -1, COATED), lens(99.6, 14.6, 1, COATED, 2.2)]}
work('glass', made, paints, {}, {}, {}, {}, {'body': ('lens',), 'ring': (), 'lens': ('body',)}, side=1024, samples=32)
