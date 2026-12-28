import math
import sys
from pathlib import Path

import bmesh
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).parent))
import pack
from craft import deliver, hide, shell, timber
from paint import Paint, steel
from shapes import block, bridge, cut, eased, lathe, oval, place, slab

out, *rest = sys.argv[sys.argv.index('--') + 1:]
pack.clear()


def wound(name, tone, dirt, pitch=21.0):
    paint = Paint(name)
    x, y, z = paint.split(paint.spot)
    turn = paint.math('DIVIDE', paint.math('ARCTAN2', y, z), math.tau)
    share = paint.math('FRACT', paint.add(paint.math('DIVIDE', x, pitch * 0.001), turn))
    weave = paint.noise(paint.scaled(900, 2600, 2600), 1, 3, 0.6)
    broad = paint.noise(paint.scaled(1, 1, 1), 34, 5, 0.6)
    lap = paint.between(share, 0.0, 0.05, 1.0, 0.0)
    color = paint.mix(paint.between(weave, 0.3, 0.7), tone, tuple(value * 0.72 for value in tone))
    color = paint.mix(paint.between(broad, 0.36, 0.66, 0.08, 0.85), color, dirt)
    color = paint.mix(paint.times(lap, 0.8), color, tuple(value * 0.3 for value in dirt))
    height = paint.add(paint.times(weave, 0.7), paint.add(paint.times(share, -4.5), paint.times(lap, -2.0)))
    return paint.finish(color, paint.add(0.74, paint.times(weave, 0.14)), 0.0, height, 0.11, 0.4)


def chipped(name, tone, bare, rust):
    paint = Paint(name)
    x, y, z = paint.split(paint.spot)
    patchy = paint.noise(paint.scaled(1, 1, 1), 95, 6, 0.68)
    broad = paint.noise(paint.scaled(1, 1, 1), 17, 4)
    grit = paint.noise(paint.scaled(1, 1, 1), 1300, 3, 0.6)
    nicks = paint.between(paint.noise(paint.scaled(70, 700, 700, (0.0, 0.25, 0.1)), 1, 3, 0.5), 0.69, 0.73)
    ends = paint.math('MAXIMUM', paint.between(x, -0.07, -0.035, 1.0, 0.0), paint.between(z, 0.055, 0.085))
    bias = paint.add(paint.times(paint.between(paint.ridges(1.6), 0.01, 0.1), 0.13), paint.add(paint.times(ends, 0.24), paint.between(broad, 0.42, 0.72, -0.03, 0.07)))
    gone = paint.between(paint.add(patchy, bias), 0.61, 0.632)
    gone = paint.math('MAXIMUM', gone, paint.times(nicks, 0.85))
    rim = paint.math('SUBTRACT', paint.between(paint.add(patchy, bias), 0.585, 0.615), gone, True)
    metal = paint.mix(paint.between(paint.noise(paint.scaled(1, 1, 1), 240, 4, 0.6), 0.42, 0.62), bare, rust)
    color = paint.mix(paint.between(broad, 0.3, 0.72), tone, tuple(value * 0.62 for value in tone))
    color = paint.mix(paint.times(rim, 0.6), color, tuple(value * 0.4 for value in tone))
    color = paint.mix(gone, color, metal)
    color = paint.mix(paint.times(paint.between(paint.shut(6), 0.3, 0.88, 1.0, 0.0), 0.6), color, (0.014, 0.011, 0.009))
    gloss = paint.add(paint.between(broad, 0.3, 0.7, 0.34, 0.46), paint.add(paint.times(grit, 0.08), paint.times(gone, 0.12)))
    return paint.finish(color, gloss, paint.times(gone, 0.75), paint.add(paint.times(grit, 0.3), paint.times(gone, -2.6)), 0.09, 0.7)


ash = timber('ash', (0.46, 0.27, 0.12), (0.27, 0.13, 0.05), gloss=0.4, wear=0.7, coarse=1.5)
tape = wound('tape', (0.5, 0.47, 0.4), (0.1, 0.082, 0.062))
red = chipped('red', (0.25, 0.017, 0.012), (0.27, 0.25, 0.23), (0.1, 0.042, 0.02))
dark = steel('dark', (0.05, 0.05, 0.052), bare=(0.42, 0.41, 0.39), rough=0.46, wear=0.9)
ground = steel('ground', (0.4, 0.4, 0.395), bare=(0.62, 0.61, 0.59), rough=0.24, wear=0.5, warm=(0.3, 0.27, 0.23), brush=0.8)
washers = hide('washers', (0.12, 0.048, 0.02), 0.5, 700, 0.7, 0.1)
brown = hide('brown', (0.085, 0.045, 0.024), 0.62, 520, 0.7, 0.1)
lacquer = shell('lacquer', (0.012, 0.011, 0.012), 0.24, 0.5)
cord = wound('cord', (0.05, 0.035, 0.03), (0.02, 0.016, 0.014), 5.0)
paints = [ash, tape, red, dark, ground, washers, brown, lacquer, cord]
ASH, TAPE, RED, DARK, GROUND, WASHERS, BROWN, LACQUER, CORD = (paint.material for paint in paints)

mixed = lambda a, b, share: a + (b - a) * max(0.0, min(1.0, share))
soft = lambda low, high, value: (lambda t: t * t * (3 - 2 * t))(max(0.0, min(1.0, (value - low) / (high - low))))


def tubed(name, rings, paint, bevel=0, caps=True):
    mesh = bmesh.new()
    bridge(mesh, rings, caps=caps)
    return eased(place(name, mesh, paint), bevel, 2, 50)


def slim(item, across):
    item.data.transform(Matrix.Diagonal((1, across, 1, 1)))
    return item


def bat():
    wood = lathe('wood', [(-86, 6), (-85, 17), (-81, 23), (-75, 24.6), (-69, 22.5), (-64, 16.5), (-58, 13.2), (-40, 12.4), (40, 12.2), (150, 13), (240, 15.4), (330, 19.6), (420, 25), (500, 29.4), (580, 32), (650, 33), (715, 32.6), (738, 30.2), (752, 25), (758, 18), (757, 12), (751, 7)], ASH, sides=36)
    wrap = lathe('wrap', [(-60, 13), (-59, 14.6), (-52, 14), (40, 13.8), (150, 14.5), (186, 15.2), (187, 13)], TAPE, sides=28)
    return [wood, wrap]


def crowbar():
    line = [(-84, -11, 0.2), (-74, -8, 0.55), (-55, -3.4, 1), (-30, -0.5, 1), (0, 0, 1), (250, 0, 1), (500, 0, 1), (545, 0, 1)]
    for i in range(1, 15):
        angle = i / 14 * math.radians(148)
        line.append((545 + math.sin(angle) * 42, 42 - math.cos(angle) * 42, 1 - soft(6, 14, i) * 0.55))
    x, z = line[-1][:2]
    line += [(x - 15, z - 5, 0.3), (x - 32, z - 13, 0.14)]
    rings = []
    for i, (x, z, full) in enumerate(line):
        a, b = line[max(0, i - 1)], line[min(len(line) - 1, i + 1)]
        ahead = math.atan2(b[1] - a[1], b[0] - a[0])
        ring = []
        for k in range(12):
            angle = math.radians(k * 30)
            hexed = 10.6 / math.cos((angle + math.pi / 6) % (math.pi / 3) - math.pi / 6)
            y, up = math.cos(angle) * hexed, math.sin(angle) * hexed
            wide = max(-1, min(1, math.cos(angle) * 1.25)) * mixed(17.5, 11.5, full)
            tall = max(-1, min(1, math.sin(angle) * 1.25)) * mixed(1.0, 10.4, full)
            y, up = mixed(wide, y, full * 2 - 1), mixed(tall, up, full * 2 - 1)
            ring.append((x - math.sin(ahead) * up, y, z + math.cos(ahead) * up))
        rings.append(ring)
    bar = tubed('bar', rings, RED, 1.1)
    x, z = line[-1][:2]
    wedge = bmesh.new()
    lean = math.atan2(z - line[-3][1], x - line[-3][0])
    ways = lambda along, up: (x + math.cos(lean) * along - math.sin(lean) * up, z + math.sin(lean) * along + math.cos(lean) * up)
    tip = [(8, -6.5), (-27, -1.2), (-27, 1.2), (8, 6.5)]
    bridge(wedge, [[(*[ways(along, up)[0]], y, ways(along, up)[1]) for along, y in tip] for up in (-20, 20)])
    return [cut(bar, place('wedge', wedge, RED))]


def knife():
    spine = [(48, 16), (150, 16), (196, 15.4), (212, 11.5), (232, 9.6), (250, 8.8), (261, 7.6), (264.5, 6.2)]
    belly = [(48, -14.5), (62, -15.5), (190, -16), (216, -13.2), (238, -6.6), (254, 1), (262, 5), (264.5, 5.6)]

    def at(line, x):
        for (a, low), (b, high) in zip(line, line[1:]):
            if x <= b:
                return mixed(low, high, (x - a) / (b - a))
        return line[-1][1]

    along = [48, 56, 62, 66, 72, 78, 90, 110, 130, 150, 164, 172, 180, 188, 196, 204, 212, 220, 228, 236, 243, 250, 256, 260, 263, 264.5]
    rings, edges = [], []
    for x in along:
        top, low = at(spine, x), at(belly, x)
        thin = 1 - 0.55 * soft(196, 262, x)
        thick = 2.5 * thin
        deep = 0.95 * soft(64, 78, x) * (1 - soft(160, 180, x))
        back = mixed(thick, 0.7, soft(196, 214, x))
        ridge = mixed(top, low, 0.56)
        heights = [top, mixed(top, low, 0.13), mixed(top, low, 0.17), mixed(top, low, 0.37), mixed(top, low, 0.41), ridge]
        wides = [back * 0.84, thick, thick - deep, thick - deep, thick, thick]
        rings.append([(x, y, z) for y, z in zip(wides, heights)] + [(x, -y, z) for y, z in zip(wides[::-1], heights[::-1])])
        edge = 0.28
        edges.append([(x, thick, ridge), (x, edge, low + 0.4), (x, 0, low), (x, -edge, low + 0.4), (x, -thick, ridge)])
    blade, bevel = tubed('blade', rings, DARK), tubed('bevel', edges, GROUND)
    guard = eased(slab('guard', [(47, -31, 0), (53.5, -31, 0), (53.5, 25, 0), (47, 25, 0)], -9.5, 9.5, DARK, 0), 2.4, 3)
    for z in (-27, 21):
        cut(guard, *[lathe('hole', [(40, 0.01), (40, 2.2), (60, 2.2), (60, 0.01)], DARK, z=z, sides=12)])
    grip = [(-64, 13.6)]
    for i in range(19):
        x = -62.5 + i * 5.85
        swell = 15.2 + 1.7 * math.sin((x + 62) / 108 * math.pi) ** 2 - 0.9 * math.exp(-((x - 32) / 10) ** 2)
        grip += [(x, swell - 0.75), (x + 0.6, swell), (x + 4.9, swell), (x + 5.5, swell - 0.75)]
    handle = slim(lathe('handle', [*grip, (47, 13)], WASHERS, sides=28), 0.8)
    pommel = slim(lathe('pommel', [(-82, 11), (-80.5, 15.2), (-77, 16.6), (-68, 16.6), (-65, 15.4), (-64, 13)], DARK, sides=28), 0.86)
    nut = lathe('nut', [(-84.4, 3.4), (-84, 5), (-81, 5.4)], GROUND, sides=14)
    return [blade, bevel, guard, handle, pommel, nut]


def cased(name, stations, paint, count=24, bevel=0):
    return tubed(name, [[(x + a, y + b, z) for a, b in oval(front, side, side, power, count)] for z, x, y, front, side, power in stations], paint, bevel)


def pad(name, low, high, face, out, wide, paint=None):
    return eased(block(name, (-wide, wide), (face, out), (low, high), paint or BROWN, 0), 1.0, 2)


def studs(spots, face, paint=None):
    return [lathe('stud', [(face - 1, 3.6), (face + 0.4, 3.6), (face + 1.3, 2.4), (face + 1.6, 0.8)], paint or DARK, z=z, axis='Y', at=x, sides=12) for x, z in spots]


def sheath():
    body = cased('case', [(58, 0, 0, 20.5, 7.6, 3), (60, 0, 0, 22, 8.4, 3), (68, 0, 0, 22, 8.2, 3), (72, 0, 0, 21, 7.2, 3), (190, 0, 0, 20.4, 6.6, 3), (225, 0.5, 0, 18.6, 6.2, 3), (250, 2, 0, 14, 5.6, 2.6), (268, 4, 0, 9, 4.8, 2.2), (276, 5, 0, 4, 3, 2)], BROWN, 28)
    lip = cased('lip', [(57.4, 0, 0, 18, 5, 3), (57.6, 0, 0, 20.4, 7.4, 3), (59, 0, 0, 20.4, 7.4, 3)], BROWN, 28)
    band = cased('band', [(84, 0, 0, 21, 7, 3), (85, 0, 0, 22.6, 9, 3), (99, 0, 0, 22.4, 8.8, 3), (100, 0, 0, 21, 7, 3)], BROWN, 28)
    tip = cased('tip', [(243, 1.6, 0, 15, 5.6, 2.6), (244, 1.6, 0, 16.6, 7, 2.6), (262, 3.3, 0, 12.4, 6.4, 2.4), (274, 4.8, 0, 7.6, 5, 2.2), (280, 5.4, 0, 3, 2, 2)], DARK, 28)
    back = pad('back', -18, 96, 9.2, 13.4, 17)
    stem = pad('stem', 58, 94, 5, 11, 15)
    return [body, lip, band, tip, back, stem, *studs([(-9, 80), (9, 80)], 9)]


def scabbard():
    bow = lambda z: -0.6 - 33 * max(0.0, (z - 260) / 500) ** 1.7 + (0.9 if z < 300 else 0.9 * max(0, 1 - (z - 300) / 200))
    rows = [(z, bow(z), 0, front, side, 2.5) for z, front, side in [(70, 20, 11), (71, 21.4, 12), (150, 21.2, 12), (260, 21, 11.8), (360, 20.8, 11.6), (450, 20.6, 11.4), (530, 20.4, 11.2), (600, 20, 11), (660, 19.6, 10.8), (715, 19, 10.6), (755, 18.4, 10.2), (770, 17, 9.6), (776, 13, 7)]]
    body = cased('case', rows, LACQUER, 28)
    mouth = cased('mouth', [(67, 0, 0, 16, 7, 2.5), (67.2, 0, 0, 21, 12, 2.5), (68, 0, 0, 22.4, 13, 2.5), (84, 0, 0, 22.4, 13, 2.5), (85, 0, 0, 20, 11, 2.5)], DARK, 28)
    cap = cased('cap', [(742, bow(742), 0, 17, 9, 2.5), (743, bow(743), 0, 19.9, 11.6, 2.5), (768, bow(768), 0, 18.6, 11, 2.5), (778, bow(778), 0, 13.6, 8, 2.4), (780, bow(780), 0, 6, 3, 2)], DARK, 28)
    wraps = [cased('wrap', [(low, bow(low), 0, 20, 11, 2.5), (low + 1, bow(low), 0, 23, 13.6, 2.5), (high - 1, bow(high), 0, 23, 13.6, 2.5), (high, bow(high), 0, 20, 11, 2.5)], CORD, 24) for low, high in ((120, 150), (214, 238))]
    hanger = pad('hanger', 104, 156, 12, 17.5, 15)
    return [body, mouth, cap, *wraps, hanger, *studs([(-7, 112), (7, 112)], 16.4)]


def loop():
    count = 28
    outer, inner = [oval(front, side, side, 2.2, count) for front, side in ((23, 21), (20, 18))]
    mesh = bmesh.new()
    rows = [[mesh.verts.new((a, b, z)) for a, b in ring] for ring, z in ((inner, -14), (outer, -14), (outer, 14), (inner, 14))]
    for one, two in zip(rows, [*rows[1:], rows[0]]):
        for i in range(count):
            mesh.faces.new((one[i], one[(i + 1) % count], two[(i + 1) % count], two[i]))
    ring = eased(place('ring', mesh, BROWN), 0.8, 2, 50)
    return [ring, pad('tab', -30, 24, 19.5, 24, 16), *studs([(-8, -22), (8, -22)], 23)]


made = {'knife': knife(), 'bat': bat(), 'crowbar': crowbar(), 'sheath': sheath(), 'scabbard': scabbard(), 'loop': loop()}
apart = {'bat': (0, 0, 130), 'crowbar': (0, 0, 260), 'sheath': (-160, 0, 0), 'scabbard': (-240, 0, 0), 'loop': (-160, 0, 330)}
eyes = [(120, -420, 120), (620, -260, 440), (250, -1050, 420), (-330, -620, 420), (90, 300, 40), (20, -420, 240)]
deliver('melee', [Path(out), *rest], made, paints, {}, eyes, [(90, 0, 0), (560, 0, 270), (250, 0, 200), (-190, 0, 300), (90, 0, 0), (0, 0, 140)], 1024, {'knife': 1.7, 'bat': 0.95, 'crowbar': 1, 'sheath': 0.95, 'scabbard': 0.7, 'loop': 0.7}, samples=32, apart=apart)
