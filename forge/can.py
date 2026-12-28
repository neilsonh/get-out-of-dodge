import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, plain, steel
from shapes import block, cut, lathe, slab
from smithy import work

LONG, WIDE = 172, 17.6

pack.clear()
words = etched('words', [('CAL. 7.62', 58, 2.6, 4.4), ('SN 004176', 58, -4.6, 3.6)], (20, -10), (100, 12), 1)
other = etched('other', [('CAL. 7.62', 58, 2.6, 4.4), ('SN 004176', 58, -4.6, 3.6)], (20, -10), (100, 12), -1)
shell = enamel('shell', (0.027, 0.0265, 0.026), rough=0.52, wear=1.1, marks=((*words, (0.3, 0.29, 0.28)), (*other, (0.3, 0.29, 0.28))))
tip = steel('tip', (0.085, 0.078, 0.072), rough=0.38, wear=0.9, warm=(0.16, 0.1, 0.07))
hollow = plain('hollow', (0.004, 0.004, 0.005), 0.7, 0.0)
paints = [shell, tip, hollow]
SHELL, TIP, HOLLOW = (paint.material for paint in paints)


def around(count, radius, size, start, end, paint, off=0.0):
    return [lathe('flute', [(start, size), (end, size)], paint, y=math.cos((i + off) / count * math.tau) * radius, z=math.sin((i + off) / count * math.tau) * radius, sides=16) for i in range(count)]


def tube():
    skin = lathe('tube', [(26, WIDE - 1), (27, WIDE), (LONG - 14, WIDE), (LONG - 13, WIDE - 1)], SHELL, sides=64, bevel=0.3)
    collar = lathe('collar', [(0, 12.6), (1, 13.6), (6, 13.6), (7, 14.6), (22, 14.6), (26, WIDE - 0.6), (27.4, WIDE - 0.6)], TIP, sides=56, bevel=0.25)
    cut(collar, *around(10, 16.2, 2.6, 8, 21, TIP))
    bands = [lathe('band', [(x - 2.2, WIDE - 0.4), (x - 1.8, WIDE + 0.5), (x + 1.8, WIDE + 0.5), (x + 2.2, WIDE - 0.4)], SHELL, sides=64) for x in (34, LONG - 22)]
    cap = lathe('cap', [(LONG - 13.4, WIDE - 0.4), (LONG - 3, WIDE - 0.4), (LONG, WIDE - 3.4), (LONG, 9), (LONG - 1.4, 7.4)], TIP, sides=56, bevel=0.25)
    cut(cap, lathe('bore', [(LONG - 40, 4.4), (LONG - 4, 4.4), (LONG + 2, 7)], HOLLOW, sides=28), *around(6, WIDE + 0.6, 2.7, LONG - 9, LONG + 4, TIP, 0.5))
    return [skin, collar, *bands, cap]


work('can', {'body': tube()}, paints, {}, {}, {}, side=1024, samples=32)
