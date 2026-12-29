import json
import struct

import numpy as np

KINDS = {5120: np.int8, 5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
SIZES = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def opened(path, hand):
    data = path.read_bytes()
    size = struct.unpack('<I', data[12:16])[0]
    page, blob = json.loads(data[20:20 + size]), data[28 + size:]

    def column(number):
        spec = page['accessors'][number]
        view = page['bufferViews'][spec['bufferView']]
        kind, wide = np.dtype(KINDS[spec['componentType']]), SIZES[spec['type']]
        start = view.get('byteOffset', 0) + spec.get('byteOffset', 0)
        return np.ndarray((spec['count'], wide), kind, blob, start, (view.get('byteStride') or wide * kind.itemsize, kind.itemsize)).astype(float)

    part = page['meshes'][next(node['mesh'] for node in page['nodes'] if node['name'] == 'L')]['primitives'][0]
    turned = lambda rows: np.stack([rows[:, 0], -rows[:, 2], rows[:, 1]], 1)
    spots = hand.into(turned(column(part['attributes']['POSITION'])) / 100)
    facing = turned(column(part['attributes']['NORMAL'])) @ hand.turn
    facing /= np.linalg.norm(facing, axis=1, keepdims=True)
    uv = column(part['attributes']['TEXCOORD_0']) / 65535
    return spots, facing, np.stack([uv[:, 0], 1 - uv[:, 1]], 1), column(part['indices']).astype(int).reshape(-1, 3)
