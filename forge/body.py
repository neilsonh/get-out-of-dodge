import math

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

SIDES = ('L', 'R')
HELPERS = (('Elbow', 'UpperArm', 'Forearm'), ('Knee', 'Thigh', 'Calf'), ('Shoulder', 'Clavicle', 'UpperArm'), ('Twist1', 'Forearm', 'Forearm'), ('Twist2', 'Forearm', 'Forearm'))
POINT = {'Elbow': 0.011, 'Knee': 0.008}


def tidy(name):
    return ''.join(letter for letter in name if letter.isalnum()).replace('Bip01', '')


def smoothstep(low, high, value):
    part = np.clip((value - low) / (high - low), 0, 1)
    return part * part * (3 - 2 * part)


def spin(axis, angle):
    x, y, z = np.asarray(axis, float) / np.linalg.norm(axis)
    c, s = math.cos(angle), math.sin(angle)
    return np.array([[c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s], [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s], [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)]])


class Body:
    def __init__(self, path):
        bpy.ops.import_scene.fbx(filepath=str(path))
        rig = next(item for item in bpy.data.objects if item.type == 'ARMATURE')
        skin = next(item for item in bpy.data.objects if item.type == 'MESH')
        mesh = skin.data
        mesh.calc_loop_triangles()
        self.spots = np.array([skin.matrix_world @ vert.co for vert in mesh.vertices])
        self.faces = np.array([tri.vertices for tri in mesh.loop_triangles])
        self.paint = np.array([mesh.polygons[tri.polygon_index].material_index for tri in mesh.loop_triangles])
        uv = np.array([loop.uv for loop in mesh.uv_layers.active.data])
        self.uv = uv[np.array([tri.loops for tri in mesh.loop_triangles])]
        self.bones = {}
        for bone in rig.data.bones:
            held = np.array(rig.matrix_world @ bone.matrix_local)
            held[:3, :3] /= np.linalg.norm(held[:3, :3], axis=0)
            self.bones[tidy(bone.name)] = held
        self.names = list(self.bones)
        for side in SIDES:
            for part, _, like in HELPERS:
                self.bones[side + part] = self.bones[side + like].copy()
                self.names.append(side + part)
        plain = np.zeros((len(self.spots), len(self.names)))
        groups = {group.index: self.names.index(tidy(group.name)) for group in skin.vertex_groups}
        for vert in mesh.vertices:
            for held in vert.groups:
                plain[vert.index, groups[held.group]] += held.weight
        self.plain = plain / plain.sum(1, keepdims=True)
        self.weights = self.split(self.spots, self.plain)
        for item in list(bpy.data.objects):
            bpy.data.objects.remove(item)

    def index(self, name):
        return self.names.index(name)

    def at(self, name):
        return self.bones[name][:3, 3]

    def depth(self, spots, name, end):
        turn, spot = self.bones[name][:3, :3], self.at(name)
        return ((spots - spot) @ turn)[:, 0] / np.linalg.norm(self.at(end) - spot)

    def along(self, spots, side):
        upper = self.depth(spots, f'{side}UpperArm', f'{side}Forearm')
        return np.where(upper <= 1, upper, 1 + np.maximum(0, self.depth(spots, f'{side}Forearm', f'{side}Hand')))

    def split(self, spots, plain):
        out = plain.copy()

        def move(source, goal, amount):
            amount = np.maximum(amount, 0)
            out[:, self.index(source)] -= amount
            out[:, self.index(goal)] += amount

        for side in SIDES:
            for top, low, joint in (('UpperArm', 'Forearm', 'Elbow'), ('Thigh', 'Calf', 'Knee')):
                both = np.minimum(out[:, self.index(side + top)], out[:, self.index(side + low)])
                move(side + top, side + joint, both)
                move(side + low, side + joint, both)
            arm = out[:, self.index(f'{side}Forearm')].copy()
            far = np.clip((self.depth(spots, f'{side}Forearm', f'{side}Hand') - 0.12) / 0.8, 0, 1) * 2
            move(f'{side}Forearm', f'{side}Twist1', arm * np.where(far <= 1, far, 2 - far))
            move(f'{side}Forearm', f'{side}Twist2', arm * np.maximum(0, far - 1))
            upper = self.depth(spots, f'{side}UpperArm', f'{side}Forearm')
            move(f'{side}UpperArm', f'{side}Shoulder', out[:, self.index(f'{side}UpperArm')] * np.clip(1 - upper * 1.5, 0, 1))
        return out

    def turns(self, elbow=0.0, knee=0.0):
        moved = {name: np.eye(4) for name in self.names}

        def about(spot, turn, shift=0):
            held = np.eye(4)
            held[:3, :3] = turn
            held[:3, 3] = spot - turn @ spot + shift
            return held

        for side in SIDES:
            for low, joint, angle, parts in (('Forearm', 'Elbow', elbow, ('Hand', 'Finger', 'Twist')), ('Calf', 'Knee', knee, ('Foot', 'Toe'))):
                if not angle:
                    continue
                own = self.bones[side + low]
                axis, spot = own[:3, 2], own[:3, 3]
                whole = about(spot, spin(axis, -angle))
                for name in self.names:
                    if name == side + low or name.startswith(tuple(side + part for part in parts)):
                        moved[name] = whole
                over = self.bones[side + ('UpperArm' if low == 'Forearm' else 'Thigh')][:3, 1]
                moved[side + joint] = about(spot, spin(axis, -angle / 2), over * math.sin(angle / 2) * POINT[joint])
        return np.array([moved[name] for name in self.names])

    def nearest(self, spots, keep=None):
        faces = self.faces if keep is None else self.faces[keep]
        tree = BVHTree.FromPolygons(self.spots.tolist(), faces.tolist())
        out = np.zeros((len(spots), len(self.names)))
        gaps = np.zeros(len(spots))
        for i, spot in enumerate(spots.tolist()):
            at, _, face, gap = tree.find_nearest(spot)
            a, b, c = faces[face]
            pa, pb, pc = self.spots[a], self.spots[b], self.spots[c]
            v0, v1, v2 = pb - pa, pc - pa, np.array(at) - pa
            d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
            base = d00 * d11 - d01 * d01 or 1e-12
            v, w = (d11 * d20 - d01 * d21) / base, (d00 * d21 - d01 * d20) / base
            out[i] = self.plain[a] * (1 - v - w) + self.plain[b] * v + self.plain[c] * w
            gaps[i] = gap
        return np.maximum(out, 0) / np.maximum(out, 0).sum(1, keepdims=True), gaps
