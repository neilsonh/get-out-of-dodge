import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from dial import fluted, hexed, lens
from paint import enamel, etched, plain, steel
from shapes import cut, lathe, slab
from smithy import work

pack.clear()
words = etched('words', [('3X', -36, 3, 6), ('No. 22094', -36, -5, 3.2)], (-60, -10), (-10, 12), 1)
shell = enamel('shell', (0.026, 0.0265, 0.028), rough=0.46, wear=0.9, marks=((*words, (0.62, 0.62, 0.6)),))
dark = enamel('dark', (0.017, 0.017, 0.0185), rough=0.44, wear=1.0)
bright = steel('bright', (0.14, 0.138, 0.134), rough=0.34, wear=0.9)
coated = plain('coated', (0.06, 0.09, 0.17), 0.03, 0.9)
hollow = plain('hollow', (0.004, 0.004, 0.005), 0.7, 0.0)
paints = [shell, dark, bright, coated, hollow]
SHELL, DARK, BRIGHT, COATED, HOLLOW = (paint.material for paint in paints)


def tube():
    skin = lathe('tube', [(-76, 15), (-75, 16.4), (-60, 16.4), (-58, 15.4), (-14, 15.4), (-12, 16.6), (-1, 16.6), (0, 15.4)], SHELL, sides=52, bevel=0.3)
    cut(skin, lathe('back', [(-90, 14), (-69, 12.8)], HOLLOW, sides=44), lathe('front', [(-8, 13.4), (10, 14.6)], HOLLOW, sides=44))
    grip = fluted('grip', [(-57, 15.6), (-56.4, 17.2, 1), (-46, 17.2, 1), (-45.4, 15.6)], DARK, 32, 0.9)
    eye = lathe('eye', [(-80, 14.8), (-79, 17), (-75, 17.6), (-74, 16.4), (-72.6, 16.4), (-71.6, 17.6), (-68, 17.6), (-67, 16.2)], DARK, sides=52)
    cut(eye, lathe('hole', [(-90, 14), (-60, 14)], HOLLOW, sides=44))
    return [skin, grip, eye]


def mount():
    band = lathe('band', [(-32, 17.4), (-31.2, 18.4), (-14.8, 18.4), (-14, 17.4)], DARK, sides=52)
    cut(band, lathe('hole', [(-50, 15.2), (0, 15.2)], HOLLOW, sides=44))
    post = slab('post', [(-31, -14), (-15, -14), (-12, -24, 3), (2, -26), (2, -31), (-31, -31)], -8.4, 8.4, SHELL, 1.1, 2)
    hinge = lathe('hinge', [(-15, 4.6), (15, 4.6)], BRIGHT, axis='Y', at=-7, z=-24, sides=20)
    clamp = slab('clamp', [(-31, -26, 1), (4, -26, 1), (4, -31.6, 1), (-31, -31.6, 1)], -12.6, 12.6, SHELL, 1, 2)
    jaws = [slab('jaw', [(-29, -30.6), (2, -30.6), (2, -38, 1), (-29, -38, 1)], *sorted((way * 10.4, way * 14)), SHELL, 0.9, 2) for way in (-1, 1)]
    lever = slab('lever', [(-26, -30, 2), (-20, -28, 2), (8, -31.4, 2), (8, -36, 2), (-20, -39, 3), (-26, -37, 2)], 14, 17.4, DARK, 0.9, 2)
    return [band, post, hinge, clamp, *jaws, lever, hexed(-22, -34, 1, 17.2, 4, BRIGHT, HOLLOW), *[hexed(x, -34, -1, 14, 3.8, BRIGHT, HOLLOW) for x in (-22, -5)]]


work('magnifier', {'body': [*tube(), *mount()], 'lens': [lens(-71, 13, -1, COATED), lens(-6, 13.6, 1, COATED)]}, paints, {}, {}, {}, {}, {'body': ('lens',), 'lens': ('body',)}, side=1024, samples=32)
