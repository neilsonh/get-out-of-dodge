import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from dial import fluted
from paint import etched, plain, steel
from shapes import cut, lathe
from smithy import work

LONG, WIDE = 196, 17

pack.clear()
words = etched('words', [('PAT. MAR. 30 1909', 100, -1.6, 4.4)], (40, -8), (160, 10), 1)
blued = steel('blued', (0.044, 0.046, 0.053), rough=0.3, wear=1.0, soft=0.35, marks=(words,), warm=(0.13, 0.095, 0.065))
dark = steel('dark', (0.032, 0.032, 0.034), rough=0.4, wear=1.0)
bright = steel('bright', (0.2, 0.196, 0.188), rough=0.3, wear=0.8)
hollow = plain('hollow', (0.004, 0.004, 0.005), 0.7, 0.0)
paints = [blued, dark, bright, hollow]
BLUED, DARK, BRIGHT, HOLLOW = (paint.material for paint in paints)


def tube():
    skin = lathe('tube', [(18, WIDE - 0.8), (19, WIDE), (LONG - 9, WIDE), (LONG - 8, WIDE - 0.8)], BLUED, sides=60, bevel=0.3)
    collar = fluted('collar', [(0, 12), (0.8, 13.2, 1), (13, 13.2, 1), (14, 12.4), (16, 14), (18.6, WIDE - 0.5)], DARK, 28, 0.8)
    beads = [lathe('bead', [(x - 1.6, WIDE - 0.4), (x - 0.8, WIDE + 0.7), (x + 0.8, WIDE + 0.7), (x + 1.6, WIDE - 0.4)], BLUED, sides=60) for x in (24, 30, LONG - 20, LONG - 14)]
    cap = lathe('cap', [(LONG - 8.4, WIDE - 0.4), (LONG - 2.4, WIDE - 0.4), (LONG, WIDE - 2.6), (LONG, 8.4)], DARK, sides=56, bevel=0.25)
    cut(cap, lathe('bore', [(LONG - 40, 4.6), (LONG - 3, 4.6), (LONG + 2, 7.4)], HOLLOW, sides=28))
    cut(cap, *[lathe('pin', [(LONG - 3, 1.7), (LONG + 3, 1.7)], HOLLOW, y=math.cos(turn) * 11.6, z=math.sin(turn) * 11.6, sides=14) for turn in (0.6, 0.6 + math.pi)])
    screw = lathe('screw', [(-14, 1.6), (-12.6, 2.6), (-11, 2.6)], BRIGHT, axis='Y', at=7, sides=16)
    return [skin, collar, *beads, cap, screw]


work('hush', {'body': tube()}, paints, {}, {}, {}, side=1024, samples=32)
