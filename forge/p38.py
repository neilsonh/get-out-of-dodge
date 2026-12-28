import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import pack

source, out = map(Path, sys.argv[sys.argv.index('--') + 1:])
MM = 0.001
PARTS = {'body': 'pistol_a', 'action': 'slide_a', 'trigger': 'trigger_a', 'hammer': 'hammer_a', 'mag': 'magazine_empty', 'rounds': 'magazine_loaded'}
SHIFT = [14 * MM, 0, 18 * MM]
SEATED = 0.1

pack.clear()
bpy.ops.import_scene.gltf(filepath=str(source))
found = {name: bpy.data.objects[f'service_pistol_{held}'] for name, held in PARTS.items()}
pivots = {name: found[name].matrix_world.translation.copy() for name in ('trigger', 'hammer')}


def island(face):
    seen, open_ = {face}, [face]
    while open_:
        for edge in open_.pop().edges:
            for near in edge.link_faces:
                if near not in seen:
                    seen.add(near)
                    open_.append(near)
    return seen


loose = bmesh.new()
loose.from_mesh(found['rounds'].data)
bmesh.ops.remove_doubles(loose, verts=loose.verts, dist=1e-6)
left, shells = set(loose.faces), []
while left:
    piece = island(next(iter(left)))
    left -= piece
    shells.append(piece)
rest = [face for piece in shells if len(piece) != 800 for face in piece]
bmesh.ops.delete(loose, geom=rest, context='FACES')
loose.to_mesh(found['rounds'].data)

found['mag'].location.z = found['rounds'].location.z
for name in ('mag', 'rounds'):
    found[name].location.x += SEATED
bpy.context.view_layer.update()

images = {name: next(image for image in bpy.data.images if f'_{name}_' in image.filepath or f'_{name}_' in image.name) for name in ('diff', 'nor_gl', 'arm')}
held = {name: pack.pixels(image) for name, image in images.items()}


def spread(plane, reach):
    for axis in (0, 1):
        total = np.cumsum(np.concatenate([np.repeat(np.take(plane, [0], axis), reach + 1, axis), plane, np.repeat(np.take(plane, [-1], axis), reach, axis)], axis), axis)
        size = plane.shape[axis]
        plane = (np.take(total, range(2 * reach + 1, size + 2 * reach + 1), axis) - np.take(total, range(size), axis)) / (2 * reach + 1)
    return plane


def unclouded(color, metal):
    tone = color[:, :, :3].mean(axis=2)
    broad = spread(spread(tone, 14), 14)
    calm = tone - np.maximum(0, broad - 0.34) * 0.85 * (metal > 0.5) * (np.abs(tone - broad) < 0.16)
    color[:, :, :3] *= (np.maximum(calm, 0.08) / np.maximum(tone, 0.02))[:, :, None].clip(0, 1)
    return color


held['diff'] = unclouded(held['diff'], held['arm'][:, :, 2])
used = pack.covered(found.values(), held['diff'].shape[0])
color, normal, surface = [pack.picture(name, pack.quieted(held[key], used), key != 'diff') for name, key in (('color', 'diff'), ('normal', 'nor_gl'), ('surface', 'arm'))]
marks = {
    'finger': (63 * MM, 0, 20 * MM), 'rightGrip': (-10 * MM, 0, -7 * MM), 'magazine': (0, 0, -40 * MM), 'leftGrip': (26 * MM, 12 * MM, -22 * MM), 'muzzle': (174 * MM, 0, 62.3 * MM), 'ejection': (40 * MM, -12 * MM, 68 * MM),
    'sights': (-7 * MM, 0, 78 * MM), 'pull': (-10 * MM, 0, 94 * MM),
}
notes = {'style': 'slide', 'stroke': 32 * MM, 'low': True, 'pull': 'over'}
pack.ship(out, found, pivots, marks, notes, pack.finish('p38', color, normal, surface), SHIFT)
print('used', used.mean())
