import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import plain, steel
from shapes import block, cut, lathe
from smithy import work

LONG = 118

pack.clear()
blued = steel('blued', (0.05, 0.051, 0.055), rough=0.32, wear=1.1, soft=0.35)
dark = steel('dark', (0.032, 0.032, 0.034), rough=0.4, wear=1.2)
hollow = plain('hollow', (0.004, 0.004, 0.005), 0.7, 0.0)
paints = [blued, dark, hollow]
BLUED, DARK, HOLLOW = (paint.material for paint in paints)


def tube():
    nut = lathe('nut', [(-16, 10.4), (-15, 11.6), (3, 11.6), (5, 10.6)], DARK, sides=48, bevel=0.2)
    cut(nut, *[block('flat', (-13, 1), (way * 10.6, way * 14) if way > 0 else (-14, -10.6), (-20, 20), DARK, 0) for way in (-1, 1)])
    pipe = lathe('pipe', [(4, 9.4), (LONG - 40, 8.6), (LONG - 38, 8.6)], BLUED, sides=48, bevel=0.15)
    cut(pipe, *[block('flute', (14, LONG - 48), (math.cos(turn) * 9.6 - 1.5, math.cos(turn) * 9.6 + 1.5), (math.sin(turn) * 9.6 - 1.5, math.sin(turn) * 9.6 + 1.5), BLUED, 0.6, 2) for turn in (i / 8 * math.tau for i in range(8))])
    brake = lathe('brake', [(LONG - 39, 8.8), (LONG - 37.6, 10.8), (LONG - 1.4, 10.8), (LONG, 9.4), (LONG, 4.6)], DARK, sides=48, bevel=0.2)
    cut(brake, lathe('bore', [(LONG - 32, 4.4), (LONG + 3, 4.4)], HOLLOW, sides=28))
    cut(brake, *[block('port', (x, x + 5.4), (-14, 14), (-3.6, 5.6), HOLLOW, 0) for x in (LONG - 30, LONG - 20, LONG - 10)])
    return [nut, pipe, brake]


work('barrel', {'body': tube()}, paints, {}, {}, {}, side=1024, samples=32)
