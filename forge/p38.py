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


def even(color, left, top, right, bottom):
    area = color[len(color) - bottom:len(color) - top, left:right]
    tone = area[:, :, :3].mean(axis=2)
    fine = tone - spread(spread(tone, 7), 7)
    calm = 0.27 + fine * (np.abs(fine) < 0.14) * 0.8
    dull = tone[:, :, None] < 0.62
    tint = np.array([1.0, 0.985, 0.955])
    area[:, :, :3] = np.where(dull, calm[:, :, None] * tint, area[:, :, :3])


def eight(maps, x, y, reach):
    rows, columns = slice(-y - reach - 1 + 2048, 2048 - y + reach), slice(x - reach, x + reach + 1)
    ways = maps['nor_gl'][rows, columns].copy()
    turned = ways[::-1, ::-1].copy()
    turned[:, :, :2] = 1 - turned[:, :, :2]
    lean = [np.abs(one[:, :, :2] - 0.5).sum(axis=2, keepdims=True) for one in (ways, turned)]
    maps['nor_gl'][rows, columns] = np.where(lean[0] >= lean[1], ways, turned)
    color, surface = maps['diff'][rows, columns].copy(), maps['arm'][rows, columns].copy()
    maps['diff'][rows, columns] = np.minimum(color, color[::-1, ::-1])
    maps['arm'][rows, columns] = np.maximum(surface, surface[::-1, ::-1])


eight(held, 1583, 1268, 6)
held['diff'] = unclouded(held['diff'], held['arm'][:, :, 2])
even(held['diff'], 1815, 1455, 1985, 2048)
even(held['diff'], 338, 416, 645, 536)
used = pack.covered(found.values(), held['diff'].shape[0])
color, normal, surface = [pack.picture(name, pack.quieted(held[key], used), key != 'diff') for name, key in (('color', 'diff'), ('normal', 'nor_gl'), ('surface', 'arm'))]
marks = {
    'finger': (63 * MM, 0, 20 * MM), 'rightGrip': (-10 * MM, 0, -7 * MM), 'magazine': (0, 0, -40 * MM), 'leftGrip': (26 * MM, 12 * MM, -22 * MM), 'muzzle': (174 * MM, 0, 62.3 * MM), 'ejection': (40 * MM, -12 * MM, 68 * MM),
    'sights': (-7 * MM, 0, 78 * MM), 'pull': (-10 * MM, 0, 94 * MM),
}
notes = {'style': 'slide', 'stroke': 32 * MM, 'low': True, 'pull': 'over'}
pack.ship(out, found, pivots, marks, notes, pack.finish('p38', color, normal, surface), SHIFT)
print('used', used.mean())
