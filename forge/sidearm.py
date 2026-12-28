import math

from mathutils import Matrix, Vector

from paint import Paint, scuffed
from rounds import pistol
from shapes import MM, cut, lathe, slab


def checkered(name, tone, rough=0.5, pitch=1.35, wear=1.0, lean=0.6, deep=1.0):
    paint = Paint(name)
    x, _, z = paint.split(paint.spot)
    peaks = []
    for way in (-1, 1):
        across = paint.add(paint.times(x, math.cos(lean) / (pitch * MM)), paint.times(z, way * math.sin(lean) / (pitch * MM)))
        part = paint.math('FRACT', paint.add(across, 100.25))
        peaks.append(paint.math('SUBTRACT', 1.0, paint.math('ABSOLUTE', paint.math('SUBTRACT', paint.times(part, 2.0), 1.0))))
    tip = paint.math('MINIMUM', *peaks)
    flat = paint.between(paint.math('ABSOLUTE', paint.split(paint.facing)[1]), 0.8, 0.92)
    cut_ = paint.times(paint.between(tip, 0.34, 0.06), flat)
    broad = paint.noise(paint.scaled(1, 1, 1), 40, 4)
    patchy = paint.noise(paint.scaled(1, 1, 1), 190, 5, 0.65)
    rubbed = paint.times(paint.times(paint.between(tip, 0.5, 0.86), flat), paint.between(paint.add(paint.times(broad, 0.7), paint.times(patchy, 0.3)), 0.42, 0.62, 0.1, 1.0))
    rim = scuffed(paint, patchy, 2.4, wear)
    crevice = paint.between(paint.shut(4), 0.3, 0.88, 1.0, 0.0)
    color = paint.mix(paint.between(broad, 0.3, 0.7), tone, tuple(value * 1.4 for value in tone))
    color = paint.mix(paint.times(paint.math('ADD', rubbed, rim, True), 0.28), color, tuple(min(1, value * 2.6) for value in tone))
    color = paint.mix(paint.times(cut_, 0.62), color, tuple(value * 0.2 for value in tone))
    color = paint.mix(paint.times(crevice, 0.6), color, tuple(value * 0.14 for value in tone))
    gloss = paint.add(paint.between(broad, 0.3, 0.7, rough - 0.05, rough + 0.07), paint.add(paint.times(cut_, 0.2), paint.times(rubbed, -0.12)))
    height = paint.add(paint.times(cut_, -6.0 * deep), paint.times(patchy, 0.4))
    return paint.finish(color, gloss, 0.0, height, 0.05, 0.5)


def dome(wide, shoulder, top, low, power=2.4, count=14):
    ring = []
    for i in range(count + 1):
        angle = i / count * math.pi
        c, s = math.cos(angle), math.sin(angle)
        ring.append((math.copysign(abs(c) ** (2 / power), c) * wide, shoulder + abs(s) ** (2 / power) * (top - shoulder)))
    return [(wide, low), *ring, (-wide, low)]


def both(half):
    return [*half, *[(-y, z, *r) for y, z, *r in half[::-1]]]


def combed(item, xs, wide, low, high, face, deep, paint, lean=0.0):
    for way in (-1, 1):
        cut(item, *[slab('comb', [(x, low), (x + wide, low), (x + wide + lean * (high - low), high), (x + lean * (high - low), high)], *sorted((way * (face - deep), way * (face + 6))), paint, 0) for x in xs])
    return item


def tilted(items, angle, x, z):
    middle = Vector((x * MM, 0, z * MM))
    turn = Matrix.Translation(middle) @ Matrix.Rotation(-angle, 4, 'Y') @ Matrix.Translation(-middle)
    for item in items:
        item.data.transform(turn)
    return items


def slotted(x, z, way, face, radius, paint, dark, tall=1.4, turn=0.4):
    head = lathe('screw', [(way * (face - 2), radius), (way * (face + tall * 0.6), radius), (way * (face + tall), radius * 0.86)], paint, z=z, axis='Y', at=x, sides=22)
    c, s = math.cos(turn) * radius * 1.3, math.sin(turn) * radius * 1.3
    a, b = -math.sin(turn) * 0.5, math.cos(turn) * 0.5
    tool = slab('slit', [(x - c - a, z - s - b), (x + c - a, z + s - b), (x + c + a, z + s + b), (x - c + a, z - s + b)], *sorted((way * (face + tall - 0.9), way * (face + tall + 3))), dark, 0)
    return cut(head, tool)


def stack(foot, crown, angle, count, wide, brass, copper, split=0.0, scale=1.0, long=1.0):
    made = []
    for i in range(count):
        t = i / max(1, count - 1)
        x, z = crown[0] + (foot[0] - crown[0]) * t, crown[1] + (foot[1] - crown[1]) * t
        side = split * (1 if i % 2 else -1) * (1 if i else 0)
        shells = pistol(0, 0, 0, brass, copper)
        for item in shells:
            item.data.transform(Matrix.Translation(Vector((x * MM, side * MM, z * MM))) @ Matrix.Rotation(-angle, 4, 'Y') @ Matrix.Diagonal((long, scale, scale, 1)))
        made += shells
    return made
