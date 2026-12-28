import math

import bmesh

from shapes import MM, bridge, cut, eased, lathe, place, slab


def fluted(name, line, paint, count=26, deep=0.9, axis='X', at=0, y=0, z=0, bevel=0.25):
    mesh = bmesh.new()
    rings = []
    for along, radius, *rough in line:
        ring = []
        for i in range(count * 4):
            angle = i / (count * 4) * math.tau
            size = radius - (deep if rough and i % 4 > 1 else 0)
            a, b = math.cos(angle) * size, math.sin(angle) * size
            ring.append({'X': (along, y + a, z + b), 'Y': (at + a, along, z + b), 'Z': (at + a, y + b, along)}[axis])
        rings.append(ring)
    bridge(mesh, rings)
    return eased(place(name, mesh, paint), bevel)


def lens(x, radius, way, paint, bulge=1.6, z=0):
    line = [(x - way * 1.2, radius), *[(x + way * bulge * (1 - (step / 6) ** 2), max(0.2, radius * step / 6)) for step in range(6, -1, -1)]]
    return lathe('lens', line if way > 0 else line[::-1], paint, z=z, sides=40)


def hexed(x, z, way, face, radius, paint, dark, tall=2.0):
    spots = [(face - 1, radius), (face + tall * 0.8, radius), (face + tall, radius * 0.86)]
    head = lathe('hex', [(way * along, size) for along, size in spots][::way], paint, z=z, axis='Y', at=x, sides=20)
    ring = [(x + math.cos(i / 6 * math.tau) * radius * 0.52, z + math.sin(i / 6 * math.tau) * radius * 0.52) for i in range(6)]
    return cut(head, slab('socket', ring, *sorted((way * (face + tall - 1.6), way * (face + 5))), dark, 0))


def toothed(start, end, top, paint, half=10.5, deep=2.9, step=10.0, wide=5.3):
    line = [(start, top - 9.6), (end, top - 9.6), (end, top)]
    x = end - (end - start - wide - math.floor((end - start - wide * 2) / step) * step) / 2
    while x - wide > start + 1:
        line += [(x, top), (x, top - deep), (x - wide, top - deep), (x - wide, top)]
        x -= step
    line.append((start, top))
    rail = slab('rail', line, -half, half, paint, 0.35)
    for way in (-1, 1):
        for vert in rail.data.vertices:
            if vert.co.y * way > 0 and vert.co.z > (top - 2.2) * MM:
                vert.co.y = way * (half - 2.2) * MM
    return cut(rail, *[slab('under', [(start - 5, top - 9.8), (end + 5, top - 9.8), (end + 5, top - 5.6), (start - 5, top - 5.6)], *sorted((way * (half - 2.6), way * (half + 5))), paint, 0) for way in (-1, 1)])
