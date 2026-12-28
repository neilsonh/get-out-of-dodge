import math

import bmesh

from paint import MM, Paint
from shapes import bridge, eased, lathe, place


def wrapped(mark, middle, radius):
    image, low, high, _ = mark[:4]
    return image, low, high, (middle, radius), *mark[4:]


def drab(name, tone, rough=0.56, chips=1.0, primer=(0.13, 0.042, 0.02), under=(0.34, 0.33, 0.31), marks=(), ink=(0.5, 0.4, 0.13)):
    paint = Paint(name)
    wide = paint.noise(paint.scaled(1, 1, 1), 8, 4)
    broad = paint.noise(paint.scaled(1, 1, 1), 30, 5)
    patchy = paint.noise(paint.scaled(1, 1, 1), 170, 5, 0.65)
    grit = paint.noise(paint.scaled(1, 1, 1), 1100, 3, 0.6)
    flakes = paint.noise(paint.scaled(1, 1.5, 1.5), 85, 7, 0.68)
    scored = paint.noise(paint.scaled(30, 1300, 1300, (0.0, 0.2, 0.05)), 1, 2, 0.4)
    slashed = paint.noise(paint.scaled(260, 260, 26, (0.4, 0.5, 0.0)), 1, 2, 0.4)
    scratch = paint.times(paint.add(paint.between(scored, 0.66, 0.73), paint.times(paint.between(slashed, 0.7, 0.77), 0.5)), paint.between(broad, 0.42, 0.62))
    rub = paint.between(wide, 0.44, 0.66, 0.0, 0.055 * chips)
    rim = paint.times(paint.ridges(1.4), paint.between(patchy, 0.32, 0.62, 0.3, 1.5))
    rim = paint.between(rim, 0.012, 0.09, 0.0, 0.16 * chips)
    field = paint.add(flakes, paint.add(rub, rim))
    bared = paint.between(field, 0.675, 0.69)
    primed = paint.between(field, 0.655, 0.667)
    crevice = paint.between(paint.shut(8), 0.3, 0.9, 1.0, 0.0)
    color = paint.mix(paint.between(broad, 0.3, 0.72), tone, tuple(value * 1.32 for value in tone))
    color = paint.mix(paint.between(wide, 0.42, 0.7, 0.0, 0.4), color, (tone[0] * 1.9, tone[1] * 1.75, tone[2] * 2.0))
    color = paint.mix(paint.between(patchy, 0.52, 0.8, 0.0, 0.35), color, tuple(value * 0.6 for value in tone))
    color = paint.mix(paint.times(scratch, 0.5), color, tuple(min(1, value * 2.8) for value in tone))
    height = paint.add(paint.times(grit, 0.5), paint.times(scratch, -0.5))
    for image, low, high, side in marks:
        inked = paint.times(paint.picture(image, low, high, side), paint.between(paint.add(patchy, paint.times(broad, 0.4)), 0.78, 0.62, 0.35, 0.95))
        color = paint.mix(inked, color, ink)
        height = paint.add(height, paint.times(inked, 0.25))
    color = paint.mix(primed, color, primer)
    color = paint.mix(bared, color, under)
    color = paint.mix(paint.times(crevice, 0.72), color, (0.018, 0.014, 0.008))
    gloss = paint.add(paint.between(broad, 0.3, 0.7, rough - 0.06, rough + 0.08), paint.add(paint.times(grit, 0.07), paint.add(paint.times(crevice, 0.22), paint.times(bared, -0.16))))
    height = paint.add(height, paint.add(paint.times(primed, -1.6), paint.times(bared, -1.4)))
    return paint.finish(color, gloss, paint.between(bared, 0.0, 1.0, 0.16, 1.0), height, 0.06, 0.6)


def bead(name, x, middle, radius, paint, wide=2.6, tall=1.0, sides=132, waves=66):
    mesh = bmesh.new()
    rings = []
    for along, high in ((-1, -0.6), (-0.6, 0.5), (0, 1), (0.6, 0.5), (1, -0.6)):
        ring = []
        for i in range(sides):
            angle = i / sides * math.tau
            ripple = 0.72 + 0.28 * math.cos(i / sides * math.tau * waves) + 0.1 * math.sin(angle * 7)
            far = radius + high * tall * (ripple if high > 0 else 1)
            ring.append((x + along * wide + 0.35 * math.sin(angle * 11) + 0.25 * math.sin(angle * 5), math.cos(angle) * far, middle + math.sin(angle) * far))
        rings.append(ring)
    bridge(mesh, rings, caps=False)
    return place(name, mesh, paint)


def seam(name, start, end, angle, middle, radius, paint, wide=2.2, tall=0.8, step=2.0):
    mesh = bmesh.new()
    count = int((end - start) / step)
    rows = []
    for i in range(count + 1):
        x = start + (end - start) * i / count
        ripple = 0.75 + 0.25 * (i % 2) + 0.1 * math.sin(i * 0.7)
        row = []
        for along, high in ((-1, -0.6), (-0.5, 0.6), (0.5, 0.6), (1, -0.6)):
            far = radius + high * tall * (ripple if high > 0 else 1)
            turn = angle + (along * wide + 0.25 * math.sin(i * 0.37)) / radius
            row.append((x, math.cos(turn) * far, middle + math.sin(turn) * far))
        rows.append(row)
    bridge(mesh, rows)
    return place(name, mesh, paint)


def sector(name, line, start, end, middle, inner, paint, steps=20, bevel=1.0, soft=2):
    mesh = bmesh.new()
    rings = []
    turns = [start + (end - start) * i / steps for i in range(steps + 1)]
    for x, radius in line:
        rings.append([(x, math.cos(a) * radius, middle + math.sin(a) * radius) for a in turns] + [(x, math.cos(a) * inner, middle + math.sin(a) * inner) for a in turns[::-1]])
    bridge(mesh, rings)
    return eased(place(name, mesh, paint), bevel, soft, 40)


def webbing(name, spots, wide, middle, low, high, paint, bevel=0.5):
    mesh = bmesh.new()
    rings = []
    for x, angle in spots:
        turns = [angle + (k / 6 - 0.5) * wide / high for k in range(7)]
        rings.append([(x, math.cos(a) * high, middle + math.sin(a) * high) for a in turns] + [(x, math.cos(a) * low, middle + math.sin(a) * low) for a in turns[::-1]])
    bridge(mesh, rings)
    return eased(place(name, mesh, paint), bevel, 1, 50)


def band(name, x, wide, middle, radius, paint, thick=2.0, sides=56):
    return lathe(name, [(x, radius - 1), (x, radius + thick * 0.6), (x + 0.8, radius + thick), (x + wide - 0.8, radius + thick), (x + wide, radius + thick * 0.6), (x + wide, radius - 1)], paint, z=middle, sides=sides)


def stud(name, x, angle, middle, radius, size, paint, tall=2.0, sides=6):
    item = lathe(name, [(radius - 1, size), (radius + tall * 0.75, size), (radius + tall, size * 0.8)], paint, axis='Z', at=x, sides=sides)
    turn = angle - math.pi / 2
    for vert in item.data.vertices:
        y, z = vert.co.y, vert.co.z
        vert.co.y = y * math.cos(turn) - z * math.sin(turn)
        vert.co.z = y * math.sin(turn) + z * math.cos(turn) + middle * MM
    return item
