import sys
from pathlib import Path

import bpy
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).parent))
import pack

name, source, out = sys.argv[sys.argv.index('--') + 1:]
SIDE = 1024
PLACES = {
    'sword': Matrix(((-1, 0, 0, 0), (0, -1, 0, 0), (0, 0, 1, 0.061), (0, 0, 0, 1))),
    'guitar': Matrix(((0, 1, 0, 0.015), (1, 0, 0, 0), (0, 0, -1, 0.365), (0, 0, 0, 1))),
}

THICK = {'sword': (0.072, 0.086, 1.55)}

pack.clear()
bpy.ops.import_scene.gltf(filepath=source)
item = next(held for held in bpy.data.objects if held.type == 'MESH')
item.data.transform(PLACES[name] @ item.matrix_world)
item.matrix_world = Matrix.Identity(4)
if name in THICK:
    low, high, most = THICK[name]
    for vert in item.data.vertices:
        vert.co.y *= 1 + (most - 1) * max(0, min(1, (vert.co.z - low) / (high - low)))
images = {}
for part, key in (('color', '_diff_'), ('normal', '_nor_gl_'), ('surface', '_arm_')):
    image = next(image for image in bpy.data.images if key in image.filepath or key in image.name)
    image.scale(SIDE, SIDE)
    images[part] = pack.picture(part, pack.pixels(image), part != 'color')
for i in range(-6, 16):
    near = [vert.co for vert in item.data.vertices if abs(vert.co.z - i * 0.05) < 0.012]
    if near:
        print('at', i * 50, [(round(min(spot[axis] for spot in near) * 1000), round(max(spot[axis] for spot in near) * 1000)) for axis in (0, 1)])
pack.ship(out, {'body': item}, {}, {}, {}, pack.finish(name, images['color'], images['normal'], images['surface']))
