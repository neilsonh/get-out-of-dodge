import math

import bpy
import numpy as np
from mathutils import Matrix, Vector

import portrait

GAP = 6


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def pixels(image):
    wide, tall = image.size
    held = np.empty(wide * tall * 4, np.float32)
    image.pixels.foreach_get(held)
    return held.reshape(tall, wide, 4)


def picture(name, held, plain):
    tall, wide = held.shape[:2]
    image = bpy.data.images.new(name, wide, tall, alpha=False)
    image.colorspace_settings.name = 'Non-Color' if plain else 'sRGB'
    image.pixels.foreach_set(held.astype(np.float32).ravel())
    image.pack()
    return image


def covered(objects, side):
    used = np.zeros((side, side), bool)
    for item in objects:
        mesh = item.data
        mesh.calc_loop_triangles()
        spots = np.empty(len(mesh.loops) * 2, np.float32)
        mesh.uv_layers.active.data.foreach_get('uv', spots)
        corners = np.empty(len(mesh.loop_triangles) * 3, np.int32)
        mesh.loop_triangles.foreach_get('loops', corners)
        for a, b, c in spots.reshape(-1, 2)[corners.reshape(-1, 3)] * side:
            low = np.clip(np.floor(np.minimum(np.minimum(a, b), c)) - 1, 0, side - 1).astype(int)
            high = np.clip(np.ceil(np.maximum(np.maximum(a, b), c)) + 1, 1, side).astype(int)
            x, y = np.meshgrid(np.arange(low[0], high[0]) + 0.5, np.arange(low[1], high[1]) + 0.5)
            area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            if abs(area) < 1e-9:
                continue
            u = ((b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)) / area
            v = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / area
            used[low[1]:high[1], low[0]:high[0]] |= (u >= -0.05) & (v >= -0.05) & (u + v <= 1.05)
    for _ in range(GAP):
        grown = used.copy()
        grown[1:] |= used[:-1]
        grown[:-1] |= used[1:]
        grown[:, 1:] |= used[:, :-1]
        grown[:, :-1] |= used[:, 1:]
        used = grown
    return used


def quieted(held, used):
    calm = held.copy()
    calm[~used] = held[used].mean(axis=0)
    return calm


def finish(name, color, normal, surface):
    surface.scale(surface.size[0] // 2, surface.size[1] // 2)
    surface.pack()
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = nodes['Principled BSDF']

    def shown(image):
        node = nodes.new('ShaderNodeTexImage')
        node.image = image
        return node.outputs['Color']

    links.new(shown(color), shader.inputs['Base Color'])
    split = nodes.new('ShaderNodeSeparateColor')
    links.new(shown(surface), split.inputs[0])
    links.new(split.outputs[1], shader.inputs['Roughness'])
    links.new(split.outputs[2], shader.inputs['Metallic'])
    bent = nodes.new('ShaderNodeNormalMap')
    links.new(shown(normal), bent.inputs['Color'])
    links.new(bent.outputs[0], shader.inputs['Normal'])
    group = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    group.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    held = nodes.new('ShaderNodeGroup')
    held.node_tree = group
    links.new(split.outputs[0], held.inputs[0])
    return material


def settle(item, pivot, shift):
    item.data.transform(item.matrix_world)
    item.parent = None
    item.matrix_world = Matrix.Identity(4)
    turn = Matrix.Rotation(-math.pi / 2, 4, 'Z')
    at = turn @ (Vector(pivot) - Vector(shift))
    item.data.transform(Matrix.Translation(-at) @ turn @ Matrix.Translation(-Vector(shift)))
    item.location = at


def ship(out, parts, pivots, marks, notes, material, shift=(0, 0, 0), quality=82):
    kept = []
    for name, item in parts.items():
        settle(item, pivots.get(name, shift), shift)
        item.name = item.data.name = name
        item.data.materials.clear()
        item.data.materials.append(material)
        item.data.polygons.foreach_set('material_index', [0] * len(item.data.polygons))
        kept.append(item)
    turn = Matrix.Rotation(-math.pi / 2, 4, 'Z')
    for name, spot in marks.items():
        mark = bpy.data.objects.new(name, None)
        mark.location = turn @ (Vector(spot) - Vector(shift))
        bpy.context.scene.collection.objects.link(mark)
        kept.append(mark)
    root = bpy.data.objects.new('gun', None)
    bpy.context.scene.collection.objects.link(root)
    for note, value in notes.items():
        root[note] = value
    for item in kept:
        item.parent = root
    bpy.ops.object.select_all(action='DESELECT')
    for item in [root, *kept]:
        item.hide_set(False)
        item.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(out), export_format='GLB', use_selection=True, export_extras=True, export_yup=True, export_apply=True,
        export_animations=False, export_tangents=False, export_vertex_color='NONE', export_image_format='WEBP', export_image_quality=quality,
    )
    portrait.shoot(out)
