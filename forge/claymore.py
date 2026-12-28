import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))
import pack
from craft import tube
from paint import MM, plain, polymer, steel
from shapes import bridge, cut, eased, lathe, place, rounded, run
from smithy import work

ROUND = 216
FAN = 30
UNDER, OVER = 58, 141
THICK = 33

pack.clear()
olive = polymer('olive', (0.058, 0.066, 0.029), rough=0.46, grain=0.5, wear=1.0, dust=0.35)
black = polymer('black', (0.022, 0.022, 0.021), rough=0.46, grain=0.4, wear=0.8)
metal = steel('metal', (0.075, 0.08, 0.05), rough=0.5, wear=0.7, warm=(0.15, 0.13, 0.08))
alloy = steel('alloy', (0.42, 0.42, 0.41), rough=0.3, wear=0.5)
inside = plain('inside', (0.012, 0.012, 0.01), 0.7, 0.0)
paints = [olive, black, metal, alloy, inside]
OLIVE, BLACK, METAL, ALLOY, INSIDE = (paint.material for paint in paints)


def bent(deep, turn, z):
    return (ROUND - deep) * math.cos(turn) - ROUND, (ROUND - deep) * math.sin(turn), z


def arc(name, line, start, end, paint, steps=36, bevel=1.6, curve=5):
    mesh = bmesh.new()
    ring = rounded(line, curve)
    bridge(mesh, [[bent(deep, math.radians(start + (end - start) * i / steps), z) for deep, z in ring] for i in range(steps + 1)])
    return eased(place(name, mesh, paint), bevel, 3, 40)


def words(text, size, z, deep, way, bold=0.0):
    curve = bpy.data.curves.new('words', 'FONT')
    curve.body, curve.size, curve.align_x, curve.align_y = text, size, 'CENTER', 'CENTER'
    curve.resolution_u, curve.offset, curve.extrude, curve.space_character = 2, bold, 1.2, 1.08
    item = bpy.data.objects.new('words', curve)
    mesh = bmesh.new()
    mesh.from_mesh(bpy.data.meshes.new_from_object(item))
    bmesh.ops.remove_doubles(mesh, verts=mesh.verts, dist=0.001)
    for vert in mesh.verts:
        across, up, out = vert.co
        vert.co = bent(deep - way * out, across * way / ROUND, z + up)
    bpy.data.objects.remove(item)
    return place('words', mesh, OLIVE)


def turned(items, y, z, lean, x=-THICK / 2):
    for item in items:
        item.data.transform(Matrix.Translation(Vector((x, y, z)) * MM) @ Matrix.Rotation(math.radians(lean), 4, 'X'))
    return items


def body():
    case = arc('case', [(0, UNDER, 5), (1.8, (UNDER + OVER) / 2, 30), (0, OVER, 5), (THICK, OVER, 6), (THICK, UNDER, 6)], -FAN, FAN, OLIVE, 30, 3)
    cut(case, arc('panel', [(THICK - 1.4, UNDER + 9, 3), (THICK - 1.4, OVER - 9, 3), (THICK + 9, OVER - 9), (THICK + 9, UNDER + 9)], -FAN + 3.4, FAN - 3.4, OLIVE, 30, 0))
    seam = arc('seam', [(THICK / 2 - 0.8, UNDER - 0.35, 0.3), (THICK / 2 - 0.8, OVER + 0.35, 0.3), (THICK / 2 + 0.8, OVER + 0.35, 0.3), (THICK / 2 + 0.8, UNDER - 0.35, 0.3)], -FAN - 0.12, FAN + 0.12, OLIVE, 30, 0, 2)
    frame = [arc('lip', [(-1.3, z - 1.7, 1), (-1.3, z + 1.7, 1), (4, z + 1.7), (4, z - 1.7)], -FAN + 1.4, FAN - 1.4, OLIVE, 30, 0.6, 3) for z in (UNDER + 5.4, OVER - 5.4)]
    front = [words('FRONT', 25, 117.5, 0.7, 1, 0.5), words('TOWARD ENEMY', 21, 84, 1.0, 1, 0.4)]
    back = [words('BACK', 17, 122, THICK - 1.3, -1, 0.3), words('M18A1  APERS  MINE', 11, 102, THICK - 1.3, -1, 0.15), words('LOT 4 - 176', 8, 86, THICK - 1.3, -1, 0.1)]
    return [case, seam, *frame, *front, *back]


def sight():
    foot = arc('foot', [(9, OVER - 2), (9, OVER + 3.4, 1), (24, OVER + 3.4, 1), (24, OVER - 2)], -4.6, 4.6, OLIVE, 8, 0.8)
    wings = []
    for way in (-1, 1):
        wings.append(run('wing', [(way * 3.2, OVER + 1), (way * 3.2, OVER + 14, 1.4), (way * 6.4, OVER + 14, 2), (way * 9.6, OVER + 1)], -23.4, -9.6, OLIVE, 0.6, 2))
    return [foot, *wings]


def well(way, primed):
    y, lean = way * 58, way * -15
    boss = lathe('boss', [(-6, 11), (6, 11), (8.5, 10), (8.5, 8)], OLIVE, axis='Z', sides=36, bevel=0.5)
    ribs = [lathe('rib', [(8, 1.1), (18, 1.1), (19, 0.6)], BLACK, y=math.cos(k / 12 * math.tau) * 8.4, at=math.sin(k / 12 * math.tau) * 8.4, axis='Z', sides=6) for k in range(12)]
    plug = lathe('plug', [(7, 6), (8, 8.5), (18, 8.5), (19.6, 7.4), (20, 5.4)], BLACK, axis='Z', sides=36, bevel=0.3)
    top = lathe('top', [(18, 5.6), (22, 5.6), (23.4, 4.4)], BLACK, axis='Z', sides=24, bevel=0.3)
    made = [boss, plug, top, *ribs]
    if primed:
        made.append(lathe('cap', [(20, 3.1), (33, 3.1), (34, 2.4)], ALLOY, axis='Z', sides=20, bevel=0.2))
        made.append(tube('wire', [(0, 0, 33), (0, 0, 41), (-5, way * -8, 49), (-16, way * -20, 44), (-24, way * -26, 22), (-25, way * -21, 0), (-24.4, way * -12, -18), (-24, way * 0, -26), (-23.6, way * 13, -19), (-23, way * 18, -4), (-22, way * 11, 8), (-21, way * 0, 6), (-20.4, way * -8, -6)], 1.25, BLACK, sides=8, fine=5))
    return turned(made, y, OVER, lean)


def legs():
    made = []
    for way in (-1, 1):
        turn = math.radians(way * 19.5)
        for lean in (-1, 1):
            flat = [(-5.5, 4, 4), (5.5, 4, 4), (5, -56), (0, -70), (-5, -56)]
            mesh = bmesh.new()
            line = rounded(flat, 5)
            bridge(mesh, [[(face, across, up) for across, up in line] for face in (-0.8, 0.8)])
            leg = eased(place('leg', mesh, METAL), 0.35, 1)
            mesh = bmesh.new()
            bridge(mesh, [[(face, across, up) for across, up in rounded([(-1.3, -8, 1), (1.3, -8, 1), (1.3, -52, 1), (-1.3, -52, 1)], 3)] for face in (0.4, 1.7)])
            rib = eased(place('rib', mesh, METAL), 0.4, 1)
            for item in (leg, rib):
                item.data.transform(Matrix.Rotation(turn, 4, 'Z') @ Matrix.Translation(Vector((lean * 4.2, lean * 6.2, 0)) * MM) @ Matrix.Rotation(math.radians(lean * -33), 4, 'Y'))
                spot = bent(THICK / 2, turn, UNDER)
                item.data.transform(Matrix.Translation(Vector(spot) * MM))
            made += [leg, rib]
        hinge = arc('hinge', [(THICK / 2 - 8, UNDER + 2), (THICK / 2 - 8, UNDER - 6, 2), (THICK / 2 + 8, UNDER - 6, 2), (THICK / 2 + 8, UNDER + 2)], way * 19.5 - 4.4, way * 19.5 + 4.4, OLIVE, 6, 0.8)
        made.append(hinge)
    return made


work('claymore', {'body': [*body(), *sight(), *well(1, True), *well(-1, False)], 'legs': legs()}, paints, {}, {}, {}, side=1024, samples=32)
