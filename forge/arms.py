import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import bpy
import numpy as np
from mathutils import Matrix, Vector

import pack
from body import Body
from flesh import Flesh, leaning
from hand import TIPS

HERE = Path(__file__).parent
PEOPLE = HERE.parent / 'towns/shared/people'
FORGED = HERE.parent / 'game/src/arsenal/forged'
UP = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def upright(spots):
    return np.stack([spots[:, 0], -spots[:, 2], spots[:, 1]], 1)


def item(name, spots, faces, material):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(upright(spots).tolist(), [], faces.tolist())
    mesh.shade_smooth()
    mesh.materials.append(material)
    held = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(held)
    return held


def paint(name, color, rough):
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    node = made.node_tree.nodes['Principled BSDF']
    node.inputs['Base Color'].default_value = (*color, 1)
    node.inputs['Roughness'].default_value = rough
    return made


def flesh():
    held = Flesh(Body(PEOPLE / 'player.fbx'))
    return held, json.loads((HERE / 'joints.json').read_text())['rest']


def hand(held, rest, side, pose, step):
    bent = held.bent(rest, side, pose['digits'], TIPS, leaning(pose['turn'].T @ pose['arm']))
    spots, faces = bent.surface(step)
    if side == 'R':
        spots, faces = spots * [1, 1, -1], faces[:, ::-1]
    return bent, spots, faces


def placed(pose, spots):
    return spots / 100 @ pose['turn'].T + pose['at']


def camera(view, fov, wide, tall):
    scene = bpy.context.scene
    held = scene.camera
    if held is None:
        held = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
        scene.collection.objects.link(held)
        scene.camera = held
    held.data.clip_start = 0.01
    held.data.sensor_fit = 'VERTICAL'
    held.data.angle = np.radians(fov)
    held.matrix_world = UP @ Matrix(np.linalg.inv(view).tolist())
    scene.render.resolution_x, scene.render.resolution_y = wide, tall


def shot(path, border=None):
    render = bpy.context.scene.render
    render.use_border = render.use_crop_to_border = border is not None
    if border:
        render.border_min_x, render.border_max_x, render.border_min_y, render.border_max_y = border
    render.image_settings.file_format = 'JPEG'
    render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
