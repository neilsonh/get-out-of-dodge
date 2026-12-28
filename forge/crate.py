import json
import struct
import tempfile
from pathlib import Path

import bpy
import numpy as np
from fittings import nave, perch

GRAIN = 0.0001


def webp(held):
    tall, wide = held.shape[:2]
    image = bpy.data.images.new('sheet', wide, tall, alpha=False)
    image.colorspace_settings.name = 'Non-Color'
    image.pixels.foreach_set(held[::-1].astype(np.float32).ravel())
    scene = bpy.context.scene
    settings = scene.render.image_settings
    settings.file_format, settings.color_mode, settings.quality = 'WEBP', 'RGB', 100
    scene.view_settings.view_transform = 'Raw'
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / 'sheet.webp'
        image.save_render(str(path), scene=scene)
        return path.read_bytes()


class Crate:
    def __init__(self):
        self.held, self.views, self.accessors = bytearray(), [], []

    def view(self, data, target=None, stride=None):
        while len(self.held) % 4:
            self.held.append(0)
        self.views.append({'buffer': 0, 'byteOffset': len(self.held), 'byteLength': len(data), **({'target': target} if target else {}), **({'byteStride': stride} if stride else {})})
        self.held += data
        return len(self.views) - 1

    def put(self, values, kind, normalized=False, bounds=False, index=False):
        codes = {'i1': 5120, 'u1': 5121, 'i2': 5122, 'u2': 5123, 'u4': 5125}
        width = values.shape[1] if values.ndim > 1 else 1
        values = values.astype(f'<{kind}')
        rest = (-values.itemsize * width) % 4 if not index else 0
        rows = values.reshape(len(values), -1)
        data = np.pad(rows.view('u1').reshape(len(rows), -1), ((0, 0), (0, rest))).tobytes() if rest else rows.tobytes()
        view = self.view(data, 34963 if index else 34962, None if index else values.itemsize * width + rest)
        self.accessors.append({'bufferView': view, 'componentType': codes[kind], 'count': len(values), 'type': ('SCALAR', 'VEC2', 'VEC3', 'VEC4')[width - 1], **({'normalized': True} if normalized else {}), **({'min': values.min(axis=0).tolist(), 'max': values.max(axis=0).tolist()} if bounds else {})})
        return len(self.accessors) - 1


def slim(part):
    points = np.round(part['points'] / GRAIN).astype(int)
    normals = np.round(part['normals'] * 127).astype(int)
    shade = part['open'][:, None]
    colors = part['colors'].copy()
    colors[:, :3] *= shade
    colors = np.round(np.clip(colors, 0, 1) ** np.array([1 / 2, 1 / 2, 1 / 2, 1]) * 255).astype(int)
    spots = np.round(np.clip(part['spots'], 0, 1) * 65535).astype(int)
    _, kept, back = np.unique(np.column_stack([points, normals, colors, spots]), axis=0, return_index=True, return_inverse=True)
    faces = back.reshape(-1)[part['faces']]
    faces = faces[(faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 0] != faces[:, 2])]
    return points[kept], normals[kept], colors[kept], spots[kept], faces


def ship(out, spec, levels, picture, chart, coat=None):
    crate = Crate()
    nodes, meshes = [], []
    for level, kinds in enumerate(levels):
        for kind, part in kinds.items():
            points, normals, colors, spots, faces = slim(part)
            attributes = {'POSITION': crate.put(points, 'i2', bounds=True), 'NORMAL': crate.put(normals, 'i1', True), 'COLOR_0': crate.put(colors, 'u1', True)}
            if kind != 'glass':
                attributes['TEXCOORD_0'] = crate.put(spots, 'u2', True)
            meshes.append({'name': f'{kind}{level}', 'primitives': [{'attributes': attributes, 'indices': crate.put(faces.reshape(-1), 'u2' if len(points) < 65536 else 'u4', index=True), **({'material': 0} if kind == 'paint' else {})}]})
            nodes.append({'name': f'{kind}{level}', 'mesh': len(meshes) - 1, 'scale': [GRAIN] * 3})
    pictures = [webp(picture)] + ([webp(coat)] if coat is not None else [])
    images = [{'bufferView': crate.view(data), 'mimeType': 'image/webp'} for data in pictures]
    nodes.append({'name': 'car', 'children': list(range(len(nodes))), 'extras': {'hub': [round(float(value), 4) for value in nave(spec)], 'axles': list(spec['axles']), **perch(spec)}})
    held = {
        'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': [len(nodes) - 1]}], 'nodes': nodes, 'meshes': meshes, 'accessors': crate.accessors, 'images': images,
        'textures': [{'extensions': {'EXT_texture_webp': {'source': i}}} for i in range(len(images))],
        'materials': [{'name': 'paint', 'normalTexture': {'index': 0}, **({'pbrMetallicRoughness': {'baseColorTexture': {'index': 1}}} if coat is not None else {})}],
        'extensionsUsed': ['KHR_mesh_quantization', 'EXT_texture_webp'], 'extensionsRequired': ['KHR_mesh_quantization', 'EXT_texture_webp'],
    }
    while len(crate.held) % 4:
        crate.held.append(0)
    held['bufferViews'], held['buffers'] = crate.views, [{'byteLength': len(crate.held)}]
    text = json.dumps(held, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(text) + 8 + len(crate.held)) + struct.pack('<II', len(text), 0x4E4F534A) + text + struct.pack('<II', len(crate.held), 0x004E4942) + crate.held)
    print(out.name, round(out.stat().st_size / 1024), 'KB', [round(len(data) / 1024) for data in pictures], flush=True)
