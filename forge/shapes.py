import math

import bmesh
import bpy
from mathutils import Matrix, Vector

MM = 0.001


def place(name, mesh, paint):
    mesh.normal_update()
    data = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces)
    mesh.to_mesh(data)
    mesh.free()
    data.transform(Matrix.Scale(MM, 4))
    data.materials.append(paint)
    item = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(item)
    return item


def apply(item, kind, **settings):
    modifier = item.modifiers.new(kind, kind)
    for name, value in settings.items():
        setattr(modifier, name, value)
    with bpy.context.temp_override(object=item, active_object=item, selected_objects=[item]):
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    return item


def eased(item, wide, steps=1, angle=34):
    if wide:
        apply(item, 'BEVEL', width=wide * MM, segments=steps, limit_method='ANGLE', angle_limit=math.radians(angle), use_clamp_overlap=True, miter_outer='MITER_ARC', harden_normals=False)
    return item


def rounded(points, steps=4):
    line = []
    for i, point in enumerate(points):
        spot = Vector(point[:2])
        radius = point[2] if len(point) > 2 else 0
        if not radius:
            line.append(spot)
            continue
        back, on = Vector(points[i - 1][:2]) - spot, Vector(points[(i + 1) % len(points)][:2]) - spot
        reach = min(radius, back.length * 0.48, on.length * 0.48)
        a, b = spot + back.normalized() * reach, spot + on.normalized() * reach
        for k in range(steps + 1):
            t = k / steps
            line.append(a * (1 - t) ** 2 + spot * 2 * t * (1 - t) + b * t ** 2)
    return line


def bridge(mesh, rings, closed=True, caps=True):
    rows = [[mesh.verts.new(spot) for spot in ring] for ring in rings]
    count = len(rows[0])
    for one, two in zip(rows, rows[1:]):
        for i in range(count if closed else count - 1):
            mesh.faces.new((one[i], one[(i + 1) % count], two[(i + 1) % count], two[i]))
    if caps:
        mesh.faces.new(rows[0][::-1])
        mesh.faces.new(rows[-1])
    return rows


def slab(name, points, low, high, paint, bevel=0.6, steps=1, curve=4):
    mesh = bmesh.new()
    line = rounded(points, curve)
    bridge(mesh, [[(x, y, z) for x, z in line] for y in (low, high)])
    return eased(place(name, mesh, paint), bevel, steps)


def run(name, points, start, end, paint, bevel=0.6, steps=1, curve=4):
    mesh = bmesh.new()
    line = rounded(points, curve)
    bridge(mesh, [[(x, y, z) for y, z in line] for x in (start, end)])
    return eased(place(name, mesh, paint), bevel, steps)


def block(name, x, y, z, paint, bevel=0.6, steps=1):
    return slab(name, [(x[0], z[0]), (x[1], z[0]), (x[1], z[1]), (x[0], z[1])], y[0], y[1], paint, bevel, steps)


def lathe(name, line, paint, y=0, z=0, sides=24, axis='X', at=0, bevel=0):
    mesh = bmesh.new()
    rings = []
    for along, radius in line:
        ring = []
        for i in range(sides):
            angle = i / sides * math.tau
            a, b = math.cos(angle) * radius, math.sin(angle) * radius
            ring.append({'X': (along, y + a, z + b), 'Y': (at + a, along, z + b), 'Z': (at + a, y + b, along)}[axis])
        rings.append(ring)
    bridge(mesh, rings)
    return eased(place(name, mesh, paint), bevel)


def oval(wide, high, low, power, count):
    ring = []
    for i in range(count):
        angle = i / count * math.tau
        c, s = math.cos(angle), math.sin(angle)
        ring.append((math.copysign(abs(c) ** (2 / power), c) * wide, math.copysign(abs(s) ** (2 / power), s) * (high if s > 0 else low)))
    return ring


def loft(name, sections, paint, count=32, fine=6, across='X', bevel=0):
    mesh = bmesh.new()
    rings = []
    dense = []
    for i in range(len(sections) - 1):
        before, a, b, after = sections[max(0, i - 1)], sections[i], sections[i + 1], sections[min(len(sections) - 1, i + 2)]
        for k in range(fine):
            t = k / fine
            values = []
            for j in range(len(a)):
                if j == 0:
                    values.append(a[0] + (b[0] - a[0]) * t)
                    continue
                span = b[0] - a[0]
                m0 = (b[j] - before[j]) / ((b[0] - before[0]) or 1) * span
                m1 = (after[j] - a[j]) / ((after[0] - a[0]) or 1) * span
                m0, m1 = (0 if (b[j] - a[j]) * m <= 0 else m for m in (m0, m1))
                values.append((2 * t ** 3 - 3 * t ** 2 + 1) * a[j] + (t ** 3 - 2 * t ** 2 + t) * m0 + (3 * t ** 2 - 2 * t ** 3) * b[j] + (t ** 3 - t ** 2) * m1)
            dense.append(values)
    dense.append(list(sections[-1]))
    for along, middle, wide, half, power in dense:
        ring = oval(wide, half, half, power, count)
        rings.append([(along, y, middle + z) if across == 'X' else (middle + z, y, along) for y, z in ring])
    bridge(mesh, rings)
    return eased(place(name, mesh, paint), bevel, 2, 50)


def strap(name, path, wide, thick, paint, y=0, bevel=0.35, curve=6):
    line = rounded_open(path, curve)
    line = [Vector(point[:2]) for point in line]
    outer, inner = [], []
    for i, spot in enumerate(line):
        ahead = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
        side = Vector((-ahead.y, ahead.x)) * thick / 2
        outer.append(spot + side)
        inner.append(spot - side)
    return slab(name, [tuple(p) for p in outer + inner[::-1]], y - wide / 2, y + wide / 2, paint, bevel)


def rounded_open(points, steps):
    inside = rounded([points[0][:2], *points[1:-1], points[-1][:2]], steps)
    return [tuple(p) for p in inside]


def cut(item, *tools, solver='EXACT'):
    for tool in tools:
        apply(item, 'BOOLEAN', object=tool, operation='DIFFERENCE', solver=solver)
        bpy.data.objects.remove(tool, do_unlink=True)
    return item


def rivet(name, x, z, side, face, radius, paint, tall=1.0):
    far = side * (face + tall)
    line = [(side * (face - 1), radius), (side * (face + tall * 0.25), radius), (side * (face + tall * 0.75), radius * 0.8), (far, radius * 0.4)]
    return lathe(name, line, paint, z=z, axis='Y', at=x, sides=14)


def join(name, items):
    bpy.ops.object.select_all(action='DESELECT')
    for item in items:
        item.select_set(True)
    bpy.context.view_layer.objects.active = items[0]
    bpy.ops.object.join()
    whole = bpy.context.view_layer.objects.active
    whole.name = whole.data.name = name
    return whole


def polish(item, angle=38):
    bpy.ops.object.select_all(action='DESELECT')
    item.select_set(True)
    bpy.context.view_layer.objects.active = item
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    apply(item, 'WEIGHTED_NORMAL', keep_sharp=True, weight=100)
    return item
