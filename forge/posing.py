import json
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).parent
GAME = HERE.parent / 'game/src'
FORGED, WORN = GAME / 'arsenal/forged', GAME / 'worn'
VIEWS = {
    'eye': None, 'left': (1, 0.1, 0.05), 'right': (-1, 0.1, 0.05), 'below': (0.2, -1, 0.05), 'front': (0.45, 0.15, 1),
    'over': (0.35, 1, -0.25), 'back': (0.45, 0.35, -1), 'low': (0.8, -0.75, -0.1), 'far': (-0.8, -0.6, 0.35), 'top': (-0.6, 0.9, 0.2),
}
UP = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def loaded(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    return [item for item in bpy.data.objects if item not in before]


def posed(side, held, material):
    mesh = bpy.data.meshes.new(f'hand{side}')
    mesh.from_pydata([UP @ Vector(spot) for spot in held['spots'].tolist()], [], held['faces'].tolist())
    layer = mesh.uv_layers.new(name='uv')
    corners = np.empty(len(mesh.loops), np.int32)
    mesh.loops.foreach_get('vertex_index', corners)
    uv = held['uv'][corners] * [1, -1] + [0, 1]
    layer.data.foreach_set('uv', uv.astype(np.float32).ravel())
    mesh.materials.append(material)
    mesh.shade_smooth()
    item = bpy.data.objects.new(f'hand{side}', mesh)
    bpy.context.scene.collection.objects.link(item)
    return item


def tree(items):
    spots, faces = [], []
    for item in items:
        if item.type != 'MESH':
            continue
        item.data.calc_loop_triangles()
        start = len(spots)
        spots += [item.matrix_world @ vert.co for vert in item.data.vertices]
        faces += [tuple(start + i for i in tri.vertices) for tri in item.data.loop_triangles]
    return BVHTree.FromPolygons(spots, faces)


def lit():
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.view_settings.view_transform = 'AgX'
    world = bpy.data.worlds.new('world')
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.6, 0.68, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 1.1
    for turn, power in (((0.7, 0.2, 0.6), 3.0), ((-0.6, 0.5, 2.6), 1.6), ((2.6, 0, 0), 1.2)):
        lamp = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
        lamp.data.energy = power
        lamp.rotation_euler = turn
        scene.collection.objects.link(lamp)


def seen(focus, view, eye, out, far=0.36, wide=900, tall=660):
    scene = bpy.context.scene
    camera = scene.camera
    if camera is None:
        camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
        scene.collection.objects.link(camera)
        scene.camera = camera
    camera.data.clip_start = 0.01
    way = VIEWS[view]
    if way is None:
        spot, aim = Vector(eye), Vector(focus)
        camera.data.angle = 0.75
    else:
        spot, aim = Vector(focus) + Vector(way).normalized() * far, Vector(focus)
        camera.data.angle = 0.62
    lift = Vector((0, 0, 1)) if way and abs(Vector(way).normalized().y) > 0.85 else Vector((0, 1, 0))
    back = (spot - aim).normalized()
    right = lift.cross(back).normalized()
    turn = Matrix((right, back.cross(right), back)).transposed().to_4x4()
    camera.matrix_world = UP @ Matrix.Translation(spot) @ turn
    scene.render.resolution_x, scene.render.resolution_y = wide, tall
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)


def main():
    args = sys.argv[sys.argv.index('--') + 1:]
    folder = Path(args[0])
    for path in sorted(folder.glob('*.npz')) if len(args) < 2 else [folder / f'{name}.npz' for name in args[1:]]:
        held = np.load(path)
        note = json.loads(str(held['note']))
        bpy.ops.wm.read_factory_settings(use_empty=True)
        gun = [item for name in note['guns'] for item in loaded(FORGED / f'{name}.glb') if item.name.split('.')[0] not in note.get('without', [])]
        gone = [item for item in bpy.data.objects if item not in gun]
        for item in gone:
            bpy.data.objects.remove(item)
        worn = loaded(WORN / 'hands.glb')
        material = next(item.data.materials[0] for item in worn if item.type == 'MESH')
        for item in worn:
            bpy.data.objects.remove(item)
        bpy.context.view_layer.update()
        solid = tree(gun)
        hands = [posed(side, {key: held[side + key] for key in ('spots', 'faces', 'uv')}, material) for side in 'LR' if side + 'spots' in held]
        for side in 'LR':
            if side + 'spots' not in held:
                continue
            fars = []
            for spot in held[side + 'spots']:
                at = UP @ Vector(spot)
                hit, normal, _, far = solid.find_nearest(at, 0.05)
                fars.append(0.05 if hit is None else far)
            np.save(folder / f'{path.stem}.{side}.npy', np.array(fars))
        lit()
        for view in note['views']:
            seen(note['focus'], view, note['eye'], folder / f'{path.stem}-{view}.jpg')
        if note.get('keep'):
            bpy.ops.wm.save_as_mainfile(filepath=str(folder / f'{path.stem}.blend'))


main()
