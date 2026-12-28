import math

import bmesh
import bpy
import numpy as np
from coach import box, curve, lathe, rings, smoothed, spaced, spun, tone, tube

RUBBER, BLACK, DARK, CABIN = tone('#121314'), tone('#0b0c0d'), tone('#1b1c1e'), tone('#1d1e21')
METAL, CHROME, STEEL = tone('#a4a7aa'), tone('#d5d8da'), tone('#6d7073')
HOUSING, MIRROR, BULB = tone('#878e93'), tone('#e6ebee'), tone('#fff3d8')
LIT = [HOUSING, MIRROR, BULB]
MATTE, SOFT, SATIN, BRIGHT = (0.85, 0.0), (0.95, 0.0), (0.42, 0.0), (0.12, 1.0)


def put(heap, shape, color, surface, angle=40, both=False, kind='trim', spots=None, clear=None):
    points, normals, faces = smoothed(*shape, angle)
    if spots is not None:
        spots = np.broadcast_to(spots, (len(points), 2))
    heap.add(kind, points, normals, faces, color, surface, both=both, spots=spots, clear=clear)


def painted(heap, shape, angle=50, both=False):
    put(heap, shape, (1, 1, 1), MATTE, angle, both, 'paint', np.zeros(2))


def brighten(part):
    for color in LIT:
        mine = (np.abs(part['colors'][:, :3] - color) < 1e-6).all(axis=1)
        part['open'][mine] = np.maximum(part['open'][mine], 0.82)


def polish(part):
    metal = part['spots'][:, 1] > 0.1
    part['open'][metal] = np.maximum(part['open'][metal], 0.68)


def liner(heap, panel, spec):
    points, normals, faces, names = (panel[name] for name in ('points', 'normals', 'faces', 'names'))
    kept = faces[(names == 'paint') | (names == 'gloss') | (names == 'seal')]
    low = np.interp(points[:, 2], *zip(*spec['belt'])) - 0.03
    kept = kept[(points[kept][:, :, 1] > low[kept]).all(axis=1)]
    heap.add('trim', points - normals * 0.03, -normals, kept[:, ::-1], tone(spec['roofing']), SOFT, both=True)


def spoke(rows, count=8):
    held = []
    for radius, middle, wide, thick in rows:
        ring = []
        for k in range(count):
            angle = (k + 0.5) / count * math.tau
            c, s = math.cos(angle), math.sin(angle)
            ring.append([middle + math.copysign(abs(s) ** 0.55, s) * thick / 2, radius, math.copysign(abs(c) ** 0.55, c) * wide / 2])
        held.append(ring)
    return rings(held)


def nave(spec):
    return np.array([spec['half'] - spec['tire'] / 2 - spec['tucked'], spec['wheel'], spec['axles'][1]])


def perch(spec):
    room = spec['room']
    side = round(spec['half'] * 0.4, 4)
    return {'seat': [side, round(room['cushion'] + 0.08, 4), round(room['rows'][0] + 0.08, 4)], 'helm': [side, round(float(curve(spec['belt'])(room['dash'])) + 0.03, 4), room['wheel']]}


def settle(heap, spec, one):
    for side in (1, -1):
        for axle in spec['axles']:
            turn = np.array([side, 1, side])
            heap.add('wheels', (one['points'] - nave(spec)) * turn + nave(spec) * np.array([side, 1, 0]) + np.array([0, 0, axle]), one['normals'] * turn, one['faces'])


def centered(spec, one):
    one['points'] = one['points'] - nave(spec)


def wheel(heap, spec, level):
    r, wide = spec['wheel'], spec['tire'] / 2
    at = nave(spec)
    sides = (30, 18, 9)[level]
    rim = spec['rim']
    q = rim['size'] / r

    def open_out(shape):
        points, faces = shape
        way = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]])
        return (points, faces) if way[:, 0].sum() > 0 else (points, faces[:, ::-1])

    def add(shape, color, surface, angle=40):
        points, faces = shape
        put(heap, (points + at, faces), color, surface, angle, kind='wheel')

    shoulder = [(-wide * 0.86, q), (-wide * 0.98, q + (1 - q) * 0.3), (-wide, q + (1 - q) * 0.55), (-wide * 0.93, q + (1 - q) * 0.84), (-wide * 0.8, 0.985)]
    if level == 0:
        tread = []
        for groove in (-0.3, 0.3):
            tread += [(wide * (groove - 0.06), 0.999), (wide * groove, 0.965), (wide * (groove + 0.06), 0.999)]
        line = [*shoulder, (-wide * 0.7, 0.997), *tread, (wide * 0.7, 0.997), *[(-a, b) for a, b in shoulder[::-1]]]
    elif level == 1:
        line = [shoulder[0], shoulder[2], shoulder[4], (wide * 0.8, 0.99), (wide, shoulder[2][1]), (wide * 0.86, q)]
    else:
        line = [(-wide, q), (-wide * 0.8, 1), (wide * 0.8, 1), (wide, q)]
    add(lathe([(a, b * r) for a, b in line], sides), tone(spec.get('rubber', '#161718')), (0.88, 0.0))
    out = wide * 0.86
    size = rim['size']
    face = tone(rim['color'])
    shine = rim['shine']
    if level < 2:
        add(open_out(lathe([(out - 0.004, size * 1.015), (out + 0.006, size * 1.0), (out + 0.004, size * 0.955), (out - 0.02, size * 0.93), (-out * 0.6, size * 0.88), (-out * 0.62, 0.0)], sides)), face * 0.92, shine, 35)
        add(open_out(lathe([(-out * 0.58, size * 0.87), (-out * 0.575, 0.001)], sides)), BLACK, MATTE)
    if level == 0:
        add(lathe([(-0.012, 0.03), (-0.012, size * 0.72), (0.0, size * 0.74), (0.012, size * 0.72), (0.013, size * 0.4), (0.03, size * 0.38), (0.032, 0.0)], 28), tone('#7d7a76'), (0.35, 0.9), 30)
        block, faces = box((0.004, size * 0.62, 0), (0.075, size * 0.3, size * 0.62), 0.012)
        add((block @ spun('x', math.radians(-65)).T, faces), tone('#4a4b4d'), (0.6, 0.4))
    if level == 2:
        add(open_out(lathe([(out * 0.9, size * 0.98), (out * 0.9, 0.0)], sides)), face * rim.get('mean', 0.6), shine)
        return
    if rim['kind'] == 'steel':
        dish = [(out - 0.02, size * 0.95), (out * 0.55, size * 0.8), (out * 0.72, size * 0.62), (out * 0.7, size * 0.5), (out * 0.42, size * 0.4), (out * 0.4, 0.0)]
        add(open_out(lathe(dish, sides)), face, shine, 35)
        if level == 0:
            for k in range(rim['count']):
                a = k / rim['count'] * math.tau
                add(lathe([(out * 0.665, 0.0), (out * 0.665, size * 0.082)][::-1], 10, (0.004, math.cos(a) * size * 0.7, math.sin(a) * size * 0.7)), BLACK, MATTE)
    else:
        count, (hub, mid, edge), thick, dish = rim['count'], rim['wide'], rim['thick'], rim['dish']
        for k in range(count):
            for lean in rim.get('split', (0.0,)):
                rows = [(size * 0.16, out - dish * 0.4, hub * size, thick), (size * 0.5, out - dish, mid * size, thick * 0.9), (size * 0.8, out - dish * 0.55, mid * size * 1.03, thick * 0.8), (size * 0.965, out - 0.008, edge * size, thick * 0.7)]
                if level:
                    rows = [rows[0], rows[1], rows[3]]
                points, faces = spoke(rows, 8 if level == 0 else 4)
                angle = k / count * math.tau
                points[:, 2] += np.interp(points[:, 1], [size * 0.16, size * 0.95], [lean * 0.35, lean]) * size
                add((points @ spun('x', angle).T, faces), face, shine, 50)
    cap = size * rim.get('cap', 0.2)
    if 'cap' in rim:
        add(lathe([(out * 0.38, cap * 1.02), (out * 0.62, cap), (out * 0.8, cap * 0.86), (out * 0.86, cap * 0.5), (out * 0.87, 0.0)], 24 if level == 0 else 12), CHROME, (0.14, 1.0), 35)
        if level == 0:
            add(lathe([(out - 0.012, size * 0.95), (out + 0.008, size * 1.02), (out + 0.006, size * 1.06)], sides), CHROME, (0.14, 1.0), 35)
        return
    add(lathe([(out - 0.04, cap * 1.15), (out - 0.012, cap * 1.1), (out - 0.006, cap * 0.8), (out - 0.004, 0.0)], 20 if level == 0 else 10), face * 0.9, shine, 35)
    if level == 0:
        for k in range(5):
            a = (k + 0.5) / 5 * math.tau
            add(lathe([(out - 0.05, 0.011), (out - 0.02, 0.011), (out - 0.016, 0.0)], 6, (0, math.cos(a) * size * 0.27, math.sin(a) * size * 0.27)), STEEL, (0.4, 0.8), 30)


def well(heap, spec, axle, level):
    reach = spec['wheel'] + spec['arch'] + 0.012
    angles = np.linspace(0.0, math.pi, (16, 10, 6)[level])
    rows = []
    for x in (spec['half'] - 0.035, spec['half'] - spec['tire'] - 0.17):
        rows.append(np.stack([np.full(len(angles), x), spec['wheel'] + np.sin(angles) * reach, axle + np.cos(angles) * reach * spec['oval']], axis=1))
    points, faces = rings(rows, closed=False, caps=(False, False))
    middle = np.array([rows[1][:, 0].mean(), spec['wheel'], axle])
    at = len(points)
    points = np.concatenate([points, [middle]])
    count = len(angles)
    faces = np.concatenate([faces, [[count + k, count + k + 1, at] for k in range(count - 1)]])
    way = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]])
    aim = np.array([spec['half'] - 0.1, spec['wheel'], axle]) - points[faces].mean(axis=1)
    turned = np.einsum('ij,ij->i', way, aim) < 0
    faces[turned] = faces[turned][:, ::-1]
    put(heap, (points, faces), tone('#0d0e0f'), MATTE, 60, True)


def surface(shell, face, a, b, lift=0.0):
    points = shell.solve(face, a, b)
    normals = shell.normal(points.reshape(-1, 3)).reshape(points.shape)
    return points + normals * lift, normals


def bars(heap, shell, spec, level):
    grille = spec['grille']
    if level > 1:
        return
    for x0, x1, rows, thick, color, shine, deep in grille['across']:
        for y in rows:
            xs = np.linspace(x0, x1(y) if callable(x1) else x1, 9 if level == 0 else 4)
            points, _ = surface(shell, 'front', xs, np.full(len(xs), y), -deep)
            put(heap, tube(points, thick, 6 if level == 0 else 4, (0, 1, 0), 0.8), tone(color), shine, 50, True)
    if level == 0:
        for xs, y0, y1, thick, color, shine, deep in grille.get('down', ()):
            for x in xs:
                ys = np.linspace(y0, y1, 5)
                points, _ = surface(shell, 'front', np.full(5, x), ys, -deep)
                put(heap, tube(points, thick, 5, (1, 0, 0), 1.0), tone(color), shine, 50, x > 0)
    for face, path, wide, thick, color, shine, lift in spec.get('strips', ()):
        line = spaced(np.asarray(path, float), 0.05 if level == 0 else 0.14)
        points, normals = surface(shell if face != 'upper' else spec['upper'], 'side' if face == 'upper' else face, line[:, 0], line[:, 1], lift)
        rows = []
        for i, spot in enumerate(points):
            way = points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]
            across = np.cross(way / np.linalg.norm(way), normals[i])
            rows.append([spot - across * wide / 2 - normals[i] * thick, spot - across * wide * 0.36 + normals[i] * thick * 0.3, spot + across * wide * 0.36 + normals[i] * thick * 0.3, spot + across * wide / 2 - normals[i] * thick])
        put(heap, rings(rows), tone(color), shine, 50, True)


def facing(shape, spot, normal, much):
    points, faces = shape
    way = np.array([0, 0, 1.0]) * (1 - much) + normal * much
    way /= np.linalg.norm(way)
    side = np.cross((0, 1, 0), way)
    side /= np.linalg.norm(side)
    return points @ np.stack([side, np.cross(way, side), way]) + spot, faces


def bowl(heap, spot, normal, radius, bulb, level, much=0.25, rim=CHROME):
    sides = 22 if level == 0 else 10
    def seat(shape):
        points, faces = facing(shape, spot, normal, much)
        way = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]])
        return (points, faces) if way[:, 2].sum() > 0 else (points, faces[:, ::-1])

    put(heap, seat(lathe([(-0.02, radius * 1.13), (0.012, radius * 1.12), (0.017, radius * 1.05), (0.01, radius * 0.99)], sides, axis='z')), rim, BRIGHT, 45, True)
    put(heap, seat(lathe([(0.01, radius), (-0.012, radius * 0.82), (-0.032, radius * 0.5), (-0.038, 0.0)], sides, axis='z')), MIRROR, (0.16, 0.7), 60, True)
    if level == 0:
        put(heap, seat(lathe([(-0.036, bulb), (-0.004, bulb), (0.006, bulb * 0.7), (0.009, 0.0)], 12, axis='z')), BULB, (0.2, 0.0), 60, True)


def lamps(heap, shell, spec, level):
    if level > 1:
        return
    for x, y, radius, deep, bulb in spec['bowls']:
        spot, normal = surface(shell, 'front', np.array([x]), np.array([y]), -deep)
        bowl(heap, spot[0], normal[0], radius, bulb, level)
    for x, y, radius in spec.get('fogs', ()):
        spot, normal = surface(shell, 'front', np.array([x]), np.array([y]), -0.006)
        bowl(heap, spot[0], normal[0], radius, radius * 0.34, level, 0.7)
        if level == 0:
            put(heap, facing(lathe([(0.012, radius), (0.017, radius * 0.6), (0.019, 0.0)], 18, axis='z'), spot[0], normal[0], 0.7), tone('#d3dadd'), (0.03, 0.0), 60, True, 'glass', clear=0.1)


def handles(heap, shell, spec, level):
    for z, y, long in spec['handles']:
        if level == 2:
            continue
        zs = np.linspace(z - long / 2, z + long / 2, 9 if level == 0 else 4)
        lifts = [0.004, 0.02, 0.03, 0.034, 0.035, 0.034, 0.03, 0.02, 0.004] if level == 0 else [0.008, 0.03, 0.03, 0.008]
        spots, _ = surface(shell, 'side', zs, np.full(len(zs), y))
        spots[:, 0] += lifts
        shape = tube(spots, 0.0125, 6 if level == 0 else 4, (0, 1, 0), 1.0)
        if spec.get('dull'):
            put(heap, shape, DARK, (0.55, 0.0), 60, True)
        else:
            painted(heap, shape, 60, True)


def mirrors(heap, spec, level):
    if level == 2:
        return
    x, y, z, wide, tall, deep = spec['mirror']
    count = 14 if level == 0 else 8
    rows = []
    for t, size in ((0.0, 0.93), (0.12, 1.0), (0.45, 0.95), (0.75, 0.72), (0.93, 0.4), (1.0, 0.12)):
        ring = []
        for k in range(count):
            a = k / count * math.tau
            c, s = math.cos(a), math.sin(a)
            ring.append([x + wide / 2 + math.copysign(abs(c) ** 0.72, c) * wide / 2 * size - t * 0.02, y + math.copysign(abs(s) ** 0.72, s) * tall / 2 * size, z + t * deep])
        rows.append(ring)
    shape = rings(rows)
    put(heap, shape, DARK, (0.5, 0.0), 60, True) if spec.get('dull') else painted(heap, shape, 60, True)
    glass = np.array(rows[0])
    glass = (glass - glass.mean(axis=0)) * 0.9 + glass.mean(axis=0) - np.array([0, 0, 0.003])
    put(heap, rings([glass, glass + np.array([0, 0, 0.002])]), tone('#9aa4aa'), (0.05, 1.0), 40, True)
    put(heap, tube([[x - 0.09, y - tall * 0.42, z + 0.07], [x + 0.03, y - tall * 0.36, z + 0.06]], [0.028, 0.02], 6), DARK, (0.55, 0.0), 60, True)


def wipers(heap, upper, spec, level):
    if level:
        return
    for x, reach, slant in spec['wipers']:
        low = spec['sill'][0] + 0.012
        xs = np.linspace(x, x + reach, 8)
        ys = np.linspace(low, low + slant, 8)
        flat = lambda lift: np.stack([(p := surface(upper, 'front', np.abs(xs), ys, lift)[0])[:, 0] * np.sign(xs), p[:, 1], p[:, 2]], axis=1)
        put(heap, tube(flat(0.012), 0.007, 4), BLACK, MATTE)
        arm = flat(0.028)
        put(heap, tube([arm[0] + np.array([0, -0.02, 0.0]), arm[1], arm[4]], [0.011, 0.008, 0.006], 5), BLACK, (0.5, 0.0))


def cushion(center, size, turn=None, power=0.4, around=10, up=6):
    rows = []
    bent = lambda value: math.copysign(abs(value) ** power, value)
    for i in range(up):
        a = -math.pi / 2 + (i + 0.35) / (up - 0.3) * math.pi
        wide, high = bent(math.cos(a)), bent(math.sin(a))
        rows.append([[bent(math.cos(b)) * wide * size[0] / 2, high * size[1] / 2, bent(math.sin(b)) * wide * size[2] / 2] for b in (np.arange(around) + 0.5) / around * math.tau])
    points, faces = rings(rows)
    return (points if turn is None else points @ turn.T) + np.asarray(center, float), faces


def pillow(heap, center, size, color, turn=None, level=0):
    put(heap, cushion(center, size, turn) if level == 0 else box(center, size, 0.04, turn), color, SOFT, 80)


def seat(heap, x, y, z, wide, cloth, level, height=0.62, head=True):
    back = spun('x', 0.2)
    pillow(heap, (x, y, z + 0.27), (wide, 0.16, 0.54), cloth, spun('x', -0.08), level)
    middle = np.array([x, y + 0.08 + height / 2, z - 0.09])
    pillow(heap, middle, (wide * 0.72, height, 0.13), cloth, back, level)
    if level == 0:
        for side in (-1, 1):
            pillow(heap, middle + np.array([side * wide * 0.42, -0.04, 0.03]), (wide * 0.2, height * 0.84, 0.17), cloth * 0.85, back)
            pillow(heap, (x + side * wide * 0.43, y + 0.03, z + 0.27), (wide * 0.18, 0.17, 0.5), cloth * 0.85, spun('x', -0.08), level)
    if head:
        top = middle + np.array([0, height / 2 + 0.1, -height * 0.1 - 0.035])
        pillow(heap, top, (0.26, 0.17, 0.1), cloth, spun('x', 0.12), level)
        if level == 0:
            for side in (-0.06, 0.06):
                put(heap, tube([top + np.array([side, -0.15, 0.02]), top + np.array([side, -0.05, 0.005])], 0.006, 5), CHROME, BRIGHT)


def cabin(heap, spec, level, upper):
    belt = curve(spec['belt'])
    room = spec['room']
    cloth, floor = tone(room['cloth']), room['floor']
    base = curve(spec['base'])
    front, back = room['front'], room['back']
    if level == 2:
        middle = (front + back) / 2
        put(heap, box((0, (floor + belt(middle)) / 2 - 0.02, middle), (spec['half'] * 1.6, belt(middle) - floor, front - back), 0), CABIN, SOFT)
        for z in room['rows']:
            put(heap, box((0, belt(z) + 0.1, z - 0.12), (spec['half'] * 1.25, 0.5, 0.14), 0), cloth * 0.8, SOFT)
        return
    zs = np.linspace(back, front, 8)
    wall = base(zs) - 0.05
    rows = [np.stack([wall - inset, np.where(np.arange(8) >= 0, height(zs), 0), zs], axis=1) for inset, height in ((0.05, lambda z: np.full(len(z), floor)), (0.05, lambda z: belt(z) - 0.35), (0.09, lambda z: belt(z) - 0.3), (0.07, lambda z: belt(z) - 0.06), (0.0, lambda z: belt(z) - 0.005), (-0.07, lambda z: belt(z) - 0.004))]
    points, faces = rings(rows, closed=False, caps=(False, False))
    way = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]])
    aim = np.array([0, 1.2, 0]) - points[faces].mean(axis=1) * np.array([1, 1, 0])
    turned = np.einsum('ij,ij->i', way, aim) < 0
    faces[turned] = faces[turned][:, ::-1]
    put(heap, (points, faces), tone(room['panel']), SOFT, 45, True)
    middle, long = (front + back) / 2, front - back
    put(heap, box((0, floor - 0.01, middle), (spec['half'] * 1.7, 0.04, long), 0), tone('#141416'), SOFT)
    put(heap, box((0, (floor + belt(back)) / 2, back + 0.01), (spec['half'] * 1.6, belt(back) - floor, 0.03), 0), tone('#141416'), SOFT)
    x, z = spec['half'] * 0.4, room['rows'][0]
    for side in (-1, 1):
        seat(heap, side * x, room['cushion'], z, 0.5, cloth, level)
    for row in room['rows'][1:]:
        wide = float(base(row)) * 1.72
        pillow(heap, (0, room['cushion'], row + 0.27), (wide, 0.17, 0.52), cloth, spun('x', -0.08), level)
        pillow(heap, (0, room['cushion'] + 0.08 + room['bench'] / 2, row - 0.09), (wide, room['bench'], 0.15), cloth, spun('x', 0.24), level)
        for side in (-1, 1):
            pillow(heap, (side * wide * 0.28, room['cushion'] + 0.13 + room['bench'], row - 0.17), (0.27, 0.13, 0.1), cloth, spun('x', 0.2), level)
    if room.get('shelf'):
        a, b = room['shelf']
        put(heap, box((0, belt(b) - 0.02, (a + b) / 2), (spec['half'] * 1.55, 0.03, b - a), 0), tone('#202022'), SOFT)
    dash = room['dash']
    high = float(belt(dash))
    face = tone(room['face'])
    line = [(front + 0.12, high - 0.05), (front - 0.05, high + 0.005), (dash + 0.18, high + 0.022), (dash + 0.05, high + 0.01), (dash, high - 0.05), (dash + 0.03, high - 0.2), (dash + 0.12, high - 0.42), (front + 0.12, high - 0.45)]
    xs = np.linspace(-1, 1, 9) * (float(base(dash)) - 0.055)
    rows = [[[x, y + (0.035 * math.exp(-((x - spec['half'] * 0.4) / 0.2) ** 2) if k in (2, 3, 4) else 0), z - 0.04 * (abs(x) > 0.55)] for k, (z, y) in enumerate(line)] for x in xs]
    put(heap, rings(rows), face, SOFT, 50)
    if level == 0:
        put(heap, box((0, high - 0.15, dash - 0.005), (0.26, 0.2, 0.05), 0.012, spun('x', 0.2)), BLACK, (0.3, 0.0))
        put(heap, box((x, high - 0.02, dash - 0.004), (0.3, 0.075, 0.02), 0.01, spun('x', 0.2)), BLACK, (0.15, 0.0))
        for side in (-0.75, -0.2, 0.2, 0.75):
            put(heap, box((side * spec['half'] * 0.98, high - 0.055, dash - 0.004), (0.11, 0.06, 0.02), 0.01), tone('#2a2b2d'), (0.4, 0.2))
        put(heap, box((0, floor + 0.16, (dash + z) / 2), (0.24, 0.3, dash - z + 0.1), 0.03), face, (0.7, 0.0))
        put(heap, tube([[0, floor + 0.3, dash - 0.2], [0, floor + 0.42, dash - 0.23]], [0.012, 0.024], 8), BLACK, (0.4, 0.1))
        glass = upper.solve('front', 0.0, spec['roof'][1][1] - 0.15)
        put(heap, box(glass - np.array([0, 0, 0.07]), (0.24, 0.065, 0.03), 0.012), BLACK, (0.4, 0.0))
    wheel_at = np.array([x, high + 0.03, room['wheel']])
    tilt = spun('x', -0.42)
    angles = np.linspace(0, math.tau, (28, 14)[level] + 1)[:-1]
    count = (8, 5)[level]
    rows = []
    for a in angles:
        out = np.array([math.cos(a), math.sin(a), 0])
        rows.append([tilt @ (out * (0.185 + math.cos(b) * 0.0155) + np.array([0, 0, math.sin(b) * 0.0155])) + wheel_at for b in np.arange(count) / count * math.tau])
    rows.append(rows[0])
    put(heap, rings(rows, caps=(False, False)), BLACK, (0.6, 0.0), 80)
    put(heap, box(wheel_at + tilt @ np.array([0, -0.01, 0.02]), (0.17, 0.12, 0.05), 0.02, tilt), DARK, (0.6, 0.0), 60)
    for a in (0.0, math.pi, -math.pi / 2):
        out = np.array([math.cos(a), math.sin(a), 0])
        put(heap, tube([tilt @ (out * 0.07 + np.array([0, 0, 0.02])) + wheel_at, tilt @ (out * 0.18) + wheel_at], [0.026, 0.017], 6, flat=0.5), DARK, (0.6, 0.0), 60)
    put(heap, tube([wheel_at + tilt @ np.array([0, 0, 0.03]), wheel_at + np.array([0, -0.14, 0.3])], 0.035, 7), DARK, MATTE, 60)


def plate(heap, shell, face, y, level, lift=0.012, z=None):
    way = 1 if face == 'front' else -1
    spots = shell.solve(face, np.array([0.0, 0.0, 0.15]), np.array([y - 0.07, y + 0.07, y]))
    far = max(spots[:, 2] * way) if z is None else z * way
    turn = spun('x', math.atan2((spots[1, 2] - spots[0, 2]), 0.14))
    middle = np.array([0, y, way * (far + lift)])
    put(heap, box(middle, (0.33, 0.176, 0.016), 0.006 if level == 0 else 0, turn), DARK, (0.5, 0.0))
    corners = np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]])
    points = np.column_stack([corners * [0.1525 * way, 0.076], np.full(4, way * 0.0105)]) @ turn.T + middle
    heap.add('plate', points, np.tile(turn @ np.array([0, 0, way]), (4, 1)), [[0, 1, 2], [0, 2, 3]], spots=(corners + 1) / 2)


def under(heap, spec, level):
    a, b = spec['ends']
    y = spec['pan'] + 0.05
    zs = [a + 0.12, a + 0.3, *[z for axle in spec['axles'] for z in (axle - 0.42, axle - 0.4, axle + 0.4, axle + 0.42)], b - 0.35, b - 0.14]
    wide = [0.6, 0.78, 0.82, 0.6, 0.6, 0.86, 0.86, 0.6, 0.6, 0.82, 0.72, 0.5]
    rows = [[[side * w * spec['half'], y + (0.05 if i in (0, 11) else 0.012) + lift, z] for side, lift in ((1, 0), (1, 0.03), (-1, 0.03), (-1, 0))] for i, (z, w) in enumerate(zip(zs, wide))]
    put(heap, rings(rows), tone('#0c0d0e'), MATTE)
    if level == 2:
        return
    for axle in spec['axles']:
        put(heap, tube([[-0.6, spec['wheel'] * 0.9, axle], [0.6, spec['wheel'] * 0.9, axle]], 0.04, 6), tone('#191a1b'), MATTE)
    for side, z, y, radius in spec.get('pipes', ()):
        put(heap, lathe([(0.12, radius), (-0.05, radius), (-0.05, radius * 0.85), (0.1, radius * 0.8), (0.1, 0.0)], 12, (side, y, z), 'z'), tone('#8b8c8c'), (0.25, 1.0), 35)


def rails(heap, spec, level, lower, upper):
    if level > 1:
        return
    ahead, behind = spec['roof'][-1][0] - 0.15, spec['roof'][0][0] + 0.12
    zs = np.linspace(behind, ahead, 12 if level == 0 else 5)
    x = np.interp(zs, *zip(*spec['base'])) - spec['lean'][0] * (spec['roof'][1][1] - spec['belt'][1][1]) - 0.085
    points = upper.solve('top', zs, x)
    lift = np.full(len(zs), 0.045)
    lift[[0, -1]] = 0.0
    points[:, 1] += lift
    put(heap, tube(points, 0.0135, 8 if level == 0 else 4), tone('#1c1d1f'), (0.45, 0.1), 60, True)
    if level == 0:
        for k in (len(zs) // 2,):
            put(heap, box(points[k] - np.array([0, 0.025, 0]), (0.024, 0.05, 0.07), 0.008), tone('#1c1d1f'), (0.45, 0.1), 40, True)


def bed(heap, spec, level, lower, upper):
    a, b, wide = spec['bed']
    floor = 0.74
    tone_ = tone('#1a1b1c')
    put(heap, box((0, floor, (a + b) / 2), (wide * 2 + 0.06, 0.03, b - a + 0.06), 0), tone_, (0.75, 0.0))
    if level == 2:
        return
    put(heap, box((wide - 0.1, floor + 0.12, spec['axles'][0]), (0.22, 0.24, 0.86), 0.04), tone_, (0.75, 0.0), 40, True)
    if level == 0:
        for x in np.linspace(-0.62, 0.62, 9):
            put(heap, box((x, floor + 0.02, (a + b) / 2), (0.05, 0.02, b - a - 0.04), 0), tone('#202122'), (0.7, 0.0))
    ys = np.full(8, 0.0)
    zs = np.linspace(a + 0.02, b + 0.02, 8)
    edge = lower.solve('top', zs, ys + 0.855)
    put(heap, tube(edge + np.array([0, 0.004, 0]), 0.035, 6, flat=0.35), DARK, (0.65, 0.0), 60, True)


def words(text, size, bold):
    line = bpy.data.curves.new('words', 'FONT')
    line.body, line.size, line.align_x, line.align_y, line.offset, line.resolution_u = text, size, 'CENTER', 'CENTER', bold, 3
    mesh = bpy.data.meshes.new_from_object(bpy.data.objects.new('words', line))
    cut = bmesh.new()
    cut.from_mesh(mesh)
    for y in np.arange(-size / 2, size / 2, 0.035):
        bmesh.ops.bisect_plane(cut, geom=[*cut.verts, *cut.edges, *cut.faces], plane_co=(0, y, 0), plane_no=(0, 1, 0))
    cut.to_mesh(mesh)
    cut.free()
    mesh.calc_loop_triangles()
    return np.array([spot.co[:2] for spot in mesh.vertices]), np.array([part.vertices[:] for part in mesh.loop_triangles])


def lettering(heap, spec, level, lower, upper):
    if level > 1:
        return
    ink = tone('#0c1220')
    for side in (1, -1):
        for text, size, z, y in (('POLICE', 0.36, 0.03, 0.71), ('911', 0.12, -1.9, 1.0)):
            flat, faces = words(text, size, 0.035 * size)
            flat[:, 0] *= 1.12
            points, normals = surface(lower, 'side', z - flat[:, 0] * side, y + flat[:, 1], 0.003)
            mirror = np.array([side, 1, 1])
            points, normals = points * mirror, normals * mirror
            way = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]])
            if (np.einsum('ij,ij->i', way, normals[faces[:, 0]]) < 0).mean() > 0.5:
                faces = faces[:, ::-1]
            heap.add('trim', points, normals, faces, ink if text == 'POLICE' else tone('#d8d8d4'), (0.35, 0.0))


def pushbar(heap, spec, level, lower, upper):
    front = lower.solve('front', 0.0, 0.6)[2]
    steel = tone('#111214')
    shine = (0.42, 0.3)
    sides = (8, 5, 4)[level]
    for y, bow in ((0.46, 0.0), (0.68, 0.02), (0.9, 0.0)):
        put(heap, tube([[-0.42, y, front + 0.09], [0, y, front + 0.12 + bow], [0.42, y, front + 0.09]], 0.024, sides), steel, shine, 60)
    put(heap, box((0.27, 0.68, front + 0.115), (0.035, 0.56, 0.075), 0.01 if level == 0 else 0), steel, shine, 40, True)
    if level < 2:
        put(heap, tube([[0.42, 0.44, front + 0.09], [0.62, 0.5, front - 0.02], [0.68, 0.72, front - 0.06], [0.6, 0.88, front - 0.02], [0.42, 0.92, front + 0.09]], 0.02, sides, (0, 0, 1)), steel, shine, 60, True)
        put(heap, box((0.27, 0.45, front + 0.05), (0.05, 0.08, 0.14), 0), steel, shine, 40, True)


def lightbar(heap, spec, level, lower, upper):
    top = float(upper.solve('top', -0.2, 0.0)[1])
    high = 1.83
    z = -0.2
    bevel = 0.02 if level == 0 else 0
    put(heap, box((0, high - 0.055, z), (1.24, 0.028, 0.27), 0.008 if level == 0 else 0), tone('#0e0f10'), (0.4, 0.1))
    put(heap, box((0.5, (top + high) / 2 - 0.045, z), (0.05, high - top - 0.02, 0.16), 0), tone('#0e0f10'), (0.5, 0.0), 40, True)
    for x, wide, color in ((0.41, 0.41, '#a80d10'), (0.12, 0.16, '#a80d10'), (-0.12, 0.16, '#0d2aa8'), (-0.41, 0.41, '#0d2aa8')):
        put(heap, box((x, high, z), (wide, 0.088, 0.25), bevel), tone(color) * 0.6, (0.1, 0.0), 45, kind='glass', clear=0.62)
        put(heap, box((x, high - 0.012, z), (wide - 0.06, 0.045, 0.16), 0), tone(color) * 1.4, (0.25, 0.5))
        if level == 0:
            for k in range(3 if wide > 0.3 else 1):
                spot = x + (k - (1 if wide > 0.3 else 0)) * 0.12
                for side in (1, -1):
                    put(heap, box((spot, high, z + side * 0.085), (0.09, 0.05, 0.02), 0), tone('#c9ccd0'), (0.12, 0.9))
    if level == 0:
        spot = upper.solve('front', 0.78, 1.16)
        put(heap, lathe([(-0.09, 0.03), (-0.05, 0.062), (0.04, 0.068), (0.045, 0.058), (0.02, 0.04), (0.018, 0.0)], 16, spot + np.array([0.06, 0.05, 0.05]), 'z'), tone('#17181a'), (0.3, 0.4), 40)
        put(heap, tube([(0.3, top - 0.01, -1.3), (0.3, top + 0.45, -1.42)], [0.008, 0.003], 5), BLACK, (0.5, 0.0))


def fit(heap, spec, level, lower, upper):
    spec['upper'] = upper
    wheel(heap, spec, level)
    for axle in spec['axles']:
        well(heap, spec, axle, level)
    bars(heap, lower, spec, level)
    lamps(heap, lower, spec, level)
    handles(heap, lower, spec, level)
    mirrors(heap, spec, level)
    wipers(heap, upper, spec, level)
    cabin(heap, spec, level, upper)
    under(heap, spec, level)
    for face, y, lift, z in spec['plates']:
        plate(heap, lower, face, y, level, lift, z)
    for extra in spec.get('extras', ()):
        extra(heap, spec, level, lower, upper)
