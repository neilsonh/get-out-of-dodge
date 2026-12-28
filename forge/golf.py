import sys
from pathlib import Path

import bmesh

sys.path.insert(0, str(Path(__file__).parent))
import pack
from craft import deliver, hide, shell
from paint import steel
from shapes import block, bridge, cut, eased, lathe, place, rounded

args = sys.argv[sys.argv.index('--') + 1:]
pack.clear()
chrome = steel('chrome', (0.42, 0.42, 0.415), bare=(0.58, 0.575, 0.56), rough=0.2, wear=0.6, warm=(0.2, 0.17, 0.13), brush=0.25)
face = steel('face', (0.27, 0.27, 0.265), bare=(0.5, 0.49, 0.47), rough=0.46, wear=0.35)
rubber = hide('rubber', (0.02, 0.02, 0.021), 0.76, 1300, 0.35, 0.14)
coal = shell('coal', (0.02, 0.02, 0.022), 0.34, 0.5)
band = shell('band', (0.4, 0.03, 0.02), 0.36, 0.5)
paints = [chrome, face, rubber, coal, band]
CHROME, FACE, RUBBER, COAL, BAND = (paint.material for paint in paints)


def club():
    grip = lathe('grip', [(-162, 9), (-160, 13), (-155, 14), (-60, 12.6), (60, 10.8), (90, 10), (93, 8.6)], RUBBER, axis='Z', sides=28)
    grooves = []
    for i in range(26):
        z = -146 + i * 9
        grooves.append(lathe('groove', [(z, 30), (z + 1.6, 30)], RUBBER, axis='Z', sides=28))
        inner = lathe('inner', [(z - 1, 13.1 - i * 0.12), (z + 3, 13.1 - i * 0.12)], RUBBER, axis='Z', sides=28)
        cut(grooves[-1], inner)
    cut(grip, *grooves)
    collar = lathe('collar', [(90, 9.6), (91, 10.6), (97, 10.2), (98, 8)], BAND, axis='Z', sides=24)
    steps = [(94, 7.4)]
    for i in range(9):
        z = 170 + i * 52
        wide = 7.4 - i * 0.28
        steps += [(z, wide), (z + 1.6, wide - 0.28)]
    shaft = lathe('shaft', [*steps, (700, 4.9)], CHROME, axis='Z', sides=20)
    label = lathe('label', [(120, 7.6), (160, 7.6)], BAND, axis='Z', sides=20)
    ferrule = lathe('ferrule', [(672, 5.2), (676, 6.4), (692, 7.4), (693, 7.4)], COAL, axis='Z', sides=20)
    hosel = lathe('hosel', [(692, 7.6), (694, 8), (728, 8.2), (744, 7), (752, 4)], CHROME, axis='Z', sides=24)
    mesh = bmesh.new()
    outline = rounded([(-9, 738, 3), (-9, 760, 12), (10, 775, 16), (60, 779, 24), (90, 764, 20), (87, 720, 16), (66, 718, 18), (20, 735, 14), (4, 738, 4)], 5)
    rings = []
    for side in range(4):
        ring = []
        for x, z in outline:
            low = (z - 716) / 62
            front = 3.4 - (z - 748) * 0.34
            thick = 3.2 + 9.5 * max(0, low) ** 1.6
            ring.append((x, {0: front, 1: front, 2: front - thick, 3: front - thick}[side], z))
        rings.append(ring)
    bridge(mesh, [rings[0], rings[2]])
    blade = eased(place('blade', mesh, CHROME), 1.3, 3, 40)
    mesh = bmesh.new()
    patch = [(13, 741), (13, 771), (64, 774), (64, 724)]
    bridge(mesh, [[(x, 3.4 - (z - 748) * 0.34 + off, z) for x, z in patch] for off in (-0.3, 0.25)])
    plate = place('plate', mesh, FACE)
    more = []
    for i in range(9):
        z = 733 + i * 4.6
        y = 3.4 - (z - 748) * 0.34
        more.append(block('line', (17, 60), (y - 0.7, y + 3), (z, z + 1.1), FACE, 0))
    cut(plate, *more)
    return [grip, collar, shaft, label, ferrule, hosel, blade, plate]


made = {'body': club()}
eyes = [(-240, 420, 620), (60, 190, 700), (60, -220, 860), (-160, 240, 20)]
deliver('golf', args, made, paints, {}, eyes, [(20, 0, 600), (40, 0, 740), (40, 0, 740), (0, 0, -20)], 1024)
