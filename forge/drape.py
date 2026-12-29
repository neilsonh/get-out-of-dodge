import numpy as np

from field import bump, noise, smoothstep

CUFF, LAST = 4.4, 46.0
GAP = 1.8
INTO = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]])


def unit(way):
    return np.asarray(way, float) / np.linalg.norm(way)


def curve(wrist, elbow, shoulder, stops):
    ahead, over = unit(elbow - wrist), unit(shoulder - elbow)
    fore = np.linalg.norm(elbow - wrist)
    soft = 4.5
    out = np.empty((len(stops), 3))
    for i, u in enumerate(stops):
        total = np.zeros(3)
        for shift in np.linspace(-soft, soft, 13):
            at = u + shift
            total += wrist + ahead * at if at < fore else elbow + over * (at - fore)
        out[i] = total / 13
    return out


def frames(line, side):
    ahead = np.gradient(line, axis=0)
    ahead /= np.linalg.norm(ahead, axis=1, keepdims=True)
    across = np.empty_like(line)
    held = side
    for i, way in enumerate(ahead):
        held = unit(held - way * (held @ way))
        across[i] = held
    return ahead, across, np.cross(ahead, across)


def rounds(line, across, over, wide, deep, many, spun=0.0):
    turn = np.arange(many)[None] / many * 2 * np.pi + np.zeros((len(line), 1)) + spun
    return line[:, None] + across[:, None] * (np.cos(turn) * wide[:, None])[:, :, None] + over[:, None] * (np.sin(turn) * deep[:, None])[:, :, None]


def quads(rows, wide):
    i, k = np.meshgrid(np.arange(rows - 1), np.arange(wide), indexing='ij')
    after = (k + 1) % wide
    return np.stack([i * wide + k, (i + 1) * wide + k, (i + 1) * wide + after, i * wide + after], -1).reshape(-1, 4)


def made(name, spots, faces):
    import bpy

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata((spots.reshape(-1, 3) / 100 @ INTO).tolist(), [], faces.tolist())
    item = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(item)
    return item


def limb(u, fore):
    stops = [0, 2.2, 5.5, 9.5, 14, 19, fore, fore + 6, fore + 16, 60]
    wide, deep = (np.interp(u, stops, row) for row in ([2.6, 2.86, 3.14, 3.5, 3.9, 4.2, 4.3, 4.5, 5.0, 5.4], [1.7, 2.02, 2.34, 2.75, 3.3, 3.8, 4.3, 4.6, 5.2, 5.6]))
    return wide, deep, np.interp(u, [0, 9.5, fore], [0.22, 0.7, 0]), np.interp(u, [0, 9.5, fore], [0.28, 0.5, 0])


def sleeve(wrist, elbow, shoulder, side, palm, steps=70, slack=0.17, seed=3, ROUND=64, LONG=92, heavy=8.0, spin=0.0, room=0.85):
    import bpy

    fore = np.linalg.norm(elbow - wrist)
    u = np.concatenate([np.linspace(GAP, GAP + CUFF, 8)[:-1], np.linspace(GAP + CUFF, LAST, LONG - 7)])
    line = curve(wrist, elbow, shoulder, u)
    ahead, across, over = frames(line, side)
    wide, deep, dip, slide = limb(u, fore)
    way = np.sign(np.einsum('ij,j->i', over, palm))[:, None]
    line = line + over * way * dip[:, None] + across * slide[:, None]
    inner = rounds(line, across, over, wide, deep, ROUND)
    loose = smoothstep(GAP + CUFF, GAP + CUFF + 3.5, u)
    ease = 0.22 + loose * (room + 0.35 * smoothstep(10, 22, u))
    begin = rounds(line, across, over, wide + ease, deep + ease, ROUND, spin * (smoothstep(GAP + CUFF, 24, u) - smoothstep(26, LAST, u))[:, None])
    turn = np.arange(ROUND) / ROUND * 2 * np.pi
    flat = np.ones((LONG, 1))
    place = np.stack([np.repeat(u[:, None], ROUND, 1), np.cos(turn) * 5 * flat, np.sin(turn) * 5 * flat], -1).reshape(-1, 3)
    out = begin - line[:, None]
    out /= np.linalg.norm(out, axis=2, keepdims=True)
    begin = begin + out * ((noise(place, 0.33, seed) - 0.5).reshape(LONG, ROUND) * 0.5 * loose[:, None])[:, :, None]
    faces = quads(LONG, ROUND)
    a, b, c = (begin.reshape(-1, 3)[faces[:, k]] for k in range(3))
    if (np.cross(b - a, c - a) * out.reshape(-1, 3)[faces[:, 0]]).sum() < 0:
        faces = faces[:, ::-1]
    body, cloth = made('body', inner, faces), made('cloth', begin, faces)
    body.modifiers.new('hit', 'COLLISION')
    body.collision.thickness_outer = 0.0025
    body.collision.cloth_friction = 18
    step = np.linalg.norm(np.diff(line, axis=0), axis=1)
    middle = (u[1:] + u[:-1]) / 2
    stretch = 1 + smoothstep(GAP + CUFF, GAP + CUFF + 1, middle) * (slack + 0.16 * bump(middle - GAP - CUFF - 4, 4.5) + 0.05 * bump(middle - fore, 5))
    down = np.concatenate([[0], np.cumsum(step * stretch)])
    girth = np.linalg.norm(np.roll(begin, -1, 1) - begin, axis=2).sum(1) / 2 / np.pi * (1 + 0.1 * loose)
    cut = np.stack([np.cos(turn) * girth[:, None], np.repeat(down[:, None], ROUND, 1), np.sin(turn) * girth[:, None]], -1)
    cloth.shape_key_add(name='base')
    key = cloth.shape_key_add(name='cut')
    key.data.foreach_set('co', (cut / 100).astype(np.float32).ravel())
    key.value = 0
    group = cloth.vertex_groups.new(name='pin')
    pin = np.maximum(1 - smoothstep(GAP + CUFF, GAP + CUFF + 0.6, u), smoothstep(LAST - 2, LAST - 0.8, u))
    for i, value in enumerate(np.repeat(pin, ROUND)):
        group.add([i], float(value), 'REPLACE')
    one = cloth.modifiers.new('cloth', 'CLOTH')
    held = one.settings
    held.quality, held.mass, held.air_damping = 8, 0.3, 2
    held.tension_stiffness = held.compression_stiffness = 18
    held.shear_stiffness, held.bending_stiffness = 6, heavy
    held.tension_damping = held.compression_damping = 10
    held.bending_damping = heavy / 4
    held.vertex_group_mass, held.pin_stiffness = 'pin', 1
    held.rest_shape_key = cloth.data.shape_keys.key_blocks['cut']
    hits = one.collision_settings
    hits.collision_quality, hits.distance_min = 4, 0.0012
    hits.use_self_collision, hits.self_distance_min, hits.self_friction = True, 0.0016, 8
    one.point_cache.frame_start, one.point_cache.frame_end = 1, steps
    for frame in range(1, steps + 1):
        bpy.context.scene.frame_set(frame)
    seen = cloth.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    spots = np.empty(len(seen.vertices) * 3, np.float32)
    seen.vertices.foreach_get('co', spots)
    spots = spots.reshape(LONG, ROUND, 3).astype(float) @ INTO.T * 100
    for item in (body, cloth):
        bpy.data.objects.remove(item)
    return {'spots': spots, 'faces': faces, 'u': u, 'line': line, 'across': across, 'over': over, 'fore': fore}
