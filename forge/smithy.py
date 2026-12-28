import json
import sys
from pathlib import Path

import bpy

import bake
import pack
from shapes import join, polish


def called():
    args = sys.argv[sys.argv.index('--') + 1:]
    return Path(args[0]), args[1:] == ['draft']


def shown(paints):
    for paint in paints:
        links = paint.links
        paint.show('normal')
        parting = paint.nodes.new('ShaderNodeSeparateColor')
        links.new(paint.ways['surface'], parting.inputs[0])
        paint.join(paint.ways['color'], paint.shader.inputs['Base Color'])
        links.new(parting.outputs[1], paint.shader.inputs['Roughness'])
        links.new(parting.outputs[2], paint.shader.inputs['Metallic'])


def work(name, made, paints, marks, notes, pivots, shares=None, seen=None, facts=None, side=2048, samples=24, angle=38):
    out, draft = called()
    parts = {key: polish(join(key, items), angle) for key, items in made.items()}
    for key, item in parts.items():
        item.data.calc_loop_triangles()
        spots = [vert.co * 1000 for vert in item.data.vertices]
        print('part', key, len(item.data.loop_triangles), *(f'{min(spot[k] for spot in spots):.0f}..{max(spot[k] for spot in spots):.0f}' for k in range(3)), flush=True)
    if draft:
        shown(paints)
        bpy.ops.wm.save_as_mainfile(filepath=str(out))
        sys.exit()
    items = list(parts.values())
    bake.unwrap(items, shares or {})
    images = bake.bake(items, paints, side, seen or {}, samples)
    if facts:
        notes = {**notes, 'facts': json.dumps(facts)}
    pack.ship(out, parts, pivots, marks, notes, pack.finish(name, images['color'], images['normal'], images['surface']))
