import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).parent))
import pack
import portrait
from paint import enamel, laminate, plain, polymer, steel
from shapes import MM, block, cut, join, lathe, loft, polish, slab, strap
from smithy import called, shown

OUT = called()[0]
paints = []


def coat(paint):
    paints.append(paint)
    return paint.material


def cloth(name, tone, grain=2.4):
    return coat(polymer(name, tone, rough=0.85, grain=grain, wear=0.4, dust=0.3))


def dark():
    return coat(steel('dark', (0.09, 0.09, 0.092), rough=0.38, wear=1.0))


def bright():
    return coat(steel('bright', (0.38, 0.375, 0.36), bare=(0.58, 0.57, 0.55), rough=0.26, wear=0.6))


def shifted(items, x=0, y=0, z=0, turn=0, axis='Y'):
    for item in items:
        item.data.transform(Matrix.Translation((x * MM, y * MM, z * MM)) @ Matrix.Rotation(turn, 4, axis))
    return items


def trigger():
    shine, black = bright(), dark()
    blade = slab('blade', [(-12, 36, 5), (14, 36, 5), (18, 24, 6), (17, 12, 6), (9, -8, 18), (10, -26, 16), (19, -42, 3), (14, -45, 2), (1, -28, 16), (-1, -8, 16), (2, 8, 8), (-12, 14, 5)], -5, 5, shine, 2, 4, 9)
    cut(blade, *[lathe('hole', [(-9, wide), (9, wide)], black, axis='Y', at=x, z=z, sides=36) for x, z, wide in ((8, 25, 3.4), (6, 10, 4.6))])
    blade.data.transform(Matrix.Rotation(math.pi / 2, 4, 'Y'))
    pin = lathe('pin', [(-10, 3), (-9, 3.8), (9, 3.8), (10, 3)], black, axis='Y', at=-24, z=30, sides=30)
    turns = [lathe('coil', [(i * 3.2, 5.6), (i * 3.2 + 0.3, 6.4), (i * 3.2 + 1.3, 6.4), (i * 3.2 + 1.6, 5.6)], shine, z=30, sides=36) for i in range(13)]
    core = lathe('core', [(-3, 4.2), (43, 4.2)], black, z=30, sides=26)
    return [blade, pin, *turns, core]


def shoes():
    knit, rubber, foam, lace = cloth('knit', (0.012, 0.05, 0.17), 1.6), coat(polymer('rubber', (0.02, 0.02, 0.022), rough=0.7)), coat(polymer('foam', (0.34, 0.34, 0.33), rough=0.7, grain=0.6, wear=0.2)), cloth('lace', (0.36, 0.36, 0.35), 1)
    upper = loft('upper', [(-128, 46, 26, 34, 2.6), (-122, 50, 31, 42, 2.6), (-92, 52, 34, 45, 2.5), (-60, 50, 35, 42, 2.4), (-20, 42, 37, 33, 2.4), (30, 32, 42, 24, 2.4), (80, 27, 44, 19, 2.4), (116, 24, 37, 15, 2.4), (134, 21, 22, 10, 2.3)], knit, 64, 6)
    cut(upper, lathe('collar', [(60, 20), (120, 30)], rubber, axis='Z', at=-84, sides=48))
    sole = loft('sole', [(-140, 6, 22, 8, 4), (-136, 8, 32, 15, 4), (-80, 8, 37, 15, 4), (-20, 5, 36, 12, 4), (40, 4, 44, 11, 4), (100, 6, 43, 10, 4), (134, 11, 28, 8, 4), (144, 15, 14, 5, 3)], foam, 64, 6)
    tread = loft('tread', [(-138, -6, 24, 3, 4), (-130, -8, 32, 4, 4), (-20, -9, 34, 4, 4), (60, -9, 43, 4, 4), (120, -4, 34, 3.4, 4), (140, 4, 16, 3, 4)], rubber, 48, 5)
    stripes = [slab('stripe', [(x, 14, 2), (x + 18, 14, 2), (x - 10, 66 - i * 12, 2), (x - 28, 66 - i * 12, 2)], *sorted((way * 27, way * (36 + i * 2.2))), foam, 1, 2) for i, x in enumerate((-62, -30)) for way in (-1, 1)]
    laces = [slab('lace', [(x - 4, z, 2), (x + 4, z - 2.6, 2), (x + 4, z + 2.4, 2), (x - 4, z + 5, 2)], -20, 20, lace, 1.4, 3) for x, z in ((-34, 77), (-20, 72), (-6, 67), (8, 61.4), (22, 57))]
    return [upper, sole, tread, *stripes, *laces]


def bag():
    canvas, web, trim = cloth('canvas', (0.034, 0.038, 0.02)), cloth('web', (0.016, 0.016, 0.013), 1.4), dark()
    body = loft('body', [(-190, 0, 74, 118, 4), (-184, 0, 84, 128, 4), (-60, 0, 92, 132, 4), (90, 0, 86, 124, 4), (150, 0, 70, 108, 3.4), (176, 0, 44, 80, 3)], canvas, 72, 6, across='Z')
    lower = loft('lower', [(-168, 0, 116, 88, 4), (-160, 0, 128, 96, 4), (-40, 0, 128, 96, 4), (-30, 0, 116, 88, 4)], canvas, 64, 5, across='Z')
    upper = loft('upper', [(10, 0, 112, 74, 4), (18, 0, 121, 82, 4), (100, 0, 116, 78, 4), (108, 0, 104, 70, 4)], canvas, 64, 5, across='Z')
    lines = [block('line', (x, x + 26), (117, 131), (-172, 104), web, 1.6, 2) for x in (-60, 34)]
    rows = [block('row', (-82, 82), (125.4, 130.4), (z, z + 11), web, 1.4, 2) for z in (-60, -90, -120)]
    clips = [block('clip', (x - 4, x + 30), (128, 138), (z, z + 20), trim, 3, 3) for x in (-60, 34) for z in (-22, 90)]
    zipper = block('zip', (-78, 78), (112, 122), (84, 88), trim, 1.2, 2)
    loop = strap('loop', [(-26, 168), (-26, 196, 14), (26, 196, 14), (26, 168)], 22, 6, web, bevel=1.4)
    return [body, lower, upper, *lines, *rows, *clips, zipper, loop]


def jerry():
    red, black = coat(enamel('red', (0.17, 0.008, 0.006), rough=0.42, wear=0.9)), dark()
    body = slab('body', [(-118, -160, 26), (118, -160, 26), (118, 118, 22), (70, 150, 20), (-118, 150, 26)], -44, 44, red, 16, 6, 8)
    for way in (-1, 1):
        for lean in (-1, 1):
            cut(body, slab('press', [(-86, lean * -100 - 12, 5), (-70, lean * -100 - 12, 5), (86, lean * 92 - 12, 5), (70, lean * 92 - 12, 5)], *sorted((way * 39, way * 60)), red, 3, 3))
    seam = slab('seam', [(-121, -163, 28), (121, -163, 28), (121, 119, 23), (71, 153, 21), (-121, 153, 28)], -2.4, 2.4, red, 1, 2, 8)
    bars = [slab('bar', [(-86, 146, 4), (-86, 186, 14), (34, 186, 14), (34, 146, 4), (22, 146, 3), (22, 174, 8), (-74, 174, 8), (-74, 146, 3)], y - 6, y + 6, red, 3.4, 3, 6) for y in (-26, 0, 26)]
    neck = shifted([lathe('neck', [(0, 24), (22, 24), (23, 29), (30, 29), (31, 24)], red, sides=48), lathe('cap', [(28, 26), (29, 30), (44, 30), (46, 27)], black, sides=14)], x=88, z=120, turn=-0.86)
    return [body, seam, *bars, *neck]


def lumber():
    pine = [coat(laminate(f'pine{i}', light, tone, 26.0)) for i, (light, tone) in enumerate((((0.3, 0.17, 0.07), (0.18, 0.09, 0.032)), ((0.24, 0.13, 0.05), (0.14, 0.068, 0.024))))]
    boards = []
    for i, (y, z, turn, long) in enumerate(((-52, 0, 0.0, 0), (52, 0, 0.012, 24), (-30, 42, 0.05, -16), (62, 42, -0.035, 10), (10, 84, 0.12, -6))):
        boards += shifted([block('plank', (-430 + long, 430 + long), (-46, 46), (-19, 19), pine[i % 2], 3, 2)], y=y, z=z, turn=turn, axis='Z')
    return boards


def door():
    paint, brassy = coat(polymer('paint', (0.13, 0.17, 0.15), rough=0.55, grain=0.5, wear=0.5)), coat(plain('brass', (0.62, 0.4, 0.13), 0.28, 1.0))
    body = block('door', (-400, 400), (-20, 20), (-180, 180), paint, 3, 2)
    spots = [(x0, x1, z0, z1) for x0, x1 in ((-350, -70), (-20, 340)) for z0, z1 in ((-140, -18), (18, 140))]
    for x0, x1, z0, z1 in spots:
        cut(body, block('panel', (x0, x1), (11, 40), (z0, z1), paint, 0))
    raised = [block('raise', (x0 + 20, x1 - 20), (6, 17), (z0 + 20, z1 - 20), paint, 7, 2) for x0, x1, z0, z1 in spots]
    knob = lathe('knob', [(18, 22), (24, 22), (25, 9), (42, 9), (46, 20), (58, 25), (70, 20), (74, 8)], brassy, axis='Y', at=-44, z=160, sides=44)
    return [body, *raised, knob]


def table():
    wood = coat(laminate('oak', (0.17, 0.075, 0.026), (0.1, 0.04, 0.013), 22.0))
    top = block('top', (-330, 90), (-150, 150), (90, 112), wood, 5, 3)
    apron = [block('apron', (-305, 65), sorted((way * 118, way * 132)), (52, 92), wood, 2, 2) for way in (-1, 1)] + [block('apron', (x, x + 14), (-130, 130), (52, 92), wood, 2, 2) for x in (-305, 51)]
    legs = [block('leg', (x, x + 26), (y, y + 26), (-170, 92), wood, 3, 2) for x in (-312, 46) for y in (-138, 112)]
    sides = [block('side', (x, x + 18), (-70, 90), (-170, 230), wood, 3, 2) for x in (140, 372)]
    shelves = [block('shelf', (150, 380), (-66, 86), (z, z + 16), wood, 2.4, 2) for z in (-150, -30, 90, 212)]
    return [top, *apron, *legs, *sides, *shelves, block('back', (150, 380), (-72, -62), (-168, 226), wood, 1, 1)]


def armor():
    shell, web, trim = cloth('shell', (0.022, 0.024, 0.017)), cloth('web', (0.036, 0.038, 0.026), 1.4), dark()
    front = slab('front', [(-130, -170, 26), (130, -170, 26), (138, 30, 26), (92, 96, 40), (82, 168, 14), (46, 168, 14), (38, 118, 26), (-38, 118, 26), (-46, 168, 14), (-82, 168, 14), (-92, 96, 40), (-138, 30, 26)], -20, 20, shell, 11, 5, 8)
    plate = slab('plate', [(-108, -150, 20), (108, -150, 20), (108, 40, 20), (74, 96, 20), (-74, 96, 20), (-108, 40, 20)], 14, 30, shell, 6, 4, 6)
    rows = [block('row', (-100, 100), (28, 32.6), (z, z + 17), web, 1.6, 2) for z in (-20, 14, 48)]
    pouches = [slab('pouch', [(x, -142, 8), (x + 60, -142, 8), (x + 60, -36, 8), (x, -36, 8)], 26, 56, shell, 6, 4, 5) for x in (-98, -30, 38)]
    flaps = [slab('flap', [(x - 2, -74, 8), (x + 62, -74, 8), (x + 62, -32, 6), (x - 2, -32, 6)], 26, 60, web, 4, 3, 5) for x in (-98, -30, 38)]
    buckles = [block('buckle', (x - 20, x + 20), (16, 27), (132, 154), trim, 3, 3) for x in (-64, 64)]
    return [front, plate, *rows, *pouches, *flaps, *buckles]


def aid():
    red, white, trim = coat(enamel('red', (0.18, 0.008, 0.007), rough=0.4, wear=0.5)), coat(polymer('white', (0.42, 0.42, 0.41), rough=0.6, grain=0.4, wear=0.2)), bright()
    body = block('case', (-150, 150), (-46, 46), (-96, 96), red, 16, 6)
    seam = block('seam', (-152, 152), (-3, 3), (-98, 98), red, 1.4, 2)
    cross = [slab('cross', [(-58, -20), (-20, -20), (-20, -58), (20, -58), (20, -20), (58, -20), (58, 20), (20, 20), (20, 58), (-20, 58), (-20, 20), (-58, 20)], 45, 48.6, white, 1, 2)]
    loop = slab('loop', [(-52, 92, 4), (-52, 124, 14), (52, 124, 14), (52, 92, 4), (40, 92, 3), (40, 112, 8), (-40, 112, 8), (-40, 92, 3)], -9, 9, red, 4, 3, 6)
    latches = [block('latch', (x - 12, x + 12), (-14, 14), (92, 101), trim, 2, 3) for x in (-104, 104)]
    return [body, seam, *cross, loop, *latches]


def tin(tone):
    return coat(enamel('tin', tone, rough=0.36, wear=0.9)), bright(), coat(polymer('paper', (0.36, 0.31, 0.2), rough=0.75, grain=0.6, wear=0.5))


def oil():
    body, trim, paper = tin((0.01, 0.045, 0.02))
    hoop = lambda name, low, high, grow, paint: loft(name, [(low, 0, 28, 42, 4), (low + 0.4, 0, 28 + grow, 42 + grow, 4), (high - 0.4, 0, 28 + grow, 42 + grow, 4), (high, 0, 28, 42, 4)], paint, 72, 1, across='Z')
    can = loft('can', [(-70, 0, 26, 40, 4), (-68, 0, 28, 42, 4), (52, 0, 28, 42, 4), (56, 0, 26, 40, 4), (66, 0, 14, 20, 2.6)], body, 72, 4, across='Z')
    drop = lathe('drop', [(27, 1), (28.4, 9), (29.6, 10), (30, 9)], body, axis='Y', z=-12, sides=36)
    point = slab('point', [(-8.6, -8), (8.6, -8), (0, 13, 3)], 27, 30, body, 0.6, 2)
    spout = lathe('spout', [(62, 13), (70, 13), (71, 10), (76, 9), (112, 3), (114, 2)], trim, axis='Z', sides=36)
    return [can, hoop('rim', -72, -66, 1.4, trim), hoop('rim', 48, 54, 1.4, trim), hoop('label', -44, 26, 0.7, paper), hoop('band', -38, -33, 1, body), hoop('band', 16, 21, 1, body), drop, point, spout]


def wax():
    body, trim, paper = tin((0.16, 0.07, 0.01))
    low = lathe('low', [(-16, 40), (-15, 43), (8, 43), (9, 42)], trim, axis='Y', sides=88)
    lid = lathe('lid', [(6, 44), (7, 45.6), (22, 45.6), (24, 43), (24.6, 38), (23.4, 36)], body, axis='Y', sides=88)
    label = lathe('label', [(23, 35), (24.4, 34.4), (24.6, 1)], paper, axis='Y', sides=72)
    bow = strap('bow', [(-15, -20), (6, -10, 14), (6, 10, 14), (-15, 20)], 2.4, 2.8, body, y=25.4, bevel=0.6)
    line = slab('line', [(-15.6, -20), (-14.4, -20), (-14.4, 20), (-15.6, 20)], 24.4, 26, body, 0.3)
    return [low, lid, label, bow, line]


pack.clear()
made = {'gear-trigger': trigger, 'gear-shoes': shoes, 'gear-pack': bag, 'gear-can': jerry, 'gear-lumber': lumber, 'gear-door': door, 'gear-table': table, 'gear-armor': armor, 'gear-aid': aid, 'oil': oil, 'wax': wax}[OUT.stem]()
item = polish(join(OUT.stem, made))
item.matrix_world = Matrix.Rotation(math.pi / 2, 4, 'Z')
shown(paints)
portrait.frame(OUT)
