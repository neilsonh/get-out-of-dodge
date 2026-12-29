import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).parent))
from paint import polymer
from shapes import MM, block, bridge, cut, lathe, loft, place, slab
from smithy import called, work

GUN, KIND = called()[0].stem.split('-')
MOUTH = {'ak47': 0, 'm4': -14, 'm16': -14, 'mp5': 0, 'uzi': -95, 'mp40': -25, 'stg44': -15, 'aug': -26, 'thompson': -14}
CLOTH = {'ak47': (0.022, 0.022, 0.024), 'm4': (0.15, 0.155, 0.16), 'm16': (0.085, 0.095, 0.06), 'mp5': (0.022, 0.022, 0.024), 'uzi': (0.13, 0.12, 0.09), 'aug': (0.025, 0.025, 0.027)}
KHAKI = (0.115, 0.1, 0.07)

source = (Path(__file__).parent / f'{GUN}.py').read_text()
shop = {'__file__': __file__, '__name__': 'shop'}
exec(source[:min(at for at in (source.find('\nwork('), source.find('\nparts = {name: polish')) if at > 0)], shop)
made, paints = shop['made'], shop['paints']
TIN = shop.get('TIN') or shop['FRAME']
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


if KIND == 'taped':
    parts, marks = paired()
else:
    for item in made['mag']:
        bpy.data.objects.remove(item)
    parts, marks = {'mag': {'ak47': ak47, 'm4': m4, 'm16': m16, 'mp5': mp5, 'uzi': uzi, 'mp40': mp40, 'stg44': stg44, 'aug': aug, 'thompson': thompson, 'glock': glock, 'luger': luger, 'sten': sten}[GUN](), 'rounds': made['rounds']}, {}
work(f'{GUN}-{KIND}', parts, paints, marks, {}, {}, {key: 0.6 for key in parts if key != 'mag'}, {'mag': (), **{key: ('mag',) for key in parts if key != 'mag'}}, side=1024, samples=32)
