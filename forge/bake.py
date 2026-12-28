import math

import bpy

PASSES = {'color': 'sRGB', 'surface': 'Non-Color', 'normal': 'Non-Color'}


def choose(items):
    bpy.ops.object.select_all(action='DESELECT')
    for item in items:
        item.select_set(True)
    bpy.context.view_layer.objects.active = items[0]


def unwrap(items, share):
    for item in items:
        while item.data.uv_layers:
            item.data.uv_layers.remove(item.data.uv_layers[0])
        item.data.uv_layers.new(name='uv')
    choose(items)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0, area_weight=0.6, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    for item in items:
        size = share.get(item.name, 1)
        for loop in item.data.uv_layers[0].data:
            loop.uv *= size
    choose(items)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=0.0018, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')


def bake(items, paints, side, seen, samples=32):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    images = {}
    for name, space in PASSES.items():
        image = bpy.data.images.new(name, side, side, alpha=False, float_buffer=False)
        image.colorspace_settings.name = space
        images[name] = image
        for paint in paints:
            paint.show(name)
            node = paint.nodes.get('target') or paint.nodes.new('ShaderNodeTexImage')
            node.name, node.image = 'target', image
            paint.nodes.active = node
        first = True
        for item in items:
            for other in items:
                other.hide_render = other is not item and other.name not in seen.get(item.name, ())
            choose([item])
            kind = {'type': 'NORMAL', 'normal_space': 'TANGENT'} if name == 'normal' else {'type': 'EMIT'}
            bpy.ops.object.bake(use_clear=first, margin=6, margin_type='EXTEND', **kind)
            first = False
        image.pack()
        print('baked', name, flush=True)
    for item in items:
        item.hide_render = False
    return images
