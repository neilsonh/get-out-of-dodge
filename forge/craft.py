import math

import bmesh
import bpy
from mathutils import Vector

from paint import MM, Paint
from shapes import bridge, place


def timber(name, light=(0.21, 0.082, 0.03), dark=(0.07, 0.022, 0.009), axis='x', gloss=0.42, wear=1.0, coarse=1.0):
    paint = Paint(name)
    way = {'x': lambda a, b: (a, b, b), 'z': lambda a, b: (b, b, a)}[axis]
    wave = paint.noise(paint.scaled(*way(5, 34)), 1, 3)
    x, y, z = paint.split(paint.spot)
    far = paint.math('SQRT', paint.add(paint.times(paint.add(y if axis == 'x' else x, 0.03), paint.add(y if axis == 'x' else x, 0.03)), paint.times(paint.add(z if axis == 'x' else y, 0.05), paint.add(z if axis == 'x' else y, 0.05))))
    ring = paint.math('FRACT', paint.math('DIVIDE', paint.add(far, paint.times(wave, 0.022)), 6.5 * coarse * MM))
    band = paint.math('ADD', paint.between(ring, 0.0, 0.72), paint.between(ring, 0.9, 1.0, 0.0, -1.0))
    streaks = paint.noise(paint.scaled(*way(22, 1100)), 1, 4, 0.62)
    pores = paint.between(paint.noise(paint.scaled(*way(70, 1900)), 1, 2, 0.5), 0.62, 0.72)
    broad = paint.noise(paint.scaled(1, 1, 1), 22, 4)
    patchy = paint.noise(paint.scaled(1, 1, 1), 140, 5, 0.65)
    color = paint.mix(paint.add(paint.times(band, 0.6), paint.between(broad, 0.3, 0.7, 0.0, 0.4)), light, dark)
    color = paint.mix(paint.between(streaks, 0.42, 0.68, 0.0, 0.6), color, tuple(value * 0.5 for value in dark))
    color = paint.mix(paint.times(pores, 0.65), color, tuple(value * 0.25 for value in dark))
    worn = paint.times(paint.between(paint.times(paint.edges(3), paint.between(patchy, 0.35, 0.65, 0.2, 1.5)), 0.3, 0.75), wear)
    nicks = paint.times(paint.between(paint.noise(paint.scaled(90, 380, 380, (0, 0.3, 0.1)), 1, 3, 0.5), 0.68, 0.74), paint.between(broad, 0.45, 0.6))
    color = paint.mix(paint.math('MULTIPLY', paint.add(worn, nicks), 0.55, True), color, tuple(min(1, value * 2.1) for value in light))
    crevice = paint.between(paint.shut(8), 0.3, 0.92, 1.0, 0.0)
    color = paint.mix(paint.times(crevice, 0.8), color, (0.014, 0.008, 0.005))
    shine = paint.add(paint.between(broad, 0.3, 0.7, gloss - 0.06, gloss + 0.08), paint.add(paint.times(streaks, 0.1), paint.add(paint.times(worn, 0.16), paint.times(crevice, 0.25))))
    height = paint.add(paint.times(streaks, 0.9), paint.add(paint.times(pores, -1.4), paint.add(paint.times(nicks, -3.2), paint.times(band, -0.5))))
    return paint.finish(color, shine, 0.0, height, 0.06, 1.0)


def hide(name, tone, rough=0.62, grain=520, wear=0.5, deep=0.09):
    paint = Paint(name)
    pebble = paint.noise(paint.scaled(1, 1, 1), grain, 3, 0.6)
    broad = paint.noise(paint.scaled(1, 1, 1), 40, 4)
    color = paint.mix(paint.between(pebble, 0.35, 0.65), tuple(value * 0.62 for value in tone), tone)
    color = paint.mix(paint.between(broad, 0.4, 0.75, 0.0, 0.35), color, tuple(value * 0.5 for value in tone))
    rubbed = paint.times(paint.between(paint.edges(2), 0.25, 0.7), wear)
    color = paint.mix(rubbed, color, tuple(min(1, value * 2.2 + 0.03) for value in tone))
    crevice = paint.between(paint.shut(6), 0.3, 0.9, 1.0, 0.0)
    color = paint.mix(paint.times(crevice, 0.7), color, tuple(value * 0.15 for value in tone))
    return paint.finish(color, paint.add(rough, paint.times(pebble, 0.14)), 0.0, pebble, deep, 0.6)


def shell(name, tone, rough=0.36, scuff=0.6, dirt=(0.05, 0.04, 0.03)):
    paint = Paint(name)
    broad = paint.noise(paint.scaled(1, 1, 1), 26, 5)
    grit = paint.noise(paint.scaled(1, 1, 1), 1200, 3, 0.6)
    patchy = paint.noise(paint.scaled(1, 1, 1), 150, 5, 0.65)
    lines = paint.between(paint.noise(paint.scaled(50, 1200, 1200, (0.1, 0.5, 0.05)), 1, 2, 0.4), 0.67, 0.73)
    scratch = paint.times(lines, paint.between(broad, 0.45, 0.62))
    rim = paint.times(paint.between(paint.times(paint.edges(1.4), paint.between(patchy, 0.32, 0.66, 0.1, 1.4)), 0.2, 0.55), scuff)
    crevice = paint.between(paint.shut(9), 0.3, 0.9, 1.0, 0.0)
    color = paint.mix(paint.between(broad, 0.35, 0.75, 0.0, 0.25), tone, tuple(value * 0.6 for value in tone))
    color = paint.mix(paint.math('ADD', paint.times(scratch, 0.4 * scuff), paint.times(rim, 0.65), True), color, tuple(min(1, value * 1.35 + 0.1) for value in tone))
    color = paint.mix(paint.math('ADD', paint.times(crevice, 0.8), paint.times(paint.between(patchy, 0.55, 0.8), 0.18), True), color, dirt)
    shine = paint.add(rough, paint.add(paint.times(grit, 0.08), paint.add(paint.times(crevice, 0.35), paint.add(paint.times(scratch, 0.2), paint.times(rim, 0.2)))))
    return paint.finish(color, shine, 0.0, paint.add(paint.times(grit, 0.4), paint.times(scratch, -0.8)), 0.05, 0.8)


def tube(name, path, radius, paint, sides=10, lobes=0, pitch=14.0, closed=False, flat=1.0, fine=6, deep=0.42):
    spots = [Vector(point) for point in path]
    count = len(spots)
    line = []
    for i in range(count if closed else count - 1):
        a, b, c, d = (spots[(i + k) % count] if closed else spots[max(0, min(count - 1, i + k))] for k in (-1, 0, 1, 2))
        for k in range(fine):
            t = k / fine
            line.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not closed:
        line.append(spots[-1])
    rings, gone = [], 0.0
    side = None
    for i, spot in enumerate(line):
        ahead = (line[(i + 1) % len(line)] - line[i - 1]) if closed else line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]
        ahead.normalize()
        if side is None:
            side = ahead.cross(Vector((0, 0, 1)) if abs(ahead.z) < 0.9 else Vector((1, 0, 0))).normalized()
        side = (side - ahead * side.dot(ahead)).normalized()
        over = ahead.cross(side)
        if i:
            gone += (spot - line[i - 1]).length
        ring = []
        for k in range(sides):
            angle = k / sides * math.tau
            wide = radius * (1 - deep * (0.5 - 0.5 * math.cos(lobes * angle - gone / pitch * math.tau))) if lobes else radius
            ring.append(spot + side * math.cos(angle) * wide + over * math.sin(angle) * wide * flat)
        rings.append(ring)
    mesh = bmesh.new()
    rows = bridge(mesh, rings, caps=not closed)
    if closed:
        first, last = rows[0], rows[-1]
        for k in range(sides):
            mesh.faces.new((last[k], last[(k + 1) % sides], first[(k + 1) % sides], first[k]))
    return place(name, mesh, paint)


def flight(name, start, long, inner, tall, turn, paint, x=0, thick=1.2, sweep=0.7, z=0):
    mesh = bmesh.new()
    line = [(start, inner), (start + long * 0.04, inner + tall * 0.9), (start + long * 0.16, inner + tall), (start + long * sweep, inner + tall * 0.62), (start + long, inner)]
    c, s = math.cos(turn), math.sin(turn)
    bridge(mesh, [[(along, out * c - side * s, z + out * s + side * c) for along, out in line] for side in (-thick / 2, thick / 2)])
    return place(name, mesh, paint)


def picture(out, eyes, aim, wide=1100, tall=700, samples=24, scale=None):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = wide, tall
    world = bpy.data.worlds.new('sky')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.62, 0.72, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.7
    scene.world = world
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.angle = 3.5, 0.1
    sun.rotation_euler = (0.7, 0.35, 0.6)
    scene.collection.objects.link(sun)
    scene.view_settings.view_transform = 'Standard'
    camera = bpy.data.objects.new('eye', bpy.data.cameras.new('eye'))
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.data.clip_start = 0.01
    for i, eye in enumerate(eyes):
        look = aim[i] if isinstance(aim, list) else aim
        camera.location = Vector(eye)
        camera.rotation_euler = (Vector(look) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = f'{out}-{i}.png'
        bpy.ops.render.render(write_still=True)


def shown(paints):
    for paint in paints:
        paint.show('normal')
        parting = paint.nodes.new('ShaderNodeSeparateColor')
        paint.links.new(paint.ways['surface'], parting.inputs[0])
        paint.join(paint.ways['color'], paint.shader.inputs['Base Color'])
        paint.links.new(parting.outputs[1], paint.shader.inputs['Roughness'])
        paint.links.new(parting.outputs[2], paint.shader.inputs['Metallic'])


def deliver(name, args, made, paints, pivots, eyes, aim, side=1024, share=None, seen=None, samples=32, angle=38, apart=None):
    import bake
    import pack
    from shapes import join, polish
    parts = {part: polish(join(part, items), angle) for part, items in made.items()}
    total = 0
    for part, item in parts.items():
        item.data.calc_loop_triangles()
        total += len(item.data.loop_triangles)
        print(part, len(item.data.loop_triangles), flush=True)
    print('triangles', total, flush=True)
    if args[1:] == ['draft']:
        shown(paints)
        for part, by in (apart or {}).items():
            parts[part].location = Vector(by) * MM
        picture(args[0], [tuple(value * MM for value in eye) for eye in eyes], [tuple(value * MM for value in look) for look in aim] if isinstance(aim, list) else tuple(value * MM for value in aim))
        return
    for item in parts.values():
        held = item.modifiers.new('t', 'TRIANGULATE')
        with bpy.context.temp_override(object=item, active_object=item, selected_objects=[item]):
            bpy.ops.object.modifier_apply(modifier=held.name)
    bake.unwrap(list(parts.values()), share or {})
    images = bake.bake(list(parts.values()), paints, side, seen or {}, samples)
    pack.ship(args[0], parts, {part: tuple(value * MM for value in spot) for part, spot in pivots.items()}, {}, {}, pack.finish(name, images['color'], images['normal'], images['surface']))
