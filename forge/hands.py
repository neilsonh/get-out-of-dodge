import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import bmesh
import bpy
import numpy as np

import pack
import sheet
from body import Body
from field import smoothstep
from hand import DIGITS, Hand, TIPS
from skin import Skin

HERE = Path(__file__).parent
PEOPLE = HERE.parent / 'towns/shared/people'
OUT = HERE.parent / 'game/src/worn/hands.glb'
END = -12.0
JOINTS = ('', '1', '2')


def item(name, points, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points.tolist(), [], [tuple(map(int, face)) for face in faces])
    held = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(held)
    bpy.ops.object.select_all(action='DESELECT')
    held.select_set(True)
    bpy.context.view_layer.objects.active = held
    return held


def triangles(quads):
    return np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]])


def slim(hand, count):
    points, faces = hand.surface(0.17)
    held = item('slim', points, faces)
    bpy.ops.object.quadriflow_remesh(use_preserve_boundary=False, smooth_normals=False, mode='FACES', target_faces=count, seed=1)
    grid = bmesh.new()
    grid.from_mesh(held.data)
    bmesh.ops.bisect_plane(grid, geom=grid.verts[:] + grid.edges[:] + grid.faces[:], plane_co=(END, 0, 0), plane_no=(1, 0, 0), clear_inner=True, dist=0.05)
    bmesh.ops.triangulate(grid, faces=[face for face in grid.faces if len(face.verts) != 4])
    bmesh.ops.recalc_face_normals(grid, faces=grid.faces)
    grid.to_mesh(held.data)
    grid.free()
    return held


def sides(held, hand):
    mesh = held.data
    middle = np.array([face.center for face in mesh.polygons])
    facing = np.array([face.normal for face in mesh.polygons])
    fars = np.array([hand.digit(middle, digit) for digit in range(5)])
    own = fars.argmin(0)
    finger = fars.min(0) < np.minimum(hand.core(middle), hand.arm(middle)) + 0.05
    value = np.zeros(len(middle))
    for digit in range(5):
        for joint in range(3):
            local = hand.local(middle, digit, joint)
            use = finger & (own == digit) & (local[:, 0] > (-9 if joint == 0 else 0))
            value[use] = local[use, 1] - 0.05
    value[~finger] = (facing[~finger, 1] * 1.2 + (middle[~finger, 1] - np.interp(middle[~finger, 0], [-8, 0, 8], [0.7, 0.3, 0.45])))
    near = [[] for _ in middle]
    edges = {}
    for face in mesh.polygons:
        for key in face.edge_keys:
            edges.setdefault(key, []).append(face.index)
    for pair in edges.values():
        if len(pair) == 2:
            near[pair[0]].append(pair[1])
            near[pair[1]].append(pair[0])
    label = value > 0
    for _ in range(6):
        label = np.array([label[i] if len(row) < 3 else (sum(label[row]) + 0.5 * label[i] + 0.0) > (len(row) + 0.5) / 2 for i, row in enumerate(near)])
    for wanted in (True, False):
        group = np.full(len(middle), -1)
        count = 0
        for i in np.nonzero(label == wanted)[0]:
            if group[i] >= 0:
                continue
            stack = [i]
            group[i] = count
            while stack:
                for other in near[stack.pop()]:
                    if label[other] == wanted and group[other] < 0:
                        group[other] = count
                        stack.append(other)
            count += 1
        if count > 1:
            big = np.bincount(group[group >= 0]).argmax()
            label[(group >= 0) & (group != big)] = not wanted
    return label, edges


def unwrap(held, hand):
    label, edges = sides(held, hand)
    mesh = held.data
    for edge in mesh.edges:
        pair = edges[edge.key]
        edge.use_seam = bool(len(pair) == 2 and label[pair[0]] != label[pair[1]])
    mesh.uv_layers.new(name='uv')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='MINIMUM_STRETCH', iterations=60, margin=0.004)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=0.006, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    return label


def weigh(hand, spots, facing):
    names = ['Hand', 'Twist1', 'Twist2'] + [f'Finger{digit}{joint}{half}' for digit in range(5) for joint in JOINTS for half in ('', 'Mid')]
    out = np.zeros((len(spots), len(names)))
    fars = np.array([hand.digit(spots, digit) for digit in range(5)])
    core = np.minimum(hand.core(spots), hand.arm(spots))
    own = 1 / np.maximum(fars - fars.min(0) + 0.06, 0.06) ** 3
    own /= own.sum(0)
    left = np.ones(len(spots))
    for digit in range(5):
        thumb = digit == 0
        root = hand.local(spots, digit, 0)
        under = smoothstep(-0.4, 0.8, root[:, 1])
        if thumb:
            part = smoothstep(-1.0, 1.6, root[:, 0]) * smoothstep(2.6, 0.5, fars[0])
            bend = 0.75
        else:
            part = root[:, 0] - under * 0.55
            bend = 0.75
        steps = [part] if thumb else [smoothstep(-bend, bend, part)]
        for joint in (1, 2):
            local = hand.local(spots, digit, joint)
            reach = (0.62 if joint == 1 else 0.5) * (1.2 if thumb else 1)
            steps.append(smoothstep(-reach, reach, local[:, 0] + local[:, 1] * 0.0))
        share = own[digit] if not thumb else np.maximum(own[0], smoothstep(1.2, 0.1, fars[0]) * (own[1:].max(0) < 0.9))
        reached = share
        amounts = []
        for joint, step in enumerate(steps):
            rigid, half = np.maximum(0, 2 * step - 1), 1 - np.abs(2 * step - 1)
            amounts.append((rigid * reached, half * reached))
            reached = rigid * reached
        for joint, (rigid, half) in enumerate(amounts):
            onward = 0
            if joint < 2:
                after = steps[joint + 1]
                onward = 1 - np.maximum(0, 1 - 2 * after)
            out[:, names.index(f'Finger{digit}{JOINTS[joint]}')] += rigid * (1 - onward)
            out[:, names.index(f'Finger{digit}{JOINTS[joint]}Mid')] += half
    total = out.sum(1)
    out /= np.maximum(total, 1)[:, None]
    left = np.clip(1 - total, 0, 1)
    wrist = smoothstep(-3.2, 1.6, spots[:, 0])
    far = smoothstep(-13.5, -4.0, spots[:, 0])
    out[:, 0] += left * wrist
    out[:, 2] += left * (1 - wrist) * far
    out[:, 1] += left * (1 - wrist) * (1 - far)
    return names, out


def smoothed(weights, edges, rounds):
    a, b = edges.T
    for _ in range(rounds):
        total, near = np.zeros_like(weights), np.zeros(len(weights))
        np.add.at(total, a, weights[b])
        np.add.at(total, b, weights[a])
        np.add.at(near, a, 1)
        np.add.at(near, b, 1)
        weights = (weights + total / near[:, None]) / 2
    return weights


def packed(names, weights):
    order = np.argsort(-weights, axis=1)[:, :4]
    top = np.take_along_axis(weights, order, 1)
    top /= top.sum(1, keepdims=True)
    whole = np.floor(top * 255 + 0.5).astype(int)
    whole[:, 0] += 255 - whole.sum(1)
    return np.where(whole > 0, order, 0), whole


def main():
    side = int(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv and len(sys.argv) > sys.argv.index('--') + 1 else 1024
    start = time.time()
    say = lambda what: print(round(time.time() - start), what, flush=True)
    pack.clear()
    hand = Hand(Body(PEOPLE / 'player.fbx'))
    points, quads = hand.surface(0.09)
    solid = sheet.Solid(points, triangles(quads))
    say(f'high {len(points)}')
    held = slim(hand, 5600)
    mesh = held.data
    spots = np.array([vert.co for vert in mesh.vertices])
    rim = np.zeros(len(spots), bool)
    rim[np.abs(spots[:, 0] - END) < 0.02] = True
    snapped, facing, _, _ = solid.nearest(spots)
    spots = np.where(rim[:, None], spots, snapped)
    mesh.vertices.foreach_set('co', spots.astype(np.float32).ravel())
    mesh.update()
    label = unwrap(held, hand)
    say(f'slim {len(spots)} {len(mesh.polygons)}')
    names, weights = weigh(hand, spots, facing)
    weights = smoothed(weights, np.array([edge.vertices for edge in mesh.edges]), 2)
    mesh.calc_loop_triangles()
    faces = np.array([tri.vertices for tri in mesh.loop_triangles])
    loops = np.array([tri.loops for tri in mesh.loop_triangles])
    uv = np.array([loop.uv for loop in mesh.uv_layers[0].data])
    if '-p' in sys.argv:
        bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1])
        return
    page = sheet.Sheet(spots, facing, faces, uv[loops], side)
    say(f'texels {len(page.at)}')
    at, normal, owner, share = solid.nearest(page.at)
    shade = solid.shut(points, solid.facing, 2.2, 32, 0.03)
    shut = sheet.corners(shade[:, None], solid.faces[owner], share)[:, 0]
    say('shade')
    skin = Skin(hand, TIPS)
    side_ = np.cross(normal, np.where(np.abs(normal[:, :1]) > 0.9, [[0, 1, 0]], [[1, 0, 0]]))
    side_ /= np.linalg.norm(side_, axis=1, keepdims=True)
    over = np.cross(normal, side_)
    tone, rough, thin, bent = np.empty_like(at), np.empty(len(at)), np.empty(len(at)), np.empty_like(at)
    dip = np.empty(len(at))
    near = 0.012
    for i in range(0, len(at), 60000):
        part = slice(i, i + 60000)
        read = skin.read(at[part], normal[part])
        height, extra = skin.detail(read)
        slopes = [(skin.detail(skin.read(at[part] + way[part] * near, normal[part]))[0] - height) / near for way in (side_, over)]
        bent[part] = normal[part] - side_[part] * slopes[0][:, None] - over[part] * slopes[1][:, None]
        dip[part] = np.clip(1 - extra['fold'] * 0.5, 0, 1)
        tone[part], rough[part], thin[part] = skin.paint(read, extra, shut[part])
    bent /= np.linalg.norm(bent, axis=1, keepdims=True)
    say('skin')
    pictures = {
        'color': sheet.webp('color', page.spread(tone), 90, False),
        'normal': sheet.webp('normal', page.spread(page.bent(bent), np.array([0.5, 0.5, 1.0])), 92),
        'surface': sheet.webp('surface', page.spread(np.stack([shut ** 1.1 * dip, rough, thin], 1)), 85),
    }
    corner = {}
    order, index = [], []
    for face, row in zip(faces.ravel(), loops.ravel()):
        key = (int(face), *np.round(uv[row], 5))
        if key not in corner:
            corner[key] = len(order)
            order.append((face, row))
        index.append(corner[key])
    order = np.array(order)
    joints, whole = packed(names, weights)
    parts = {}
    for flip, name in ((1, 'L'), (-1, 'R')):
        tucked = spots * [1, 0, 0] + spots * [0, 1, 1] * (1 - 0.3 * smoothstep(-2.7, -4.4, spots[:, 0]))[:, None]
        world = hand.out(tucked)[order[:, 0]]
        out = facing[order[:, 0]] @ hand.turn.T
        turned = lambda held: np.stack([held[:, 0] * flip, held[:, 2], -held[:, 1]], 1)
        tri = np.array(index).reshape(-1, 3)
        parts[name] = {'position': turned(world) * 100, 'normal': turned(out), 'uv': np.stack([uv[order[:, 1], 0], 1 - uv[order[:, 1], 1]], 1), 'joints': joints[order[:, 0]], 'weights': whole[order[:, 0]], 'index': (tri if flip > 0 else tri[:, ::-1]).ravel()}
    OUT.parent.mkdir(exist_ok=True)
    sheet.ship(OUT, parts, pictures, {'bones': names})
    say(f'{len(index) // 3} triangles, {OUT.stat().st_size} bytes')


main()
