import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import laminate, plain, polymer, steel
from shapes import block, cut, lathe, loft, slab
from smithy import called, work

KIND = called()[0].stem

pack.clear()
nylon = polymer('nylon', (0.03, 0.03, 0.031), rough=0.5, grain=1.2, wear=1.2, dust=0.4)
wood = laminate('wood')
dark = steel('dark', (0.034, 0.034, 0.036), rough=0.36, wear=1.4)
bright = steel('bright', (0.2, 0.196, 0.188), rough=0.3, wear=0.8)
paints = [nylon, wood, dark, bright]
NYLON, WOOD, DARK, BRIGHT = (paint.material for paint in paints)


def clamp(paint, long, wide):
    seat = slab('seat', [(-long, 3, 1), (long, 3, 1), (long, -7, 2), (long - 5, -12, 3), (-long + 5, -12, 3), (-long, -7, 2)], -wide, wide, paint, 1.2, 2)
    jaws = [slab('jaw', [(-long + 1, 7, 1), (long - 1, 7, 1), (long - 1, -5, 2), (-long + 1, -5, 2)], *sorted((way * (wide - 2.4), way * (wide + 1.6))), DARK, 0.7, 2) for way in (-1, 1)]
    bolts = [lathe('bolt', [(wide + 1, 4.6), (wide + 3.6, 4.6), (wide + 4.4, 3.8), (wide + 4.4, 0.5)], BRIGHT, axis='Y', at=x, z=0.6, sides=6) for x in (-long * 0.52, long * 0.52)]
    return [seat, *jaws, *bolts]


def upright():
    rows = [(-9, 0, 13.4, 17), (-15, 0, 13, 16), (-24, 0, 13.6, 16.4), (-52, 0.6, 15, 18), (-82, 0.6, 14.4, 17.2), (-96, 0.4, 15.4, 18.4), (-101, 0.4, 15.4, 18.4), (-104.4, 0.4, 12.6, 15.6)]
    body = loft('grip', [(*row, 2.5) for row in rows], NYLON, 56, 6, across='Z')
    ribs = [loft('rib', [(z + 1.9, 0.5, wide - 0.6, wide + 2.4, 2.5), (z + 0.9, 0.5, wide + 0.9, wide + 3.9, 2.5), (z - 0.9, 0.5, wide + 0.9, wide + 3.9, 2.5), (z - 1.9, 0.5, wide - 0.6, wide + 2.4, 2.5)], NYLON, 56, 2, across='Z') for z, wide in ((-30, 13.9), (-38, 14.4), (-46, 14.8), (-54, 15), (-62, 14.9), (-70, 14.8), (-78, 14.5))]
    cap = lathe('cap', [(-107, 5), (-106.6, 6.4), (-103, 6.4)], DARK, axis='Z', at=0.4, sides=26)
    return [*clamp(NYLON, 23, 13), body, *ribs, cap]


def wooden():
    rows = [(-10, 2, 13.6, 18.4), (-16, 2.4, 13.4, 17), (-25, 3.6, 14.4, 18.6), (-34, 5, 14.2, 16.6), (-43, 6.6, 15.2, 18.8), (-53, 8.2, 14.8, 16.8), (-62, 9.8, 15.6, 19), (-72, 11.6, 15, 17), (-82, 13.4, 16, 19.6), (-96, 16, 17, 21.4), (-104, 17.4, 16.4, 20.6), (-108, 18, 13, 17)]
    body = loft('grip', [(*row, 2.4) for row in rows], WOOD, 56, 6, across='Z')
    ferrule = loft('ferrule', [(-8.6, 1.8, 13, 17.6, 2.5), (-9.4, 1.8, 15.2, 20, 2.5), (-15, 2.2, 15, 19, 2.5), (-15.8, 2.2, 12, 16, 2.5)], DARK, 56, 2, across='Z')
    screw = lathe('screw', [(-109.4, 0.5), (-109.4, 4.6), (-108.4, 5.4), (-106, 5.4)], BRIGHT, axis='Z', at=17.6, sides=24)
    cut(screw, block('slit', (11, 24), (-0.7, 0.7), (-112, -108.5), DARK, 0))
    return [*clamp(DARK, 21, 14), body, ferrule, screw]


work(KIND, {'body': {'upright': upright, 'wooden': wooden}[KIND]()}, paints, {}, {}, {}, side=1024, samples=32)
