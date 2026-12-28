import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

import pack
import sheet
from body import Body
from field import bump, noise, smoothstep

HERE = Path(__file__).parent
PEOPLE = HERE.parent / 'towns/shared/people'
OUT = HERE.parent / 'game/src/worn/sleeves.glb'
ROUND, LONG = 96, 120
SLIM, ROWS = 48, 74
TOP, SEWN, CUFF, END = 0.37, 0.45, 1.7, 1.9
KNIT, LIP = 0.8, 0.985
BEND = np.radians(60)
STEPS = 8
SETTLE, TURN, REST = 30, 45, 25
POINT = 0.011
RIBS = 64
BONES = ('Spine2', 'Clavicle', 'Shoulder', 'UpperArm', 'Elbow', 'Forearm', 'Twist1', 'Twist2')


class Arm:
    def __init__(self, body):
        self.body = body
        self.upper, self.fore, self.hand = (body.at('L' + name) for name in ('UpperArm', 'Forearm', 'Hand'))
        along = body.along(body.spots, 'L')
        own = [i for i, name in enumerate(body.names) if name.startswith('L') and any(part in name for part in ('Arm', 'Forearm', 'Elbow', 'Shoulder', 'Twist', 'Hand', 'Clavicle'))]
        used = (body.weights[:, own].sum(1) > 0.4) & (along > TOP - 0.15) & (along < 2.06)
        self.spots, self.depth = body.spots[used], along[used]
        self.weights = body.weights[used]
        self.t = np.linspace(TOP, END, LONG)
        self.rings(self.t)

    def line(self, t):
        t = np.asarray(t, float)[:, None]
        return np.where(t <= 1, self.upper + (self.fore - self.upper) * t, self.fore + (self.hand - self.fore) * (t - 1))

    def rings(self, t):
        axis = sum(self.line(t + shift) for shift in np.linspace(-0.22, 0.22, 9)) / 9
        ahead = np.gradient(axis, axis=0)
        ahead /= np.linalg.norm(ahead, axis=1, keepdims=True)
        shift = np.zeros_like(axis)
        for i, value in enumerate(t):
            near = np.argsort(np.abs(self.depth - value))[:48]
            shift[i] = (self.spots[near].max(0) + self.spots[near].min(0)) / 2 - axis[i]
        shift -= ahead * np.einsum('ij,ij->i', shift, ahead)[:, None]
        for _ in range(120):
            shift = (np.concatenate([shift[:1], shift[:-1]]) + 2 * shift + np.concatenate([shift[1:], shift[-1:]])) / 4
        self.center = axis + shift
        up = np.array([0, 0, 1.0]) - ahead * ahead[:, 2:]
        self.up = up / np.linalg.norm(up, axis=1, keepdims=True)
        self.side = np.cross(ahead, self.up)
        turn = np.arange(ROUND) / ROUND * 2 * np.pi
        reach = np.zeros((len(t), ROUND))
        tree = BVHTree.FromPolygons(self.body.spots.tolist(), self.body.faces.tolist())
        for i in range(len(t)):
            for k, angle in enumerate(turn):
                far = tree.ray_cast(self.center[i].tolist(), (self.up[i] * np.cos(angle) + self.side[i] * np.sin(angle)).tolist())[3]
                reach[i, k] = np.nan if far is None else far
            usual = np.nanmedian(reach[i])
            reach[i] = np.clip(np.nan_to_num(reach[i], nan=usual), usual * 0.6, usual * 1.45)
        for _ in range(40):
            reach = (2 * reach + np.concatenate([reach[:1], reach[:-1]]) + np.concatenate([reach[1:], reach[-1:]]) + np.roll(reach, 1, 1) + np.roll(reach, -1, 1)) / 6
        self.turn, self.reach = turn, reach

    def tube(self, ease):
        far = self.reach + ease
        return self.center[:, None] + self.up[:, None] * (np.cos(self.turn) * far)[:, :, None] + self.side[:, None] * (np.sin(self.turn) * far)[:, :, None]

    def weigh(self, spots):
        flat = spots.reshape(-1, 3)
        out = np.zeros((len(flat), len(BONES)))
        plain, _ = self.body.nearest(flat)
        split = self.body.split(flat, plain)
        for i, name in enumerate(self.body.names):
            part = name[1:] if name[0] == 'L' and name[1:] in (*BONES, 'Hand') else name
            part = 'Twist2' if part == 'Hand' or 'Finger' in part else part
            part = part if part in BONES else 'Spine2'
            out[:, BONES.index(part)] += split[:, i]
        out = out.reshape(*spots.shape[:2], -1)
        for _ in range(60):
            out = (2 * out + np.concatenate([out[:1], out[:-1]]) + np.concatenate([out[1:], out[-1:]]) + np.roll(out, 1, 1) + np.roll(out, -1, 1)) / 6
        t = self.t[:, None]
        low, high = smoothstep(0.66, 1.0, t), smoothstep(1.0, 1.34, t)
        far = np.clip((t - 1.12) / 0.8, 0, 1) * 2
        near = np.where(far <= 1, far, 2 - far)
        own = {'Shoulder': (1 - low) * np.clip(1 - t * 1.5, 0, 1), 'UpperArm': (1 - low) * np.clip(t * 1.5, 0, 1), 'Elbow': low - high, 'Forearm': high * np.clip(1 - far, 0, 1), 'Twist1': high * near, 'Twist2': high * np.maximum(0, far - 1)}
        smooth = np.repeat(np.concatenate([own.get(name, 0 * t) for name in BONES], 1)[:, None], ROUND, 1)
        out += (smooth - out) * smoothstep(0.45, 0.66, t)[:, :, None]
        order = np.argsort(-out, axis=2)[:, :, 4:]
        np.put_along_axis(out, order, 0, 2)
        return out / out.sum(2, keepdims=True)

    def moves(self, bend):
        turn = self.body.bones['LForearm'][:3, :3]
        out = np.repeat(np.eye(4)[None], len(BONES), 0)
        upper = self.body.bones['LUpperArm'][:3, :3]
        for name in ('Elbow', 'Forearm', 'Twist1', 'Twist2'):
            angle = -bend * (0.5 if name == 'Elbow' else 1)
            c, s = np.cos(angle), np.sin(angle)
            spin = turn @ np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]) @ turn.T
            held = out[BONES.index(name)]
            held[:3, :3] = spin
            held[:3, 3] = self.fore - spin @ self.fore + (upper[:, 1] * np.sin(bend / 2) * POINT if name == 'Elbow' else 0)
        return out

    def pose(self, spots, weights, bend):
        whole = np.einsum('...b,bij->...ij', weights, self.moves(bend))
        return np.einsum('...ij,...j->...i', whole[..., :3, :3], spots) + whole[..., :3, 3]

    def rest(self, spots, weights, bend):
        whole = np.einsum('...b,bij->...ij', weights, self.moves(bend))
        return np.linalg.solve(whole[..., :3, :3], (spots - whole[..., :3, 3])[..., None])[..., 0]


def quads(rows, wide):
    i, k = np.meshgrid(np.arange(rows - 1), np.arange(wide), indexing='ij')
    after = (k + 1) % wide
    return np.stack([i * wide + k, (i + 1) * wide + k, (i + 1) * wide + after, i * wide + after], -1).reshape(-1, 4)


def built(name, poses, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(poses[0].reshape(-1, 3).tolist(), [], faces.tolist())
    item = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(item)
    item.shape_key_add(name='0')
    for i, pose in enumerate(poses[1:], 1):
        key = item.shape_key_add(name=str(i))
        key.data.foreach_set('co', pose.astype(np.float32).ravel())
        start = SETTLE + TURN * (i - 1) / (len(poses) - 1)
        step = TURN / (len(poses) - 1)
        for frame, value in ((start, 0), (start + step, 1), *([(start + 2 * step, 0)] if i < len(poses) - 1 else [])):
            key.value = value
            key.keyframe_insert('value', frame=round(frame))
    return item


def simulated(arm, start, weights, inner):
    bends = np.linspace(0, BEND, STEPS + 1)
    faces = quads(LONG, ROUND)
    a, b, c = (start.reshape(-1, 3)[faces[:, k]] for k in range(3))
    if (np.cross(b - a, c - a) * facings(start).reshape(-1, 3)[faces[:, 0]]).sum() < 0:
        faces = faces[:, ::-1]
    body = built('body', [arm.pose(inner, weights, bend) for bend in bends], faces)
    body.modifiers.new('hit', 'COLLISION')
    body.collision.thickness_outer = 0.003
    body.collision.cloth_friction = 12
    body.collision.use_culling = True
    cloth = built('cloth', [arm.pose(start, weights, bend) for bend in bends], faces)
    step = np.linalg.norm(np.diff(start.mean(1), axis=0), axis=1)
    middle = (arm.t[1:] + arm.t[:-1]) / 2
    loose = 1 + (0.12 + 0.08 * bump(middle - 1, 0.25) + 0.12 * smoothstep(1.2, 1.6, middle)) * smoothstep(SEWN, 0.65, middle) * (1 - smoothstep(CUFF - 0.02, CUFF, middle))
    down = np.concatenate([[0], np.cumsum(step * loose)])
    far = np.linalg.norm(start - start.mean(1, keepdims=True), axis=2)
    cut = np.stack([np.repeat(down[:, None], ROUND, 1), np.cos(arm.turn) * far, np.sin(arm.turn) * far], -1)
    flat = cloth.shape_key_add(name='cut')
    flat.data.foreach_set('co', cut.astype(np.float32).ravel())
    flat.value = 0
    t = np.repeat(arm.t, ROUND)
    pin = np.maximum(1 - smoothstep(SEWN - 0.03, SEWN + 0.02, t), smoothstep(CUFF - 0.03, CUFF + 0.01, t))
    for name, values in (('pin', pin),):
        group = cloth.vertex_groups.new(name=name)
        for i, value in enumerate(values):
            group.add([i], float(value), 'REPLACE')
    made = cloth.modifiers.new('cloth', 'CLOTH')
    made.settings.quality = 10
    made.settings.mass = 0.35
    made.settings.tension_stiffness = made.settings.compression_stiffness = 22
    made.settings.shear_stiffness = 6
    made.settings.bending_stiffness = 14
    made.settings.tension_damping = made.settings.compression_damping = 8
    made.settings.bending_damping = 0.8
    made.settings.air_damping = 3
    made.settings.vertex_group_mass = 'pin'
    made.settings.pin_stiffness = 1
    made.settings.rest_shape_key = cloth.data.shape_keys.key_blocks['cut']
    made.settings.effector_weights.gravity = 0.2
    made.collision_settings.collision_quality = 5
    made.collision_settings.distance_min = 0.0015
    made.collision_settings.use_self_collision = True
    made.collision_settings.self_distance_min = 0.0014
    made.point_cache.frame_start, made.point_cache.frame_end = 1, SETTLE + TURN + REST
    kept = {}
    for frame in range(1, SETTLE + TURN + REST + 1):
        bpy.context.scene.frame_set(frame)
        print(frame, end=' ', flush=True)
        if frame in (SETTLE - 1, SETTLE + TURN + REST):
            seen = cloth.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
            held = np.empty(len(seen.vertices) * 3, np.float32)
            seen.vertices.foreach_get('co', held)
            kept[frame] = held.reshape(LONG, ROUND, 3).astype(float)
    return [kept[frame] for frame in sorted(kept)]


def grow(held, rows, wide):
    def curve(values, at, wrap):
        low = np.floor(at).astype(int)
        part = (at - low)[:, None, None]
        pick = lambda k: values[(low + k) % len(values)] if wrap else values[np.clip(low + k, 0, len(values) - 1)]
        a, b, c, d = (pick(k) for k in (-1, 0, 1, 2))
        return b + 0.5 * part * (c - a + part * (2 * a - 5 * b + 4 * c - d + part * (3 * (b - c) + d - a)))
    long = curve(held, rows, False)
    return curve(long.transpose(1, 0, 2), wide, True).transpose(1, 0, 2)


def soft(held, rounds):
    for _ in range(rounds):
        held = held.copy()
        held[1:-1] = (held[:-2] + 2 * held[1:-1] + held[2:]) / 4
        held = (np.roll(held, 1, 1) + 2 * held + np.roll(held, -1, 1)) / 4
    return held


def pressed(held, t):
    fine, broad = soft(held, 1), soft(held, 14)
    return fine + (fine - broad) * (0.55 * smoothstep(SEWN, 0.6, t) * (1 - smoothstep(CUFF - 0.08, CUFF - 0.02, t)))[:, None, None]


def creased(arm, bent, held, deep):
    near = (arm.t > 0.85) & (arm.t < 1.15)
    chord = np.linalg.norm(bent[near][-1] - bent[near][0], axis=1)
    inner = np.angle((np.exp(1j * arm.turn) * (chord.max() - chord) ** 2).sum())
    away = (arm.turn[None] - inner + np.pi) % (2 * np.pi) - np.pi
    run = np.broadcast_to((arm.t[:, None] - 1) * 27, held.shape[:2])
    place = np.stack([run, np.cos(arm.turn)[None] * 4 * np.ones_like(run), np.sin(arm.turn)[None] * 4 * np.ones_like(run)], -1).reshape(-1, 3)
    drift = lambda cell, seed: (noise(place, 1 / cell, seed).reshape(run.shape) - 0.5) * 2
    ridge = lambda phase: np.abs(np.sin(phase * np.pi)) ** 0.75 - 0.62
    round_ = np.abs(away) * 4
    warp = drift(4.5, 51) * 1.1 + drift(2.2, 52) * 0.45
    side = smoothstep(-0.5, 0.5, away + drift(3, 53) * 0.4)
    fold = lambda lean, wide, shift: ridge((run + lean * round_ + warp + shift) / wide)
    elbow = fold(0.36, 2.7, 0) * side + fold(0.46, 2.4, 1.1) * (1 - side)
    cross = fold(-0.62, 4.1, 0.6) * side + fold(-0.5, 3.7, 2) * (1 - side)
    spiral = ridge((run + away * 1.5 + warp * 1.6) / 4.6)
    hold = bump(run + 0.5, 6.2) * (0.42 + 0.58 * np.cos(away / 2) ** 2)
    ends = smoothstep(SEWN + 0.02, 0.62, arm.t) * (1 - smoothstep(CUFF - 0.12, CUFF - 0.02, arm.t))
    high = (elbow * (0.75 + 0.25 * drift(2.5, 54)) + cross * 0.4) * hold + spiral * 0.26 * (0.6 + 0.4 * drift(5, 55)) * (1 - hold * 0.7)
    return held + facings(held) * (high * ends[:, None] * deep)[:, :, None]


def facings(held):
    round_ = np.roll(held, -1, 1) - np.roll(held, 1, 1)
    long = np.gradient(held, axis=0)
    out = np.cross(long, round_)
    out /= np.linalg.norm(out, axis=2, keepdims=True) + 1e-20
    away = held - held.mean(1, keepdims=True)
    return out if (out * away).sum() > 0 else -out


def placed(t):
    return np.where(t < CUFF, 0.005 + (t - TOP) / (CUFF - TOP) * (KNIT - 0.005), KNIT + (t - CUFF) / (END - CUFF) * (LIP - 0.01 - KNIT))


def sewn(t, turn, long, wide):
    height, tone = np.zeros_like(t), np.ones_like(t)
    knit = smoothstep(CUFF - 0.002, CUFF + 0.002, t)

    def seam(off, run):
        far = np.abs(off)
        pucker = noise(np.stack([run * 1.1, np.sign(off) * 7, run * 0], -1).reshape(-1, 3), 1.0, 3).reshape(run.shape)
        stitch = bump(off - 0.35, 0.055) * smoothstep(0.25, 0.55, np.abs((run * 2.9) % 1 - 0.5) * 2)
        height[...] += bump(far, 0.12) * -0.11 + bump(off - 0.28, 0.3) * 0.035 + bump(far, 0.75) * (pucker - 0.5) * 0.09 + stitch * 0.04 - bump(off - 0.35, 0.11) * 0.03
        tone[...] *= (1 - 0.45 * bump(far, 0.09)) * (1 + 0.4 * stitch) * (1 + 0.1 * bump(off - 0.3, 0.28))

    seam((t - 0.5) * long, turn * wide)
    off = (turn / (2 * np.pi) - 0.62) * wide * 2 * np.pi
    before, kept = height.copy(), tone.copy()
    seam(off, t * long)
    height[...] = before + (height - before) * (1 - knit)
    tone[...] = kept + (tone - kept) * (1 - knit)
    seam((CUFF - 0.004 - t) * long, turn * wide)
    rib = 0.5 + 0.5 * np.cos(turn * RIBS)
    loops = np.abs(((t - CUFF) * long * 7 + np.abs((turn * RIBS / np.pi) % 1 - 0.5) * 0.9) % 1 - 0.5) * 2
    height += knit * (rib ** 0.8 * 0.085 + loops * rib * 0.016)
    tone *= 1 - knit * (0.42 * (1 - rib) + 0.1 * (1 - loops) - 0.06)
    return height, tone


def main():
    side = 1024
    start = time.time()
    say = lambda what: print(round(time.time() - start), what, flush=True)
    pack.clear()
    arm = Arm(Body(PEOPLE / 'player.fbx'))
    t = arm.t[:, None]
    ease = 0.0095 + 0.0045 * smoothstep(0.44, 0.7, t) - 0.0085 * smoothstep(CUFF - 0.05, CUFF + 0.03, t)
    ripple = 0.0022 * (np.sin(t * 46 + 2.4 * np.sin(arm.turn + 0.7)) + 0.6 * np.sin(t * 29 - 3.1 * np.sin(arm.turn * 2 - 1) + 1.3)) * smoothstep(0.5, 0.7, t) * (1 - smoothstep(CUFF - 0.06, CUFF - 0.02, t))
    begin, inner = arm.tube(ease + ripple), arm.tube(0 * ease - 0.0005)
    weights = arm.weigh(begin)
    long, wide = np.linalg.norm(arm.fore - arm.upper) * 100, arm.reach.mean() * 100
    say(f'arm {long:.1f} {wide:.1f} {arm.reach.min() * 100:.1f} {arm.reach.max() * 100:.1f}')
    kept = Path(sys.argv[-1]) if sys.argv[-1].endswith('.npy') else None
    straight, bent = np.load(kept) if kept and kept.exists() else simulated(arm, begin, weights, inner)
    if kept:
        np.save(kept, [straight, bent])
    straight, bent = pressed(straight, arm.t), pressed(bent, arm.t)
    straight, bent = creased(arm, bent, straight, 0.0062), creased(arm, bent, bent, 0.0072)
    say('cloth')
    faces = quads(LONG, ROUND)
    tri = np.concatenate([faces[:, [0, 1, 2]], faces[:, [0, 2, 3]]])
    shades = []
    for held in (straight, bent):
        solid = sheet.Solid(held.reshape(-1, 3) * 100, tri)
        out = facings(held)
        flip = 1 if (solid.facing * out.reshape(-1, 3)).sum() > 0 else -1
        shades.append(solid.shut(solid.spots, solid.facing * flip, 3.5, 40, 0.06).reshape(LONG, ROUND))
    say('shade')
    v = (np.arange(side) + 0.5) / side
    ts = np.interp(v, placed(arm.t), arm.t)
    rows, cols = np.interp(ts, arm.t, np.arange(LONG)), v * ROUND
    whole_t, whole_turn = np.repeat(ts[:, None], side, 1), np.repeat(v[None] * 2 * np.pi, side, 0)
    raised, tone = sewn(whole_t, whole_turn, long, wide)
    place = np.stack([whole_t * 27, np.cos(whole_turn) * wide, np.sin(whole_turn) * wide], -1).reshape(-1, 3)
    place = place + (np.stack([noise(place, 2.4, k) for k in (21, 22, 23)], 1) - 0.5) * 1.6
    crumple = 1 - np.abs(noise(place * [1, 0.6, 0.6], 1.3, 31) - 0.5) * 2, 1 - np.abs(noise(place * [0.7, 1, 1], 0.6, 32) - 0.5) * 2
    raised += ((crumple[0] - 0.5) * 0.065 + (crumple[1] - 0.5) * 0.02).reshape(side, side) * (1 - smoothstep(CUFF - 0.03, CUFF, whole_t))
    slim_t = np.concatenate([np.linspace(TOP, CUFF, ROWS - 9), np.linspace(CUFF, END, 10)[1:]])
    slim_rows = np.interp(slim_t, arm.t, np.arange(LONG))
    slim_cols = np.arange(SLIM) * ROUND / SLIM
    held = [straight, arm.rest(bent, weights, BEND)]
    pictures, shapes = {}, []
    lip = np.array([[0.0, 0.0], [-0.12, 0.09], [-0.35, 0.05], [-0.5, -1.6]])
    uv_v = np.concatenate([placed(slim_t), np.linspace(LIP, 0.998, len(lip) - 1)])
    grid = quads(len(uv_v), SLIM + 1)
    grid = grid[grid[:, 0] % (SLIM + 1) != SLIM]
    index = np.concatenate([grid[:, [0, 1, 2]], grid[:, [0, 2, 3]]])
    uv = np.stack(np.meshgrid(np.arange(SLIM + 1) / SLIM, uv_v), -1).reshape(-1, 2)
    for name, spots, shade in zip(('straight', 'bent'), held, shades):
        spots = spots * 100
        low = grow(soft(spots, 2), slim_rows, slim_cols)
        facing = facings(low)
        ahead = low[-1] - low[-2]
        ahead /= np.linalg.norm(ahead, axis=1, keepdims=True)
        low = np.concatenate([low, *[(low[-1] + facing[-1] * out + ahead * on)[None] for out, on in lip[1:]]])
        facing = np.concatenate([facing, (facing[-1] * 0.6 + ahead)[None], -facing[-1][None], -facing[-1][None]])
        facing /= np.linalg.norm(facing, axis=2, keepdims=True)
        around = lambda values: np.concatenate([values, values[:, :1]], 1).reshape(-1, 3)
        low, facing = around(low), around(facing)
        a, b, c = (low[index[:, k]] for k in range(3))
        if (np.cross(b - a, c - a) * facing[index[:, 0]]).sum() < 0:
            index = index[:, ::-1]
        shapes.append((low, facing))
        fine = grow(spots, rows, cols)
        fine = fine + facings(fine) * raised[:, :, None]
        out = facings(fine)
        page = sheet.Sheet(low, facing, index, uv[index], side)
        inside = v[page.where[0]] > LIP - 0.004
        wanted = np.where(inside[:, None], page.normal, out[page.where])
        turned = page.bent(wanted)
        lit = grow(shade[:, :, None], rows, cols)[:, :, 0]
        worn = noise(np.stack([whole_t * 27, np.cos(whole_turn) * 5, np.sin(whole_turn) * 5], -1).reshape(-1, 3), 2.6, 9).reshape(side, side)
        fine_worn = noise(np.stack([whole_t * 27, np.cos(whole_turn) * 5, np.sin(whole_turn) * 5], -1).reshape(-1, 3), 0.5, 4).reshape(side, side)
        proud = smoothstep(0.8, 1.0, lit)
        dirt = bump(whole_t - CUFF, 0.16) * 0.16 + bump(whole_t - 1.03, 0.16) * 0.12
        paint = tone * (0.9 + 0.1 * proud + 0.08 * (worn - 0.5) + 0.07 * (fine_worn - 0.5) - dirt * smoothstep(0.35, 0.75, worn) + 0.04 * proud * smoothstep(0.5, 0.9, worn))
        paint *= 0.24 + 0.76 * np.clip(lit, 0, 1) ** 1.25
        value = np.where(inside, 0.3, paint[page.where])
        pictures[name] = sheet.webp(name, page.spread(np.stack([turned[:, 0], turned[:, 1], np.clip(value / 1.4, 0, 1)], 1), np.array([0.5, 0.5, 0.6])), 90)
    say('sheets')
    low_w = grow(weights, slim_rows, slim_cols)
    low_w = np.concatenate([low_w, *[low_w[-1:]] * (len(lip) - 1)])
    low_w = np.maximum(np.concatenate([low_w, low_w[:, :1]], 1).reshape(-1, len(BONES)), 0)
    order = np.argsort(-low_w, axis=1)[:, :4]
    top = np.take_along_axis(low_w, order, 1)
    top /= top.sum(1, keepdims=True)
    whole = np.round(top * 255).astype(int)
    whole[:, 0] += 255 - whole.sum(1)
    parts = {}
    for shape, (low, facing) in zip(('', 'Bent'), shapes):
        for flip, name in ((1, 'L'), (-1, 'R')):
            turned = lambda held: np.stack([held[:, 0] * flip, held[:, 2], -held[:, 1]], 1)
            parts[name + shape] = {'position': turned(low), 'normal': turned(facing), 'uv': np.stack([uv[:, 0], 1 - uv[:, 1]], 1), 'joints': np.where(whole > 0, order, 0), 'weights': whole, 'index': (index if flip > 0 else index[:, ::-1]).ravel()}
    OUT.parent.mkdir(exist_ok=True)
    pictures = {'color': pictures['straight'], 'normal': pictures['bent']}
    sheet.ship(OUT, parts, pictures, {'bones': list(BONES), 'bend': float(BEND)})
    say(f'{len(index)} triangles a side, {OUT.stat().st_size} bytes')


main()
