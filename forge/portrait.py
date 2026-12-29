import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

SIZE = 480, 160
EDGE = 8
TURN, DROP = math.radians(13), math.radians(9)
LAID = {'bow': math.radians(-90)}
LEANT = math.radians(14)
FACED = {'m60-quick': 0, 'sten-long': math.radians(72), 'sten-quick': math.radians(72), 'claymore': math.radians(58), **{f'{gun}-quick': math.radians(180) for gun in ('kar98', 'remington', 'garand')}}
SWUNG = ('melee-bat', 'melee-crowbar', 'sword', 'guitar', 'golf')
COPIES = {'glass': {'ring': (-32, 38)}}
LAMPS = [((-0.55, 0.35, 0.95), 0.75, 6.2), ((-0.9, -0.75, 0.15), 0.35, 1.9), ((0.35, 0.2, 1), 0.35, 4.6), ((-0.5, 0.9, -0.35), 0.4, 1.0)]


def world(scene):
    scene.world = bpy.data.worlds.new('studio')
    scene.world.use_nodes = True
    nodes, links = scene.world.node_tree.nodes, scene.world.node_tree.links
    nodes.clear()
    way = nodes.new('ShaderNodeNewGeometry').outputs['Incoming']
    total = None
    for spot, wide, power in LAMPS:
        facing = nodes.new('ShaderNodeVectorMath')
        facing.operation = 'DOT_PRODUCT'
        links.new(way, facing.inputs[0])
        facing.inputs[1].default_value = -Vector(spot).normalized()
        soft = nodes.new('ShaderNodeMapRange')
        soft.interpolation_type = 'SMOOTHSTEP'
        links.new(facing.outputs['Value'], soft.inputs[0])
        for socket, value in zip(soft.inputs[1:5], (1 - wide, 1 - wide * 0.35, 0, power)):
            socket.default_value = value
        if total is None:
            total = soft.outputs[0]
            continue
        added = nodes.new('ShaderNodeMath')
        links.new(total, added.inputs[0])
        links.new(soft.outputs[0], added.inputs[1])
        total = added.outputs[0]
    base = nodes.new('ShaderNodeMath')
    base.inputs[1].default_value = 0.32
    links.new(total, base.inputs[0])
    light, end = nodes.new('ShaderNodeBackground'), nodes.new('ShaderNodeOutputWorld')
    links.new(base.outputs[0], light.inputs[1])
    links.new(light.outputs[0], end.inputs[0])


def leaning(spots):
    flat = spots[:, :2] - spots[:, :2].mean(axis=0)
    size, ways = np.linalg.eigh(flat.T @ flat)
    return 0 if size[1] < size[0] * 2.5 else math.atan2(ways[1, 1], ways[0, 1]) % math.pi - LEANT - math.pi


def shoot(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    group, _, only = path.stem.partition('-')
    single = group == 'melee' and only
    bpy.ops.import_scene.gltf(filepath=str(path.with_name('melee.glb') if single else path))
    scene = bpy.context.scene
    if single:
        for item in [item for item in scene.objects if item.type == 'MESH' and item.name != only]:
            bpy.data.objects.remove(item)
    for name, spots in COPIES.get(path.stem, {}).items():
        first = bpy.data.objects[name]
        for spot in spots[1:]:
            again = first.copy()
            scene.collection.objects.link(again)
            again.location.y -= spot / 1000
        first.location.y -= spots[0] / 1000
    loose = scene.objects.get('round')
    if loose and any(item.type == 'MESH' and item != loose for item in scene.objects):
        bpy.data.objects.remove(loose)
    frame(path)


def frame(path):
    scene = bpy.context.scene
    world(scene)
    bpy.context.view_layer.update()
    items = [item for item in scene.objects if item.type == 'MESH']
    held = path.stem.endswith(('-long', '-taped', '-quick')) and path.stem not in FACED
    turn = Matrix.Rotation(-math.pi / 2 + TURN + FACED.get(path.stem, 0), 3, 'Z') @ Matrix.Rotation(math.pi / 2 - DROP, 3, 'X') @ Matrix.Rotation(LAID.get(path.stem, 0), 3, 'Z')
    if held or path.stem in SWUNG:
        turn = turn @ Matrix.Rotation(leaning(np.array([turn.transposed() @ (item.matrix_world @ vert.co) for item in items for vert in item.data.vertices])), 3, 'Z')
    spots = np.array([turn.transposed() @ (item.matrix_world @ vert.co) for item in items for vert in item.data.vertices])
    low, high = spots.min(axis=0), spots.max(axis=0)
    wide, tall = SIZE
    eye = bpy.data.objects.new('eye', bpy.data.cameras.new('eye'))
    scene.collection.objects.link(eye)
    eye.data.type, eye.data.sensor_fit, eye.data.clip_end = 'ORTHO', 'HORIZONTAL', 20
    eye.data.ortho_scale = max((high[0] - low[0]) * wide / (wide - EDGE), (high[1] - low[1]) * wide / (tall - EDGE))
    middle = (low + high) / 2
    eye.matrix_world = Matrix.Translation(turn @ Vector((middle[0], middle[1], high[2] + 2))) @ turn.to_4x4()
    scene.camera = eye
    scene.render.engine, scene.cycles.device, scene.cycles.samples = 'CYCLES', 'CPU', 160
    scene.cycles.use_denoising = False
    scene.render.film_transparent = True
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = wide, tall, 100
    scene.view_settings.view_transform = 'Standard'
    scene.render.image_settings.file_format, scene.render.image_settings.color_mode, scene.render.image_settings.quality = 'WEBP', 'RGBA', 86
    scene.render.filepath = str(path.with_suffix('.webp'))
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    for name in sys.argv[sys.argv.index('--') + 1:]:
        shoot(Path(name).resolve())
