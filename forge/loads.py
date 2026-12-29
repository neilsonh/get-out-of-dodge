import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).parent))
from paint import plain, polymer
from rounds import pistol, rifle, twelve
from shapes import MM, block, cut, lathe, loft, slab
from smithy import called, work

GUN, KIND = called()[0].stem.split('-')
KHAKI, LEATHER = (0.115, 0.1, 0.07), (0.115, 0.05, 0.022)
source = (Path(__file__).parent / {'coach': 'doublebarrel.py'}.get(GUN, f'{GUN}.py')).read_text()
shop = {'__file__': __file__, '__name__': 'shop'}
exec(source[:source.find('\nmade = {')], shop)
for item in list(bpy.data.objects):
    bpy.data.objects.remove(item)
paints = shop['paints']
DARK, BRIGHT = shop['DARK'] if 'DARK' in shop else shop['INSIDE'], shop['BRIGHT']


def added(paint):
    paints.append(paint)
    return paint.material


def brass():
    return shop['BRASS'] if 'BRASS' in shop else added(plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0))


def copper():
    return shop['COPPER'] if 'COPPER' in shop else added(plain('copper', (0.55, 0.21, 0.1), 0.3, 1.0))


def red():
    return added(plain('red', (0.42, 0.022, 0.016), 0.42, 0.0))


def web():
    return added(polymer('web', KHAKI, rough=0.85, grain=2.2, wear=0.5, dust=0.6))


def leather():
    return added(polymer('leather', LEATHER, rough=0.6, grain=1.6, wear=0.8, dust=0.4))


def black():
    return added(polymer('black', (0.024, 0.024, 0.026), rough=0.55, grain=1.2, wear=0.7, dust=0.4))


def moved(items, x=0, y=0, z=0, stand=False):
    for item in items:
        item.data.transform(Matrix.Translation((x * MM, y * MM, z * MM)) @ (Matrix.Rotation(-math.pi / 2, 4, 'Y') if stand else Matrix.Identity(4)))
    return items


def sleeve(start, end, z, wide, paint):
    knurl = [spot for i in range(6) for spot in ((end - 24 + i * 3.4, wide + 1.4), (end - 23 + i * 3.4, wide + 0.3), (end - 21.6 + i * 3.4, wide + 0.3), (end - 20.6 + i * 3.4, wide + 1.4))]
    body = lathe('sleeve', [(start, wide - 1.6), (start + 1, wide + 1.8), (start + 14, wide + 1.8), (start + 15.4, wide), (end - 28, wide), (end - 27, wide + 1.4), *knurl, (end - 2, wide + 1.4), (end, wide - 1), (end + 2.4, wide * 0.5)], paint, z=z, sides=56)
    line = lathe('line', [(start + 17, wide + 0.05), (start + 17.6, wide + 0.7), (start + 20, wide + 0.7), (start + 20.6, wide + 0.05)], paint, z=z, sides=56)
    return [body, line]


def clamp(x, low, high, wide, paint, long=14):
    body = slab('clamp', [(x, low, 4), (x + long, low, 4), (x + long, high, 4), (x, high, 4)], -wide, wide, paint, 3.4, 4)
    bolts = [lathe('bolt', [(-wide - 1.4, 2.6), (-wide - 0.6, 3.6), (wide + 0.6, 3.6), (wide + 1.4, 2.6)], BRIGHT, z=(low + high) / 2, axis='Y', at=x + long / 2, sides=20)]
    return [body, *bolts]


def trench_long():
    return {'tube': [*sleeve(401, 562, 17, 12.4, shop['METAL']), *clamp(499, 2, 58, 13.4, DARK)]}


def spas12_long():
    return {'tube': [*sleeve(477, 604, 15, 15, shop['PIPE'])]}


def winchester_long():
    return {'tube': [*sleeve(438, 508, 22, 9.6, shop['METAL']), *clamp(448, 10, 55, 10.8, DARK, 10)]}


def boxed(top, low, back, front, wide, paint):
    body = slab('box', [(back, top), (back - 1, low, 3), (front - 1, low + 3, 3), (front, top)], -wide, wide, paint, 2.2, 3)
    ribs = [slab('rib', [(x, top - 12, 2), (x - 0.6, low + 9, 2), (x + 4.4, low + 9, 2), (x + 5, top - 12, 2)], *sorted((way * (wide - 0.6), way * (wide + 1.5))), paint, 0.9, 2) for x in (back + 14, back + 36, back + 58) for way in (-1, 1)]
    floor = slab('floor', [(back - 3, low + 1, 1), (front + 1, low + 4, 1), (front + 1, low - 1.6, 2), (back - 3, low - 5, 2)], -wide - 1.8, wide + 1.8, paint, 1.2, 2)
    brim = slab('brim', [(back - 2.4, top - 4, 1), (front + 2.4, top - 4, 1), (front + 2.4, top - 9, 2), (back - 2.4, top - 9, 2)], -wide - 1.6, wide + 1.6, paint, 1.2, 2)
    return {'box': [body, *ribs, floor, brim]}


def kar98_long():
    return boxed(-4, -62, 45, 128, 12.8, shop['BLUED'])


def remington_long():
    return boxed(-9, -66, 47, 130, 12.8, shop['BLUED'])


def row(count, x, y, z, pitch=22.6):
    metal, hull, hold = brass(), red(), black()
    made = [slab('plate', [(x - 13, z - 25, 4), (x + (count - 1) * pitch + 13, z - 25, 4), (x + (count - 1) * pitch + 13, z + 13, 4), (x - 13, z + 13, 4)], y, y + 4, hold, 1.4, 3)]
    for i in range(count):
        at = x + i * pitch
        made += moved(twelve(0, 0, 0, metal, hull), at, y + 13.4, z, True)
        made.append(lathe('cup', [(z - 21, 10.4), (z - 20, 12.2), (z + 4, 12.2), (z + 5, 10.6)], hold, axis='Z', at=at, y=y + 13.4, sides=36))
    made += [lathe('screw', [(y + 3, 3.4), (y + 5, 3.4), (y + 5.6, 2.6)], BRIGHT, z=z + 8.6, axis='Y', at=x + (i + 0.5) * pitch, sides=18) for i in (0, count - 2)]
    return made, twelve(0, 0, 0, metal, hull) + twelve(64, 0, 0, metal, hull)


def trench_quick():
    holder, pair = row(5, 28, 16.6, 28)
    return {'holder': holder, 'round': pair}


def spas12_quick():
    holder, pair = row(5, 46, 18.4, 33)
    return {'holder': holder, 'round': pair}


def winchester_quick():
    metal, tip, hide = brass(), copper(), leather()
    made = [slab('plate', [(20, -2, 4), (97, -2, 4), (97, 38, 4), (20, 38, 4)], 14.4, 17.8, hide, 1.2, 3)]
    for i in range(5):
        x = 28.5 + i * 14.6
        made += moved(rifle(0, 0, 0, metal, tip), x, 24.4, 24, True)
        made.append(lathe('loop', [(2, 6.4), (3, 7.6), (24, 7.6), (25, 6.4)], hide, axis='Z', at=x, y=24.4, sides=30))
    return {'holder': made, 'round': rifle(0, 0, 0, metal, tip) + rifle(71, 0, 0, metal, tip)}


def coach_quick():
    holder, _ = row(4, -8, 22.4, 24, 21.6)
    for item in _:
        bpy.data.objects.remove(item)
    metal, hull = shop['BRASS'], next(paint.material for paint in paints if paint.material.name.startswith('red'))
    pair = [item for way in (-1, 1) for item in twelve(0, way * 11.8, 0, metal, hull)]
    grip = [block('tie', (-14, -4), (-22.8, 22.8), (-3, 3), DARK, 1, 2), *[lathe('tie', [(-15, 10.6), (-14.4, 11.7), (-3.6, 11.7), (-3, 10.6)], DARK, y=way * 11.8, sides=36) for way in (-1, 1)]]
    return {'holder': holder, 'round': [*pair, *grip]}


def bands(spots, size, cloth):
    middle, wide, high, power = size
    return [loft('wrap', [(x, middle, wide + 0.4, high + 0.4, power), (x + 0.8, middle, wide + 1.8, high + 1.8, power), (x + long - 0.8, middle, wide + 1.8, high + 1.8, power), (x + long, middle, wide + 0.4, high + 0.4, power)], cloth, 56, 2) for x, long in spots]


def looped(x, y, z, count, cloth, metal, tip, pitch=11.6):
    made = []
    for i in range(count):
        level = z + (i - (count - 1) / 2) * pitch
        made += rifle(x, y, level, metal, tip)
        made += [lathe('loop', [(at, 6), (at + 0.8, 7.2), (at + 13.2, 7.2), (at + 14, 6)], cloth, y=y, z=level, sides=30) for at in (x - 27, x - 6)]
    return made


def kar98_quick():
    cloth, metal, tip = web(), brass(), copper()
    size = (14.6, 22, 23.4, 3)
    rail = slab('rail', [(103.4, -9.6, 1), (108, -9.6, 1), (108, 39, 1), (103.4, 39, 1)], 23.6, 36.6, BRIGHT, 0.6, 2)
    shots = [item for i in range(5) for item in rifle(142, 30.2, -5 + i * 9.9 + 0.2, metal, tip)]
    straps = [slab('hold', [(x, -13, 3), (x + 14, -13, 3), (x + 14, 41, 3), (x, 41, 3)], 21, 37.4, cloth, 2.4, 3) for x in (113, 137)]
    return {'holder': [*bands(((110, 58),), size, cloth), rail, *shots, *straps]}


def remington_quick():
    cloth, metal, tip = web(), brass(), copper()
    return {'holder': [*bands(((108, 56),), (9.6, 20.9, 22.7, 2.8), cloth), *looped(138, 29.6, 6, 4, cloth, metal, tip)]}


def garand_quick():
    cloth = web()
    clip = moved(shop['clip'](), 80, 33.4, -2)
    straps = [slab('hold', [(x, -13, 3), (x + 13, -13, 3), (x + 13, 40, 3), (x, 40, 3)], 21, 46.4, cloth, 3, 3) for x in (114, 136)]
    return {'holder': [*bands(((90, 76),), (13.6, 21.4, 22.6, 2.8), cloth), *clip, *straps]}


def python_quick():
    metal, tip = brass(), copper()
    spots = [(math.sin(i * math.pi / 3) * 12.4, math.cos(i * math.pi / 3) * 12.4) for i in range(6)]
    plate = lathe('plate', [(-11, 15), (-10, 18), (-3, 18), (-2, 17)], BRIGHT, sides=64)
    cut(plate, *[lathe('bite', [(-14, 2.8), (2, 2.8)], DARK, y=math.sin(i * math.pi / 3 + math.pi / 6) * 18.6, z=math.cos(i * math.pi / 3 + math.pi / 6) * 18.6, sides=20) for i in range(6)])
    knob = lathe('knob', [(-34, 7), (-33, 9.4), *[spot for i in range(5) for spot in ((-31 + i * 3.2, 10.4), (-30 + i * 3.2, 9.2), (-29 + i * 3.2, 9.2), (-28.2 + i * 3.2, 10.4))], (-13, 9.4), (-12, 7), (-10, 7)], DARK, sides=48)
    ring = lathe('ring', [(-12.6, 11.6), (-12, 12.6), (-10, 12.6)], shop['RED'], sides=48)
    return {'round': [plate, knob, ring, *[item for y, z in spots for item in pistol(11, y, z, metal, tip)]]}


def colt_quick():
    metal, tip, hide = brass(), shop['LEAD'], leather()
    cuff = moved([loft('cuff', [(98, 44, 13.4, 14.4, 2.6), (99, 44, 14.6, 15.6, 2.6), (149, 44, 14.6, 15.6, 2.6), (150, 44, 13.4, 14.4, 2.6)], hide, 56, 3)], y=-4)
    made = [*cuff]
    for i in range(5):
        x = 103.6 + i * 10.4
        made += moved(pistol(0, 0, 0, metal, tip), x, 15.8, 41, True)
        made.append(lathe('loop', [(31, 5), (31.8, 6.2), (47, 6.2), (47.8, 5)], hide, axis='Z', at=x, y=15.8, sides=26))
    return {'holder': made}


parts = globals()[f'{GUN}_{KIND}']()
work(f'{GUN}-{KIND}', parts, paints, {}, {}, {}, {'round': 0.7} if len(parts) > 1 else {}, {key: () for key in parts}, side=1024, samples=20)
