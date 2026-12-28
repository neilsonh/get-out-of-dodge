import json
import struct
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

import pack


def corners(values, tri, uvw):
    return (values[tri] * uvw[:, :, None]).sum(1)


class Sheet:
    def __init__(self, spots, facing, faces, uv, wide, tall=None):
        self.spots, self.facing, self.faces, self.uv = spots, facing, faces, uv
        self.wide, self.tall = wide, tall or wide
        owner = np.full((self.tall, self.wide), -1)
        share = np.zeros((self.tall, self.wide, 3))
        size = np.array([self.wide, self.tall])
        for grow in (0.35, 0.0):
            for i, (a, b, c) in enumerate(uv * size):
                low = np.clip(np.floor(np.minimum(np.minimum(a, b), c) - 1), 0, size - 1).astype(int)
                high = np.clip(np.ceil(np.maximum(np.maximum(a, b), c) + 1), 1, size).astype(int)
                x, y = np.meshgrid(np.arange(low[0], high[0]) + 0.5, np.arange(low[1], high[1]) + 0.5)
                area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
                if abs(area) < 1e-9:
                    continue
                u = ((b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)) / area
                v = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / area
                w = 1 - u - v
                slack = grow / np.sqrt(abs(area))
                held = (u >= -slack) & (v >= -slack) & (w >= -slack)
                ys, xs = np.nonzero(held)
                owner[ys + low[1], xs + low[0]] = i
                share[ys + low[1], xs + low[0]] = np.stack([u, v, w], -1)[ys, xs]
        self.where = np.nonzero(owner >= 0)
        self.owner, self.share = owner[self.where], share[self.where]
        tri = faces[self.owner]
        self.at = corners(spots, tri, self.share)
        self.normal = corners(facing, tri, self.share)
        self.normal /= np.linalg.norm(self.normal, axis=1, keepdims=True)

    def frame(self):
        a, b, c = (self.spots[self.faces[:, k]] for k in range(3))
        u, v, w = (self.uv[:, k] for k in range(3))
        d1, d2, t1, t2 = b - a, c - a, v - u, w - u
        flat = np.cross(d1, d2)
        area = np.einsum('ij,ij->i', flat, flat)[:, None] + 1e-20
        g1, g2 = np.cross(d2, flat) / area, np.cross(flat, d1) / area
        across, upward = g1 * t1[:, :1] + g2 * t2[:, :1], g1 * t1[:, 1:] + g2 * t2[:, 1:]
        across, upward = across[self.owner], upward[self.owner]
        for way in (across, upward):
            way -= self.normal * np.einsum('ij,ij->i', way, self.normal)[:, None]
        most = np.maximum(np.linalg.norm(across, axis=1), np.linalg.norm(upward, axis=1))[:, None] + 1e-20
        return across / most, upward / most

    def bent(self, wanted):
        across, upward = self.frame()
        out = np.linalg.solve(np.stack([across, upward, self.normal], 2), wanted[:, :, None])[:, :, 0]
        out[:, 2] = np.maximum(out[:, 2], 0.05)
        return out / np.linalg.norm(out, axis=1, keepdims=True) * 0.5 + 0.5

    def spread(self, values, fill=None):
        values = values if values.ndim == 2 else np.repeat(values[:, None], 3, 1)
        held = np.zeros((self.tall, self.wide, values.shape[1]))
        used = np.zeros((self.tall, self.wide), bool)
        held[self.where], used[self.where] = values, True
        for _ in range(12):
            total, near = np.zeros_like(held), np.zeros(used.shape)
            for axis in (0, 1):
                for way in (1, -1):
                    total += np.roll(held * used[:, :, None], way, axis)
                    near += np.roll(used, way, axis)
            fresh = ~used & (near > 0)
            held[fresh] = total[fresh] / near[fresh][:, None]
            used |= fresh
        held[~used] = values.mean(0) if fill is None else fill
        return held


class Solid:
    def __init__(self, spots, faces):
        self.spots, self.faces = spots, faces
        self.tree = BVHTree.FromPolygons(spots.tolist(), faces.tolist())
        a, b, c = (spots[faces[:, k]] for k in range(3))
        flat = np.cross(b - a, c - a)
        self.facing = np.zeros_like(spots)
        for k in range(3):
            np.add.at(self.facing, faces[:, k], flat)
        self.facing /= np.linalg.norm(self.facing, axis=1, keepdims=True) + 1e-20

    def nearest(self, points):
        out, facing = np.empty_like(points), np.empty_like(points)
        owner = np.empty(len(points), int)
        for i, point in enumerate(points.tolist()):
            at, _, face, _ = self.tree.find_nearest(point)
            out[i], owner[i] = at, face
        a, b, c = (self.spots[self.faces[owner, k]] for k in range(3))
        v0, v1, v2 = b - a, c - a, out - a
        dot = lambda p, q: np.einsum('ij,ij->i', p, q)
        base = dot(v0, v0) * dot(v1, v1) - dot(v0, v1) ** 2 + 1e-24
        v = (dot(v1, v1) * dot(v2, v0) - dot(v0, v1) * dot(v2, v1)) / base
        w = (dot(v0, v0) * dot(v2, v1) - dot(v0, v1) * dot(v2, v0)) / base
        share = np.stack([1 - v - w, v, w], 1)
        facing = corners(self.facing, self.faces[owner], share)
        return out, facing / (np.linalg.norm(facing, axis=1, keepdims=True) + 1e-20), owner, share

    def shut(self, points, facing, reach, rays=40, lift=0.002):
        turn = np.arange(rays) * 2.39996
        high = np.sqrt((np.arange(rays) + 0.5) / rays)
        round_ = np.stack([np.cos(turn) * high, np.sin(turn) * high, np.sqrt(1 - high ** 2)], 1)
        side = np.cross(facing, np.where(np.abs(facing[:, :1]) > 0.9, [[0, 1, 0]], [[1, 0, 0]]))
        side /= np.linalg.norm(side, axis=1, keepdims=True)
        over = np.cross(facing, side)
        out = np.empty(len(points))
        for i, point in enumerate(points):
            start = tuple(point + facing[i] * lift)
            lit = 0
            for way in round_ @ np.stack([side[i], over[i], facing[i]]):
                far = self.tree.ray_cast(start, tuple(way), reach)[3]
                lit += 1 if far is None else far / reach
            out[i] = lit / rays
        return out


def webp(name, held, quality, plain=True):
    folder = Path(tempfile.mkdtemp())
    image = pack.picture(name, np.concatenate([held[:, :, :3], np.ones((*held.shape[:2], 1))], 2), plain)
    settings = bpy.context.scene.render.image_settings
    settings.file_format, settings.quality, settings.color_mode = 'WEBP', quality, 'RGB'
    bpy.context.scene.view_settings.view_transform = 'Standard'
    image.filepath_raw, image.file_format = str(folder / 'image.webp'), 'WEBP'
    image.save(filepath=str(folder / 'image.webp'), quality=quality)
    data = (folder / 'image.webp').read_bytes()
    (folder / 'image.webp').unlink()
    folder.rmdir()
    return data


def ship(out, parts, pictures, extras):
    held, views, accessors = bytearray(), [], []

    def add(data, target=None):
        while len(held) % 4:
            held.append(0)
        views.append({'buffer': 0, 'byteOffset': len(held), 'byteLength': len(data), **({'target': target} if target else {})})
        held.extend(data)
        return len(views) - 1

    def attribute(values, kind, code, normalized=False, target=34962):
        values = np.ascontiguousarray(values)
        count = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[kind]
        item = {'bufferView': add(values.tobytes(), target), 'componentType': code, 'count': values.size // count, 'type': kind}
        if normalized:
            item['normalized'] = True
        if code == 5126 and kind == 'VEC3':
            item['min'], item['max'] = values.reshape(-1, 3).min(0).tolist(), values.reshape(-1, 3).max(0).tolist()
        accessors.append(item)
        return len(accessors) - 1

    images = [{'bufferView': add(data), 'mimeType': 'image/webp', 'name': name} for name, data in pictures.items()]
    meshes, nodes = [], []
    for name, part in parts.items():
        normal = np.round(np.concatenate([part['normal'], np.zeros((len(part['normal']), 1))], 1) * 127).astype(np.int8)
        attributes = {
            'POSITION': attribute(part['position'].astype(np.float32), 'VEC3', 5126),
            'NORMAL': attribute(normal, 'VEC3', 5120, True),
            'TEXCOORD_0': attribute(np.round(np.clip(part['uv'], 0, 1) * 65535).astype(np.uint16), 'VEC2', 5123, True),
        }
        if 'joints' in part:
            attributes['JOINTS_0'] = attribute(part['joints'].astype(np.uint8), 'VEC4', 5121)
            attributes['WEIGHTS_0'] = attribute(part['weights'].astype(np.uint8), 'VEC4', 5121, True)
        if 'trait' in part:
            attributes['COLOR_0'] = attribute(np.round(part['trait'] * 255).astype(np.uint8), 'VEC4', 5121, True)
        if 'tangent' in part:
            attributes['TANGENT'] = attribute(np.round(part['tangent'] * 127).astype(np.int8), 'VEC4', 5120, True)
        views[accessors[attributes['NORMAL']]['bufferView']]['byteStride'] = 4
        accessors[attributes['NORMAL']]['count'] = len(part['normal'])
        primitive = {'attributes': attributes, 'indices': attribute(part['index'].astype(np.uint16 if len(part['position']) < 65536 else np.uint32), 'SCALAR', 5123 if len(part['position']) < 65536 else 5125, target=34963), 'material': 0}
        meshes.append({'name': name, 'primitives': [primitive]})
        nodes.append({'name': name, 'mesh': len(meshes) - 1})
    names = list(pictures)
    texture = lambda name: {'index': names.index(name)}
    material = {'name': 'cloth', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 1}}
    if 'color' in names:
        material['pbrMetallicRoughness']['baseColorTexture'] = texture('color')
    if 'normal' in names:
        material['normalTexture'] = texture('normal')
    if 'surface' in names:
        material['pbrMetallicRoughness']['metallicRoughnessTexture'] = material['occlusionTexture'] = texture('surface')
    root = {'name': 'root', 'children': list(range(len(nodes))), 'extras': extras}
    head = {
        'asset': {'version': '2.0'}, 'extensionsUsed': ['EXT_texture_webp', 'KHR_mesh_quantization'], 'extensionsRequired': ['EXT_texture_webp', 'KHR_mesh_quantization'],
        'scene': 0, 'scenes': [{'nodes': [len(nodes)]}], 'nodes': [*nodes, root], 'meshes': meshes, 'materials': [material],
        'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}],
        'images': images, 'textures': [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': i}}} for i in range(len(images))],
        'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(held)}],
    }
    text = json.dumps(head, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    held.extend(b'\0' * (-len(held) % 4))
    Path(out).write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(held)) + struct.pack('<II', len(text), 0x4E4F534A) + text + struct.pack('<II', len(held), 0x004E4942) + bytes(held))
