import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import plain, polymer, steel
from shapes import MM, block, bridge, cut, eased, lathe, loft, oval, place, slab
from sidearm import stack
from smithy import called, work

GUN, KIND = called()[0].stem.split('-')
MOUTH = {'ak47': 0, 'm4': -14, 'm16': -14, 'mp5': 0, 'uzi': -95, 'mp40': -25, 'stg44': -15, 'aug': -26, 'thompson': -14, 'mac10': -74, 'fal': -4, 'famas': -36, 'dragunov': 2, 'bar1918': -2}
CLOTH = {'ak47': (0.022, 0.022, 0.024), 'm4': (0.15, 0.155, 0.16), 'm16': (0.085, 0.095, 0.06), 'mp5': (0.022, 0.022, 0.024), 'uzi': (0.13, 0.12, 0.09), 'aug': (0.025, 0.025, 0.027)}
KHAKI = (0.115, 0.1, 0.07)



def bench():
    pack.clear()
    paints = [steel('bright', (0.36, 0.355, 0.34), bare=(0.55, 0.54, 0.52), rough=0.28, wear=0.8, warm=(0.25, 0.23, 0.2)), steel('dark', (0.07, 0.07, 0.072), rough=0.36, wear=1.2), plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0), plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)]
    bright, dark, brass, copper = (paint.material for paint in paints)
    box = slab('box', [(-16, 35), (-25, 0), (-41.6, -66), (-8.9, -66), (7.4, 0), (15, 31), (8, 35.6)], -5.9, 5.9, bright, 1.6, 3)
    cut(box, slab('mouth', [(-15.6, 25), (12, 21), (15, 42), (-16, 42)], -4.8, 4.8, dark, 0), *[lathe('hole', [(way * 5, 1.5), (way * 9, 1.5)], dark, z=-6 - i * 11, axis='Y', at=-9.6 - i * 2.75, sides=16) for i in range(5) for way in (-1, 1)])
    foot = slab('foot', [(-42, -65, 2), (-42, -70, 2), (-11, -70, 3), (4, -66, 2), (3, -64, 1)], -8.8, 8.8, dark, 1.4, 3)
    return {'made': {'mag': [box, foot], 'rounds': stack((-7.4, 3), (-1.4, 31), 0.25, 3, 5, brass, copper, long=0.94)}, 'paints': paints, 'TIN': bright, 'BRIGHT': bright, 'SHELL': dark, 'DARK': dark}


if GUN == 'p38':
    shop = bench()
else:
    source = (Path(__file__).parent / f'{GUN}.py').read_text()
    if (GUN, KIND) == ('m60', 'long'):
        source = source.replace('100 CARTRIDGES', '200 CARTRIDGES')
    shop = {'__file__': __file__, '__name__': 'shop'}
    exec(source[:min(at for at in (source.find('\nwork('), source.find('\nparts = {name: polish')) if at > 0)], shop)
made, paints = shop['made'], shop['paints']
TIN = next(shop[name] for name in ('TIN', 'FRAME', 'SHELL', 'SMOKE') if name in shop)
DARK = shop.get('DARK') or shop['INSIDE']
kept = {item.name for key in ('mag', 'rounds') for item in made[key]}
for item in list(bpy.data.objects):
    if item.name not in kept:
        bpy.data.objects.remove(item)


def edges(items, axis):
    spots = [vert.co[axis] / MM for item in items for vert in item.data.vertices]
    return min(spots), max(spots)


def bends(x, top, bend, start, end):
    def at(along, far):
        turn = max(0, min(along, end) - start) / bend
        back, down = x + bend - bend * math.cos(turn), top - min(along, start) - bend * math.sin(turn)
        rest = max(0, along - end)
        return back + rest * math.sin(turn) + far * math.cos(turn), down - rest * math.cos(turn) + far * math.sin(turn)
    return at


def swept(at, long, deep, half, ribs, paint, tall=1.2, wide=0.11, clear=(48, 14), bands=()):
    mesh, rings = bmesh.new(), []
    ways = sorted({-1, -0.94, -0.84, 0.84, 0.94, 1, *(rib + off for rib in ribs for off in (-wide - 0.05, -wide, wide, wide + 0.05))})
    steps = sorted({0, 4, 16, clear[0], clear[0] + 4, long - clear[1] - 4, long - clear[1], long, *(clear[0] + 4 + (long - sum(clear) - 8) * i / 26 for i in range(27)), *(band + off for band in bands for off in (-4, -2.6, 2.6, 4))})
    for along in steps:
        lift = clear[0] + 3 < along < long - clear[1] - 3
        ring = min((abs(along - band) for band in bands), default=99) < 3
        spots = []
        for face in (1, -1):
            for way in ways if face == 1 else ways[::-1]:
                raised = tall * (ring or lift and min(abs(way - rib) for rib in ribs) < wide + 0.01)
                x, z = at(along, way * deep)
                spots.append((x, face * (half + raised - (2.4 if abs(way) > 0.99 else 0.7 if abs(way) > 0.9 else 0)), z))
        rings.append(spots)
    bridge(mesh, rings)
    return place('magbody', mesh, paint)


def footed(at, long, deep, half, paint, thick=5):
    return slab('floor', [at(long - 1, -deep), at(long - 1, deep), at(long + thick, deep + 0.6), at(long + thick, -deep - 0.6)], -half, half, paint, 1.2, 2)


def mouth(body, x, z, wide=7.4):
    return cut(body, block('mouth', x, (-wide, wide), z, DARK, 0))


def drum(x, z, radius, start, end, paint, y=0):
    face = [(start, radius * 0.2), (start, radius * 0.34), (start - 1.6, radius * 0.37), (start - 1.6, radius * 0.8), (start, radius * 0.84), (start, radius - 3), (start + 2.6, radius)]
    back = [(end - 2.6, radius), (end, radius - 3), (end, radius * 0.84), (end + 1.6, radius * 0.8), (end + 1.6, radius * 0.37), (end, radius * 0.34), (end, radius * 0.2)]
    middle = (start + end) / 2
    seam = [(middle - 3, radius), (middle - 2, radius + 1.5), (middle + 2, radius + 1.5), (middle + 3, radius)]
    shell = lathe('drum', [*face, *seam, *back], paint, y=y, z=z, sides=88, bevel=0.4)
    ribs = []
    for i in range(10):
        turn = i / 10 * math.tau
        for low, high in ((start - 2.6, start - 1.4), (end + 1.4, end + 2.6)):
            rib = block('rib', (low, high), (radius * 0.42, radius * 0.76), (-1.7, 1.7), paint, 0.5, 2)
            rib.data.transform(Matrix.Translation((0, y * MM, z * MM)) @ Matrix.Rotation(turn, 4, 'X'))
            ribs.append(rib)
    hub = lathe('hub', [(start - 6, radius * 0.1), (start - 5.4, radius * 0.15), (start - 1, radius * 0.17), (end + 1, radius * 0.17), (end + 5.4, radius * 0.15), (end + 6, radius * 0.1)], DARK, y=y, z=z, sides=28)
    key = slab('key', [(-radius * 0.3, -3, 2.6), (radius * 0.3, -3, 2.6), (radius * 0.3, 3, 2.6), (-radius * 0.3, 3, 2.6)], end + 4, end + 8, DARK, 0.7, 2)
    key.data.transform(Matrix.Translation((0, y * MM, z * MM)) @ Matrix.Rotation(0.5, 4, 'X') @ Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Scale(-1, 4, (0, 1, 0)))
    key.data.flip_normals()
    return [shell, *ribs, hub, key]


def ak47():
    at = bends(121.5, 40, 330, 0, 205)
    body = mouth(swept(at, 296, 31, 12.5, (-0.56, -0.02, 0.5), TIN, 2.3, 0.1, (44, 12), (238,)), (94, 150), (32, 60), 9.6)
    strips = [slab('strip', [at(s, way * 30.6) for s in range(14, 295, 12)] + [at(s, way * 32.4) for s in range(290, 13, -12)], -wide, wide, TIN, 0.5) for way, wide in ((-1, 5), (1, 6.4))]
    lugs = [slab('lug', [at(0, 30), at(17, 30), at(17, 34.5), at(6, 35.5)], -6, 6, TIN, 0.7), slab('lug', [at(22, -30), at(40, -30), at(38, -36.5), at(24, -36.5)], -5, 5, TIN, 0.8)]
    return [body, *strips, *lugs, footed(at, 296, 34, 14.6, TIN, 6)]


def m4():
    rows = [(20, 103, 10.6, 22), (-22, 103, 10.6, 22), (-34, 103.4, 12.6, 22.6), (-56, 105, 20, 24), (-90, 109.6, 21.4, 24.6), (-130, 117.4, 21.4, 24.6), (-172, 128.4, 21.4, 24.6), (-176, 129.6, 20.4, 23.8)]
    body = mouth(loft('magbody', [(*row, 7) for row in rows], TIN, 64, 6, across='Z'), (84, 122), (12, 30), 7)
    ribs = [loft('rib', [(z + 2.4, x, 20, 24, 7), (z + 1.4, x, 22.4, 25.6, 7), (z - 1.4, x + 0.5, 22.4, 25.6, 7), (z - 2.4, x + 0.8, 20, 24, 7)], TIN, 64, 2, across='Z') for z, x in ((-72, 106.8), (-92, 110), (-112, 113.6), (-132, 117.8), (-152, 122.8))]
    foot = loft('foot', [(-174, 129, 21, 25, 7), (-175.4, 129.4, 23.2, 27.4, 7), (-182, 131, 23.2, 27.4, 7), (-183.6, 131.4, 21.6, 25.8, 7)], TIN, 64, 2, across='Z')
    return [body, *ribs, foot]


def m16():
    at = bends(103, 20, 300, 56, 236)
    body = mouth(swept(at, 262, 22, 10.6, (-0.6, 0, 0.6), TIN, 1.3, 0.09, (38, 14)), (84, 122), (12, 30), 7)
    return [body, footed(at, 262, 25, 12.4, TIN, 7)]


def mp5():
    neck = mouth(slab('neck', [(93, 42), (93, -30), (134, -30), (133, 42)], -10.2, 10.2, TIN, 2.4, 3), (98, 129), (33, 60), 7.8)
    collar = slab('collar', [(89, -6, 2), (138, -6, 2), (140, -26, 3), (87, -26, 3)], -15, 15, TIN, 2, 3)
    return [neck, collar, *drum(113, -76, 56, 88, 139, TIN)]


def uzi():
    at = bends(-1, 26, 9000, 0, 1)
    body = mouth(swept(at, 306, 15.8, 10, (-0.62, 0.62), TIN, 1.1, 0.2, (12, 8), (150, 160, 292)), (-14, 12), (16, 40))
    cut(body, *[lathe('hole', [(way * 6, 2), (way * 14, 2)], DARK, z=z, axis='Y', at=-1, sides=14) for z in range(-268, 10, 22) for way in (-1, 1)])
    return [body, footed(at, 306, 19, 13, TIN, 7)]


def mp40():
    at = bends(140.5, 30, 9000, 0, 1)
    body = mouth(swept(at, 302, 15.6, 10.4, (-0.55, 0, 0.55), TIN, 1.3, 0.12, (58, 12), (196, 206)), (128, 153), (20, 40), 6.6)
    cut(body, *[lathe('hole', [(-15, 1.8), (-6, 1.8)], DARK, z=z, axis='Y', at=145, sides=14) for z in (-56, -90, -124, -158, -192, -226)])
    return [body, footed(at, 302, 19.4, 12.6, TIN, 6)]


def stg44():
    at = bends(108, 26, 470, 48, 250)
    body = mouth(swept(at, 296, 22, 11, (-0.45, 0.1, 0.6), TIN, 1.4, 0.1, (52, 14), (170, 262)), (90, 126), (14, 40), 7.6)
    return [body, footed(at, 296, 25.4, 13.2, TIN, 6)]


def aug():
    at = bends(-128, 10, 420, 24, 220)
    smoke = shop['SMOKE']
    body = mouth(swept(at, 224, 22, 11.4, (-0.5, 0, 0.5), smoke, 1.2, 0.1, (42, 14), (100, 154)), (-146, -110), (-4, 24), 7.6)
    return [body, footed(at, 224, 25.4, 13.4, shop['BLACK'], 7)]


def thompson():
    neck = mouth(slab('neck', [(86, 24), (86, -30), (111, -30), (111, 24)], -9.4, 9.4, TIN, 1.8, 3), (89, 108), (14, 30), 6.6)
    saddle = slab('saddle', [(74, -16, 2), (123, -16, 2), (124, -34, 3), (73, -34, 3)], -27, 27, TIN, 2, 3)
    return [neck, saddle, *drum(98, -96, 77, 72, 125, TIN)]


def glock():
    ends = [(-26, 23), (-31, 2), (-90, -200), (-60, -208), (-8, 0), (-3, 20), (-10, 23)]
    box = cut(slab('box', ends, -10, 10, TIN, 2.2, 3), slab('mouth', [(-24, 12), (-6, 9), (-2, 30), (-25, 30)], -5.6, 5.6, DARK, 0))
    cut(box, *[lathe('hole', [(-14, 1.6), (-9, 1.6)], shop['WHITE'], z=-24 - i * 14.6, axis='Y', at=-36 - i * 4.26, sides=18) for i in range(12)])
    ribs = [slab('rib', [(-61.4 - i * 3.5, -110 - i * 12, 1), (-29.6 - i * 3.5, -118 - i * 12, 1), (-30.6 - i * 3.5, -121.4 - i * 12, 1), (-62.4 - i * 3.5, -113.4 - i * 12, 1)], -10.9, 10.9, TIN, 0.6, 2) for i in range(6)]
    return [box, *ribs, slab('foot', [(-95, -196, 2), (-98, -209, 2), (-53, -221, 2), (-50, -207, 2)], -13.5, 13.5, TIN, 2.2, 3)]


def luger():
    bright = shop['BRIGHT']
    box = cut(slab('box', [(-36, 28), (-46, 0), (-86, -104), (-52, -112), (-14, -4), (-4, 24), (-12, 30)], -7.6, 7.6, bright, 1.8, 3), slab('mouth', [(-30, 16), (-10, 10), (-2, 40), (-30, 40)], -5.4, 5.4, DARK, 0))
    neck = slab('neck', [(-94, -101, 3), (-42, -114, 3), (-46, -134, 3), (-98, -122, 3)], -13, 13, bright, 2, 3)
    return [box, neck, *drum(-74, -152, 42, -98, -50, bright, y=16)]


def sten():
    bore, well = shop['BORE'], shop['WELL']
    ways = [(well - 16, bore - 10.4, 2.4), (well + 16, bore - 10.4, 2.4), (well + 16, bore + 10.4, 2.4), (well - 16, bore + 10.4, 2.4)]
    box = cut(slab('box', ways, 20, 306, TIN, 0.6, 2), block('mouth', (well - 13, well + 13), (10, 28), (bore - 7, bore + 7), DARK, 0))
    beads = [slab('bead', [(x, z - 0.8), (x + 3.6, z - 0.8), (x + 3.6, z + 0.8), (x, z + 0.8)], 66, 296, TIN, 0.6, 2) for x in (well - 9, well + 4) for z in (bore - 10.6, bore + 10.6)]
    bands = [slab('band', [(x, z + (0.9 if z > bore else -0.9), 2.4) if x in (well - 16, well + 16) else (x, z) for x, z, _ in ways], y, y + 6, TIN, 0.6, 2) for y in (188, 200)]
    cut(box, *[lathe('hole', [(bore + 8, 1.9), (bore + 14, 1.9)], DARK, axis='Z', at=well - 0.6, y=y, sides=16) for y in range(76, 300, 20)])
    foot = slab('foot', [(well - 19, bore - 12.6, 2), (well + 19, bore - 12.6, 2), (well + 19, bore + 12.6, 2), (well - 19, bore + 12.6, 2)], 305, 312, TIN, 1.4, 3)
    return [box, *beads, *bands, foot]


def own(*names):
    return [item for item in made['mag'] if item.name.split('.')[0] in names]


def stick(rear, front, slope, far, wide, paint, brim, holes=0, pitch=14, first=(-20, -36), throat=((-23, 12), (-4, 9), (0, 30), (-24, 30))):
    low = (rear[0] - slope * far, rear[1] - far), (front[0] - slope * far, front[1] - far)
    box = cut(slab('box', [*brim[:2], (*low[0],), (*low[1],), *brim[2:]], -wide, wide, paint, 1.8, 3), slab('mouth', [*throat], -wide * 0.68, wide * 0.68, DARK, 0))
    cut(box, *[lathe('hole', [(way * (wide - 1), 1.6), (way * (wide + 3), 1.6)], DARK, z=first[0] - i * pitch, axis='Y', at=first[1] - i * pitch * slope, sides=16) for i in range(holes) for way in (-1, 1)])
    ribs = [slab('rib', [(rear[0] + 3 - slope * down, rear[1] - 6 - down, 1), (front[0] - 3 - slope * down, front[1] - 6 - down, 1), (front[0] - 3 - slope * (down + 3.4), front[1] - 9.4 - down, 1), (rear[0] + 3 - slope * (down + 3.4), rear[1] - 9.4 - down, 1)], -wide - 0.9, wide + 0.9, paint, 0.6, 2) for down in range(8, int(far) - 14, 13)]
    (ax, az), (bx, bz) = low
    foot = slab('foot', [(ax - 6, az + 4, 2), (ax - 8, az - 6, 3), (bx + 3, bz - 8, 3), (bx + 5, bz + 2, 2)], -wide - 2.8, wide + 2.8, DARK, 1.8, 3)
    return [box, *ribs, foot]


def grown(skip, x, z, wide, deep, drop):
    items = [item for item in made['mag'] if item.name.split('.')[0] not in skip]
    for item in items:
        item.data.transform(Matrix.Translation((x * MM, 0, (z - drop) * MM)) @ Matrix.Diagonal((wide, deep, wide, 1)) @ Matrix.Translation((-x * MM, 0, -z * MM)))
    return items


def m1911():
    return stick((-57, -98), (-27, -104), 0.2755, 82, 6.7, TIN if 'TIN' in shop else shop['BRIGHT'], [(-24.6, 23), (-30, 0), (-6, -2), (-0.4, 21), (-8, 23.6)], 12, 14, (-14, -20.6))


def p38():
    return stick((-41.6, -66), (-8.9, -66), 0.25, 72, 5.9, TIN, [(-16, 35), (-25, 0), (7.4, 0), (15, 31), (8, 35.6)], 11, 11, (-6, -9.6), ((-15.6, 25), (12, 21), (15, 42), (-16, 42)))


def beretta():
    return stick((-62, -122), (-30, -128), 0.258, 74, 8.5, shop['SHELL'], [(-25, 24), (-30, 2), (-6, 0), (-1, 21), (-9, 24)], 12, 15, (-20, -34.4))


def eagle():
    return stick((-58, -104), (-20, -110), 0.245, 66, 10, DARK, [(-28, 25), (-32, 2), (-1, 0), (4, 23), (-6, 25)])


def mac10():
    box = cut(slab('box', [(-16, 30), (-16, -276), (17, -276), (17, 30)], -10.4, 10.4, TIN, 2.4, 4), slab('mouth', [(-13, 40), (14, 40), (14, 20), (-13, 20)], -7.4, 7.4, DARK, 0))
    beads = [slab('bead', [(x, top, 1.4), (x + 3.4, top, 1.4), (x + 3.4, low, 1.4), (x, low, 1.4)], *sorted((way * 9.8, way * 11.2)), TIN, 0.7, 2) for x in (-8, 5.4) for top, low in ((10, -200), (-222, -266)) for way in (-1, 1)]
    for way in (-1, 1):
        cut(box, *[lathe('hole', [(way * 7, 2), (way * 13, 2)], DARK, z=z, axis='Y', at=0.4, sides=16) for z in range(-258, 0, 24)])
    band = slab('band', [(-17.6, -205, 1), (18.6, -205, 1), (18.6, -217, 1), (-17.6, -217, 1)], -12, 12, TIN, 1, 2)
    foot = slab('foot', [(-21, -275, 1), (22, -275, 1), (23, -285, 2), (-22, -285, 2)], -13.6, 13.6, TIN, 1.6, 3)
    return [box, *beads, band, foot]


def ppsh():
    return [*own('neck'), *grown(('neck',), 110, -48, 1.2, 1.1, 14)]


def aa12():
    x, z = shop['DRUM']
    return [*own('neck', 'skirt'), *grown(('neck', 'skirt'), x, z, 1.22, 1.12, 17)]


def rpk():
    return [*own('neck', 'lug'), *grown(('neck', 'lug'), 133, -74, 1.18, 1.06, 14)]


def p90():
    back, front, smoke = shop['BACK'], shop['FRONT'], shop['SMOKE']
    hump = slab('hump', [(back + 1, 87, 3), (-52, 87, 3), (-74, 111, 9), (back + 3, 111, 12)], -21, 21, smoke, 2.6, 3, 7)
    cut(hump, slab('hollow', [(back + 48, 93), (-80, 93), (-92, 120), (back + 48, 120)], -17.6, 17.6, smoke, 0))
    spans = [slab('span', [(x, 107), (x + 4, 107), (x + 4, 111, 1), (x, 111, 1)], -19.4, 19.4, smoke, 0.7, 2) for x in (-190, -158, -126)]
    lid = slab('lid', [(back + 46, 104), (-84, 104), (-88, 108.6), (back + 46, 108.6)], -18.4, 18.4, shop['AMBER'], 0.4)
    band = slab('band', [(back + 40, 86.4), (back + 46, 86.4), (back + 46, 112, 1), (back + 40, 112, 1)], -21.8, 21.8, shop['DARK'], 0.8, 2)
    return [*own('tray', 'drum', 'side', 'end', 'span'), hump, *spans, lid, band]


def fal():
    at = bends(126, 40, 700, 44, 216)
    body = mouth(swept(at, 216, 37.4, 12.6, (-0.52, 0, 0.52), TIN, 1.7, 0.08, (44, 14), (152, 200)), (93, 158), (32, 50), 9.4)
    return [body, footed(at, 216, 40.4, 14.6, TIN, 6)]


def famas():
    well = shop['WELL']
    at = bends(well, 10, 420, 40, 226)
    body = mouth(swept(at, 226, 28.8, 10.8, (-0.5, 0, 0.5), TIN, 1.4, 0.09, (46, 14), (150, 206)), (well - 24, well + 24), (0, 20), 7.4)
    return [body, footed(at, 226, 31.8, 12.8, TIN, 6)]


def dragunov():
    at = bends(126, 38, 330, 30, 176)
    body = mouth(swept(at, 176, 36.8, 12.6, (-0.5, 0, 0.5), TIN, 1.9, 0.1, (42, 14), (104, 160)), (94, 159), (30, 50), 9.4)
    return [body, footed(at, 176, 39.8, 14.6, TIN, 6)]


def barrett():
    shell = shop['SHELL']
    box = slab('box', [(90, 34), (88, -196, 2), (172, -196, 2), (172, 34)], -13.6, 13.6, shell, 2.4, 3)
    cut(box, block('mouth', (94, 168), (-10, 10), (22, 50), DARK, 0))
    ribs = [slab('rib', [(x, top, 2.4), (x - 1, low, 2.4), (x + 5, low, 2.4), (x + 6, top, 2.4)], *sorted((way * 12.8, way * 15)), shell, 1, 2) for x in (102, 122, 142, 158) for top, low in ((-4, -84), (-108, -186)) for way in (-1, 1)]
    for way in (-1, 1):
        cut(box, *[lathe('hole', [(way * 8, 2.4), (way * 20, 2.4)], DARK, z=z, axis='Y', at=117, sides=14) for z in (-22, -46, -70, -126, -150, -174)])
    band = slab('band', [(86.6, -90, 1), (173.6, -90, 1), (173.6, -102, 1), (86.6, -102, 1)], -15.6, 15.6, DARK, 1, 2)
    floor = slab('floor', [(85, -195, 1), (175, -195, 1), (177, -203, 2), (83, -203, 2)], -16, 16, shell, 1.4, 2)
    return [box, *ribs, band, floor, *own('follower')]


def bar1918():
    body = cut(slab('magbody', [(89, 34), (89, -206), (141, -206), (141, 34)], -11.8, 11.8, DARK, 2.6, 4), block('mouth', (92, 138), (-8, 8), (24, 44), shop['FRAME'], 0))
    ribs = [slab('rib', [(x, top, 1.8), (x + 4.4, top, 1.8), (x + 4.4, low, 1.8), (x, low, 1.8)], *sorted((way * 11.2, way * 13)), DARK, 0.8, 2) for x in (97, 112.8, 128.6) for top, low in ((-20, -94), (-116, -196)) for way in (-1, 1)]
    band = slab('band', [(87.6, -101, 1), (142.4, -101, 1), (142.4, -109, 1), (87.6, -109, 1)], -13.2, 13.2, DARK, 0.9, 2)
    floor = slab('floor', [(86.4, -205, 1), (143.6, -205, 1), (143.6, -211, 1), (86.4, -211, 1)], -13.4, 13.4, DARK, 1, 2)
    return [body, *ribs, band, floor]


def hung(x, y, z, *sizes):
    for item in made['mag']:
        item.data.transform(Matrix.Translation((x * MM, y * MM, z * MM)) @ Matrix.Diagonal((*sizes, 1)) @ Matrix.Translation((-x * MM, -y * MM, -z * MM)))
    return made['mag']


def mg42():
    return hung(109, 22, 58, 1.1, 1.3, 1.3)


def m60():
    return hung(108, 27, 21, 1.06, 1.22, 1.45)


def hull(spots):
    chain = []
    for line in (sorted(set(spots)), sorted(set(spots), reverse=True)):
        side = []
        for spot in line:
            while len(side) > 1 and (side[-1][0] - side[-2][0]) * (spot[1] - side[-2][1]) - (side[-1][1] - side[-2][1]) * (spot[0] - side[-2][0]) <= 0:
                side.pop()
            side.append(spot)
        chain += side[:-1]
    return chain


def wrapped(items, z, grow, count=72):
    spots = []
    for item in items:
        mesh = bmesh.new()
        mesh.from_mesh(item.data)
        found = bmesh.ops.bisect_plane(mesh, geom=[*mesh.verts, *mesh.edges, *mesh.faces], plane_co=(0, 0, z * MM), plane_no=(0, 0, 1))['geom_cut']
        spots += [(round(vert.co.x / MM, 3), round(vert.co.y / MM, 3)) for vert in found if isinstance(vert, bmesh.types.BMVert)]
        mesh.free()
    line = hull([(x + grow * math.cos(turn), y + grow * math.sin(turn)) for x, y in hull(spots) for turn in (i / 12 * math.tau for i in range(12))])
    middle = [sum(spot[k] for spot in line) / len(line) for k in (0, 1)]
    ring = []
    for i in range(count):
        way = math.cos(i / count * math.tau), math.sin(i / count * math.tau)
        best = 0
        for (ax, ay), (bx, by) in zip(line, line[1:] + line[:1]):
            ex, ey = bx - ax, by - ay
            under = way[0] * ey - way[1] * ex
            if abs(under) < 1e-9:
                continue
            far = ((ax - middle[0]) * ey - (ay - middle[1]) * ex) / under
            share = ((ax - middle[0]) * way[1] - (ay - middle[1]) * way[0]) / under
            if far > best and -1e-6 <= share <= 1 + 1e-6:
                best = far
        ring.append((middle[0] + way[0] * best, middle[1] + way[1] * best, z))
    return ring


def paired():
    first = made['mag']
    low, _ = edges(first, 2)
    left, right = edges(first, 1)
    beside, middle = right - left - 1.2, (MOUTH[GUN] - 5 + low) / 2
    turn = Matrix.Translation((0, beside / 2 * MM, middle * MM)) @ Matrix.Rotation(math.pi, 4, 'X') @ Matrix.Translation((0, -beside / 2 * MM, -middle * MM))

    def flipped(items):
        again = []
        for item in items:
            other = item.copy()
            other.data = item.data.copy()
            other.data.transform(turn)
            bpy.context.scene.collection.objects.link(other)
            again.append(other)
        return again

    second = flipped(first)
    cloth = polymer('cloth', CLOTH.get(GUN, KHAKI), rough=0.62, grain=1.3, wear=0.7, dust=0.5)
    paints.append(cloth)
    strips = []
    high = min(MOUTH[GUN] - 8, 2 * middle - low - 8)
    reach = (2 * middle - high, high)
    centre, wide = middle, min(15, (reach[1] - reach[0]) / 7)
    for off, grow, lean in ((-1.55, 0.7, 0.02), (0, 1.15, -0.035), (1.5, 0.85, 0.028)):
        mesh = bmesh.new()
        rows = [(-1, grow - 0.5), (-0.95, grow), (-0.3, grow + 0.12), (0.4, grow), (0.95, grow + 0.1), (1, grow - 0.4)]
        rings = [wrapped([*first, *second], centre + (off + way) * wide, size) for way, size in rows]
        level = sum(spot[0] for spot in rings[0]) / len(rings[0])
        bridge(mesh, [[(x, y, z + (x - level) * lean) for x, y, z in ring] for ring in rings])
        strips.append(place('tape', mesh, cloth.material))
    return {'mag': [*first, *second, *strips], 'rounds': made['rounds'], 'spare': flipped(made['rounds'])}, {'turn': (0, beside / 2 * MM, middle * MM)}


def flared(middle, along, side, long, wide, paint, deep=9):
    along, side, middle = Vector(along).normalized(), Vector(side), Vector(middle)
    out = side.cross(along).normalized()
    mesh, rings = bmesh.new(), []
    for far, grow in ((-deep, 0.4), (-deep + 0.8, 1.6), (0, 2.2), (4, 4), (9, 7.4), (10.4, 7.6), (11, 6.8), (10.4, 5.8), (6, 2.6), (1, 0.5), (-deep, 0.4)):
        rings.append([tuple(middle + out * far + along * x + side * y) for x, y in oval(long + grow, wide + grow, wide + grow, 5, 72)])
    bridge(mesh, rings, caps=False)
    bmesh.ops.remove_doubles(mesh, verts=mesh.verts, dist=0.001)
    return place('flare', mesh, paint)


def padded(a, b, wide, thick, paint):
    (ax, az), (bx, bz) = a, b
    way = Vector((bx - ax, bz - az)).normalized()
    down = Vector((way.y, -way.x))
    at = lambda spot, far, off=0: tuple(Vector(spot) + down * far + way * off)
    pad = slab('pad', [(*at(a, -1, 0.6), 1), (*at(a, thick, 1.6), 4), (*at(b, thick, -1.6), 4), (*at(b, -1, -0.6), 1)], -wide, wide, paint, 2, 3, 6)
    return cut(pad, *[slab('line', [at(a, far, -4), at(b, far, 4), at(b, far + 1.3, 4), at(a, far + 1.3, -4)], *sorted((face * (wide - 0.9), face * 30)), DARK, 0) for far in (2.6, 5.4, 8.2) if far < thick - 1.6 for face in (-1, 1)])


def looped(x, y, z, reach, paint, wide=17, half=11, down=False):
    line = [(half, -7), (half, 2), (half * 0.96, reach * 0.55), (half * 0.55, reach * 0.93), (0, reach), (-half * 0.55, reach * 0.93), (-half * 0.96, reach * 0.55), (-half, 2), (-half, -7)]
    spots = [Vector(spot) for spot in line]
    dense = []
    for i in range(len(spots) - 1):
        before, a, b, after = spots[max(0, i - 1)], spots[i], spots[i + 1], spots[min(len(spots) - 1, i + 2)]
        dense += [0.5 * (2 * a + (b - before) * t + (2 * before - 5 * a + 4 * b - after) * t ** 2 + (3 * a - before - 3 * b + after) * t ** 3) for t in (k / 5 for k in range(5))]
    dense.append(spots[-1])
    mesh, rings = bmesh.new(), []
    for i, spot in enumerate(dense):
        way = (dense[min(i + 1, len(dense) - 1)] - dense[max(i - 1, 0)]).normalized()
        off = Vector((way.y, -way.x)) * 1.1
        rings.append([(x + side * wide / 2, y + (spot + off * face).x, z - (spot + off * face).y) if down else (x + side * wide / 2, y + (spot + off * face).y, z + (spot + off * face).x) for side, face in ((-1, -1), (-1, 1), (1, 1), (1, -1))])
    bridge(mesh, rings)
    return eased(place('loop', mesh, paint), 0.5, 2)


def quick():
    alloy = steel('alloy', (0.36, 0.36, 0.355), bare=(0.6, 0.6, 0.59), rough=0.36, wear=0.7, warm=(0.3, 0.29, 0.27))
    web = polymer('web', KHAKI, rough=0.85, grain=2.2, wear=0.5, dust=0.6)
    own = made['mag']
    if GUN == 'glock':
        paints.append(alloy)
        return [*own, padded((-80.6, -108), (-28, -119.6), 13.8, 12, alloy.material)], [flared((-51, 0, -104.6), (48, 0, -10), (0, 1, 0), 24.4, 13.6, alloy.material)]
    if GUN == 'luger':
        blued = shop['FRAME']
        return [*own, padded((-86, -106.4), (-44, -110.6), 11.4, 12, blued)], [flared((-63.5, 0, -94.6), (45, 0, -8), (0, 1, 0), 23.6, 14.8, blued)]
    if GUN in ('m1911', 'p38', 'beretta', 'eagle'):
        a, b, wide, middle, lean, long, half = {'p38': ((-43.6, -74), (-10, -74), 9.2, (-24, 0, -64.6), (1, 0, 0), 27.6, 15.4), 'm1911': ((-67, -104), (-24, -111.8), 9.2, (-43.5, 0, -98.4), (43, 0, -8), 22.6, 14.4), 'beretta': ((-69.7, -127), (-25, -134.7), 11.7, (-45, 0, -103), (46, 0, -8), 24, 14.6), 'eagle': ((-68.8, -109), (-13, -117.7), 13.8, (-40, 0, -103), (52, 0, -8), 27.4, 16)}[GUN]
        metal = shop['SHELL']
        return [*own, padded(a, b, wide, 12, metal)], [flared(middle, lean, (0, 1, 0), long, half, metal)]
    paints.extend([alloy, web])
    if GUN in ('ppsh', 'aa12', 'rpk', 'barrett'):
        x, low, wide = {'ppsh': (110, -122, 22), 'aa12': (118, -127, 26), 'rpk': (133, -140, 22), 'barrett': (130, -98, 24)}[GUN]
        middle, long, half = {'rpk': ((123, 0, 4), 34, 16.4), 'barrett': ((131, 0, -6), 46, 18)}.get(GUN, (None, 0, 0))
        return [*own, looped(x, 0, low, 44, web.material, wide, 13, True)], [flared(middle, (1, 0, 0), (0, 1, 0), long, half, TIN, 5)] if middle else []
    if GUN in ('mg42', 'm60'):
        x, y, low = {'mg42': (109, 76, -50), 'm60': (108, 60, -86)}[GUN]
        return [*own, looped(x, y, low, 44, web.material, 26, 14, True)], []
    if GUN == 'p90':
        tab = looped(0, 0, 0, 44, web.material, 26)
        tab.data.transform(Matrix.Translation(((shop['BACK'] + 1) * MM, 0, 78 * MM)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'))
        return [*own, tab], []
    bore, well = shop['BORE'], shop['WELL']
    band = slab('band', [(well - 17.4, bore - 11.8, 3), (well + 17.4, bore - 11.8, 3), (well + 17.4, bore + 11.8, 3), (well - 17.4, bore + 11.8, 3)], 186, 209, web.material, 0.7, 2)
    return [*own, band, looped(well, 219, bore, 40, web.material)], [flared((well, 60, bore), (1, 0, 0), (0, 0, 1), 24.6, 17, alloy.material, 5)]


if GUN in ('m1911', 'beretta', 'eagle', 'glock'):
    for item in made['rounds'][2:]:
        bpy.data.objects.remove(item)
    made['rounds'] = made['rounds'][:2]
if GUN == 'bar1918':
    for item in made['rounds']:
        item.data.transform(Matrix.Translation((115 * MM, 0, 0)) @ Matrix.Diagonal((0.66, 1, 1, 1)) @ Matrix.Translation((-118 * MM, 0, 0)))
if KIND == 'taped':
    parts, marks = paired()
elif KIND == 'quick':
    mag, well = quick()
    parts, marks = {'mag': mag, 'rounds': made['rounds'], **({'well': well} if well else {})}, {}
else:
    mag = globals()[GUN]()
    for item in made['mag']:
        if item not in mag:
            bpy.data.objects.remove(item)
    parts, marks = {'mag': mag, 'rounds': made['rounds']}, {}
work(f'{GUN}-{KIND}', parts, paints, marks, {}, {}, {key: 0.6 for key in parts if key not in ('mag', 'well')}, {'mag': (), **{key: ('mag',) for key in parts if key != 'mag'}}, side=1024, samples=32)
