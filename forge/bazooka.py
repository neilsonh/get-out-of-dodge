import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from craft import hide, timber, tube
from paint import enamel, etched, plain, steel
from shapes import MM, block, cut, lathe, loft, rivet, slab, strap
from smithy import work
from tubes import band, bead, drab, seam, stud, webbing, wrapped

AXIS = 88
RADIUS = 34.6
REAR = -690
MUZZLE = 621

pack.clear()
title = etched('title', [('LAUNCHER, ROCKET, A.T.', 302, 28, 12.5), ('M1A1   2.36 INCH', 302, 12, 12.5), ('LOT 44 - 1187', 302, 1, 7)], (194, -3), (408, 42), 1, 7)
warning = etched('warning', [('DO NOT FIRE', 22, 28, 9.5), ('BELOW 0 F.', 22, 17, 9.5), ('KEEP CLEAR OF REAR', 22, 8, 6)], (-24, 5), (70, 40), 1, 8)
behind = etched('behind', [('DANGER', -350, 30, 15), ('BLAST AREA', -350, 14, 9)], (-410, 6), (-290, 50), 1, 7)
case = etched('case', [('U.S.', 12, 40, 8), ('NO. 218306', 14, 30, 5)], (-20, 24), (50, 52), 1)
olive = drab('olive', (0.076, 0.076, 0.037), chips=1.6, marks=tuple(wrapped(mark, AXIS, RADIUS + 0.4) for mark in (title, warning, behind)))
housing = enamel('housing', (0.074, 0.076, 0.036), rough=0.5, wear=1.5, marks=(case,))
dark = steel('dark', (0.1, 0.098, 0.094), rough=0.42, wear=1.1)
bright = steel('bright', (0.36, 0.35, 0.33), bare=(0.55, 0.54, 0.52), rough=0.3, wear=0.7, warm=(0.25, 0.23, 0.2))
wood = timber('wood', (0.225, 0.092, 0.036), (0.09, 0.03, 0.012), wear=1.2)
upright = timber('upright', (0.225, 0.092, 0.036), (0.09, 0.03, 0.012), axis='z', wear=1.2)
plate = etched('plate', [('LAUNCHER, ROCKET, AT, M1A1', -156, 35, 4.4), ('SERIAL NO. 218306', -156, 28.8, 4.4), ('INSPECT CONTACTS BEFORE LOADING', -156, 22.8, 3), ('DO NOT FIRE WITH DENTED TUBE', -156, 18.2, 3)], (-196, 12), (-116, 41), 1, 16)
tag = enamel('tag', (0.15, 0.146, 0.13), rough=0.4, wear=1.2, ridge=1.6, marks=((*wrapped(plate, AXIS, RADIUS + 1), (0.02, 0.02, 0.018)),))
canvas = hide('canvas', (0.2, 0.17, 0.09), 0.86, 1500, 0.7, 0.16)
insulation = hide('insulation', (0.03, 0.028, 0.026), 0.6, 900, 0.5, 0.06)
yellow = drab('yellow', (0.5, 0.33, 0.05), chips=0.7, primer=(0.078, 0.08, 0.034))
shot = drab('shot', (0.085, 0.09, 0.036), rough=0.5, chips=0.8, marks=(wrapped(etched('shot', [('ROCKET, H.E.A.T.', -444, 22, 7), ('2.36 INCH', -444, 12, 7)], (-486, 6), (-404, 32), 1, 8), AXIS, 28.6),))
paints = [olive, housing, tag, dark, bright, wood, upright, canvas, insulation, yellow, shot]
OLIVE, HOUSING, TAG, DARK, BRIGHT, WOOD, UPRIGHT, CANVAS, WIRE, YELLOW, SHOT = (paint.material for paint in paints)


def around(x, angle, far):
    return x, math.cos(angle) * far, AXIS + math.sin(angle) * far


def barrel():
    pipe = lathe('pipe', [(REAR, 45), (REAR + 1, 46.4), (REAR + 5, 46.8), (REAR + 8, 45.6), (REAR + 30, 38.6), (REAR + 48, RADIUS + 0.4), (REAR + 60, RADIUS), (-300, RADIUS), (0, RADIUS), (300, RADIUS), (596, RADIUS), (598, RADIUS + 1.6), (MUZZLE - 3, RADIUS + 1.6), (MUZZLE, RADIUS + 0.4)], OLIVE, z=AXIS, sides=64)
    cut(pipe, lathe('bore', [(REAR - 1, 44), (REAR + 6, 42.8), (REAR + 32, 35.4), (REAR + 54, 31), (MUZZLE - 4, 31), (MUZZLE + 1, 32.6)], OLIVE, z=AXIS, sides=64))
    made = [pipe, seam('seam', -26, 592, 1.92, AXIS, RADIUS, OLIVE, step=4.4), seam('seam', -424, -256, 0.62, AXIS, RADIUS, OLIVE, step=4.4), seam('seam', -232, -66, 1.62, AXIS, RADIUS, OLIVE, step=4.4), *[bead('weld', x, AXIS, RADIUS, OLIVE, sides=66, waves=33) for x in (594, -638)]]
    turns = 26
    path = [around(-606 + 172 * i / (turns * 9), i / 9 * math.tau, RADIUS + 0.9) for i in range(turns * 9 + 1)]
    made += [tube('winding', path, 1.7, BRIGHT, sides=4, fine=1), band('cuff', -616, 12, AXIS, RADIUS, OLIVE, 2.6), band('cuff', -434, 14, AXIS, RADIUS, OLIVE, 2.6)]
    return made


def clamps():
    made = []
    for x in (-246, -64, -44, 170):
        made += [band('clamp', x, 13, AXIS, RADIUS, HOUSING, 2.6), stud('bolt', x + 6.5, 0.62, AXIS, RADIUS + 2, 4.4, BRIGHT, 3.4), stud('washer', x + 6.5, 0.62, AXIS, RADIUS + 2, 6, DARK, 1.6, 18)]
    made += [bead('weld', x, AXIS, RADIUS, HOUSING, 1.9, 0.9, 66, 33) for x in (-28.6, 185.4)]
    return made


def labels():
    turn = 26 / (RADIUS + 1)
    return [webbing('tag', [(-199, turn), (-113, turn)], 30, AXIS, RADIUS - 0.5, RADIUS + 0.9, TAG, 0.5)] + [stud('nail', x, turn + side * 0.36, AXIS, RADIUS + 0.4, 1.6, BRIGHT, 1.1, 12) for x in (-195, -117) for side in (-1, 1)]


def shield():
    made = []
    for radius, x in ((76, 607), (63, 604.4), (50, 601)):
        path = [around(x, k / 36 * math.tau, radius) for k in range(36)]
        made.append(tube('ring', path, 2.6 if radius == 76 else 1.1, OLIVE, sides=8 if radius == 76 else 5, closed=True, fine=1))
    for k in range(32):
        turn = k / 32 * math.tau
        made.append(tube('wire', [around(596, turn, 35), around(600.6, turn, 48), around(607, turn, 76)], 1.0, OLIVE, sides=5, fine=2))
    made.append(band('collar', 590, 13, AXIS, RADIUS + 1.2, HOUSING, 2))
    return made


def grips():
    frame = slab('frame', [(-42, 60), (-38, 12, 6), (-30, 8, 5), (62, 6, 6), (68, 14, 6), (70, 60)], -11.4, 11.4, HOUSING, 2.2, 3)
    cut(frame, slab('slot', [(26, 12), (26, -10), (54, -10), (54, 12)], -4.8, 4.8, DARK, 0))
    press = [slab('press', [(-28, 20, 4), (56, 18, 4), (60, 46, 4), (-32, 46, 4)], *sorted((way * 10.6, way * 12.6)), HOUSING, 1, 2) for way in (-1, 1)]
    screws = [rivet('screw', x, z, way, 11.6, 3.2, BRIGHT, 1.4) for way in (-1, 1) for x, z in ((-34, 24), (62, 24), (-36, 50), (64, 50))]
    bow = strap('bow', [(3, 11), (6, -9, 8), (18, -18, 10), (48, -18, 10), (60, -7, 8), (64, 11)], 11, 2.8, HOUSING, bevel=0.8, curve=7)
    rows = [(6, -8, 13, 21), (-12, -9, 14.5, 20), (-36, -14, 15.5, 20), (-66, -21, 16, 20), (-92, -28, 16, 22), (-100, -30, 13, 20)]
    hold = loft('hold', [(*row, 2.7) for row in rows], UPRIGHT, 28, 3, across='Z', bevel=1.4)
    rows = [(54, 176, 11, 12), (40, 176, 14, 15), (0, 174, 15.5, 16), (-46, 171, 16, 17), (-56, 170, 13, 15)]
    front = loft('front', [(*row, 2.5) for row in rows], UPRIGHT, 28, 3, across='Z', bevel=1.4)
    pins = [lathe('pin', [(-way, 3.4), (-way + 0.8, 4.6), (way - 0.8, 4.6), (way, 3.4)], BRIGHT, z=z, axis='Y', at=x, sides=16) for x, z, way in ((-11, -24, 15.6), (-22, -72, 16.6), (175, 24, 15.6), (172, -34, 16.4))]
    seat = slab('seat', [(160, 50, 2), (192, 50, 2), (192, 60), (160, 60)], -14, 14, HOUSING, 1.4, 2)
    light = lathe('light', [(12.4, 3.6), (14, 3.6), (14.6, 2)], YELLOW, z=36, axis='Y', at=40, sides=16)
    return [frame, *press, *screws, bow, hold, front, *pins, seat, light]


def stock():
    body = slab('stock', [(-250, 60), (-256, -14, 8), (-232, -50, 12), (-196, -50, 8), (-196, 10, 14), (-150, 22, 6), (-60, 26, 6), (-46, 60)], -12.4, 12.4, WOOD, 4.6, 4, 6)
    plate = slab('plate', [(-260, -12, 6), (-236, -52, 9), (-228, -52, 3), (-251, -13, 5), (-246, 40), (-253, 40)], -9, 9, DARK, 1.2, 2)
    screws = [rivet('screw', x, z, way, 12, 3.4, BRIGHT, 1.2) for way in (-1, 1) for x, z in ((-226, 32), (-78, 40))]
    return [body, plate, *screws]


def sights():
    mount = [band('mount', 74, 18, AXIS, RADIUS, HOUSING, 2.2), slab('arm', [(75, 100), (91, 100), (90, 128, 4), (86.4, 163), (79.6, 163), (76, 128, 4)], 32.4, 35.6, DARK, 1, 2)]
    ring = lathe('peep', [(79.6, 8), (80.4, 9.4), (85.6, 9.4), (86.4, 8)], DARK, y=34, z=172, sides=36)
    cut(ring, lathe('eye', [(78, 7), (80.4, 6), (85.6, 6), (88, 7)], DARK, y=34, z=172, sides=32))
    hinge = lathe('hinge', [(28, 3.4), (28.6, 4.6), (39.4, 4.6), (40, 3.4)], DARK, z=124, axis='Y', at=83, sides=18)
    front = [band('mount', 418, 20, AXIS, RADIUS, HOUSING, 2.2), slab('foot', [(420, 102), (436, 102), (435, 126, 3), (421, 126, 3)], 25, 43, DARK, 1, 2)]
    for y in (26.4, 41.6):
        front.append(block('side', (425.6, 430.4), (y - 1.4, y + 1.4), (122, 180), DARK, 0.6))
    front += [block('rung', (426.6, 429.4), (26, 42), (z - 0.9, z + 0.9), DARK, 0.3) for z in (142, 157)]
    front.append(slab('post', [(426.4, 122), (429.6, 122), (429, 172, 0.6), (427, 172, 0.6)], 33.1, 34.9, BRIGHT, 0.2))
    return [*mount, ring, hinge, *front]


def wiring():
    path = [(-30, 9, 47), (-34, 24, 55), around(-32, 0.1, 41), around(-30, 0.7, 40), around(-34, 1.12, 39), around(-50, 1.2, 40), around(-70, 1.2, 40), around(-120, 1.2, 37.6), around(-240, 1.2, 40), around(-330, 1.24, 37.4), around(-425, 1.24, 40), around(-520, 1.24, 40.4), around(-612, 1.24, 40), around(-640, 1.3, 39)]
    made = [tube('wire', path, 2.3, WIRE, sides=6, fine=3)]
    ahead = [around(-30, 1.0, 38.4), around(-10, 1.16, 37), around(60, 1.18, 36.9), around(84, 1.18, 39.6), around(130, 1.18, 36.9), around(176, 1.18, 40), around(215, 1.18, 37), around(238, 1.3, 38)]
    made.append(tube('wire', ahead, 1.9, WIRE, sides=6, fine=3))
    for x, angle in ((20, 1.18), (128, 1.18), (-92, 1.2), (-330, 1.24)):
        made += [webbing('clip', [(x - 5, angle), (x + 5, angle)], 15, AXIS, RADIUS - 0.4, RADIUS + 1.2, HOUSING, 0.4), stud('screw', x, angle - 0.15, AXIS, RADIUS + 1, 2.3, BRIGHT, 1.5, 12), lathe('loop', [(x - 4, 2.4), (x - 3.6, 3.4), (x + 3.6, 3.4), (x + 4, 2.4)], HOUSING, y=math.cos(angle) * 36.8, z=AXIS + math.sin(angle) * 36.8, sides=14)]
    box = slab('box', [(236, 118), (292, 118), (292, 133, 3), (236, 133, 3)], -11, 11, HOUSING, 2, 3)
    lid = slab('lid', [(239, 131), (289, 131), (289, 135, 1), (239, 135, 1)], -9, 9, HOUSING, 1, 2)
    heads = [lathe('head', [(134, 2.8), (136, 2.8), (136.6, 2)], BRIGHT, y=y, axis='Z', at=x, sides=14) for x in (243, 285) for y in (-5.6, 5.6)]
    foot = slab('box', [(-336, 118), (-264, 118), (-264, 134, 4), (-336, 134, 4)], -10, 10, HOUSING, 2, 3)
    catch = slab('catch', [(-672, 120), (-634, 120), (-634, 128, 2), (-650, 133, 3), (-672, 137, 2)], -10, 10, DARK, 1.4, 2)
    posts = [lathe('post', [(120, 3), (136, 3), (136.4, 4.4), (140, 4.4), (141, 3)], BRIGHT, y=way * 6, axis='Z', at=-625, sides=14) for way in (-1, 1)]
    return [*made, box, lid, *heads, foot, catch, *posts]


def sling():
    spots = [(-226 + 366 * k / 16, 0.02 - 0.34 * math.sin(math.pi * k / 16)) for k in range(17)]
    strip = webbing('sling', spots, 24, AXIS, RADIUS + 3, RADIUS + 5, CANVAS)
    loops = [strap('loop', [(x - 4, 76), (x - 4, 104), (x + 4, 104), (x + 4, 76)], 3, 2.6, DARK, y=39, bevel=0.6) for x in (-228, 142)]
    buckle = [webbing('buckle', [(x, 0.02 - 0.34 * math.sin(math.pi * (x + 226) / 366)), (x + 4, 0.02 - 0.34 * math.sin(math.pi * (x + 230) / 366))], 30, AXIS, RADIUS + 2.6, RADIUS + 6.6, BRIGHT) for x in (30, 48)]
    doubled = webbing('sling', [(x, 0.02 - 0.34 * math.sin(math.pi * (x + 226) / 366)) for x in range(40, 122, 10)], 23, AXIS, RADIUS + 4.8, RADIUS + 6.4, CANVAS)
    return [strip, *loops, *buckle, doubled]


def rocket():
    body = lathe('body', [(-662, 13), (-660, 15.4), (-656, 18), (-504, 18), (-500, 19), (-494, 26), (-488, 27.6), (-442, 28), (-436, 27), (-420, 22.6), (-396, 15), (-378, 8.6), (-373, 5), (-371.6, 1)], SHOT, z=AXIS, sides=48)
    ring = lathe('ring', [(-440, 27.4), (-439, 28.5), (-431, 27.6), (-430, 25)], YELLOW, z=AXIS, sides=48)
    crimp = lathe('crimp', [(-500, 18), (-499, 20), (-496, 24.4), (-494, 25)], DARK, z=AXIS, sides=40)
    nozzle = lathe('nozzle', [(-712, 12.6), (-710, 14), (-684, 11.6), (-664, 13.6), (-658, 14)], BRIGHT, z=AXIS, sides=28)
    cut(nozzle, lathe('throat', [(-720, 11.4), (-690, 6), (-680, 1)], DARK, z=AXIS, sides=24))
    hoop = lathe('hoop', [(-718, 27.6), (-717.4, 29), (-692.6, 29), (-692, 27.6)], SHOT, z=AXIS, sides=48)
    cut(hoop, lathe('inside', [(-730, 27.2), (-680, 27.2)], SHOT, z=AXIS, sides=48))
    made = [body, ring, crimp, nozzle, hoop]
    for k in range(6):
        fin = slab('fin', [(-716, 12, 1), (-660, 14, 1), (-668, 20, 3), (-694, 27.8), (-716, 27.8)], -0.8, 0.8, SHOT, 0.3)
        turn = k / 6 * math.tau
        for vert in fin.data.vertices:
            y, z = vert.co.y, vert.co.z
            vert.co.y = y * math.cos(turn) - z * math.sin(turn)
            vert.co.z = y * math.sin(turn) + z * math.cos(turn) + AXIS * MM
        made.append(fin)
    return made


def trigger():
    return [slab('trigger', [(32, 15.7, 2), (41.6, 15.7, 2), (42, 6, 6), (37.6, -3, 7), (42.9, -13, 2), (40, -14.1, 1), (32.6, -4, 8), (30.9, 6, 5)], -4, 4, DARK, 1.4, 2)]


made = {'body': [*barrel(), *clamps(), *shield(), *grips(), *stock(), *sights(), *wiring(), *sling()], 'plate': labels(), 'trigger': trigger(), 'mag': rocket()}
marks = {'leftGrip': (174 * MM, 0, 2 * MM), 'muzzle': (MUZZLE * MM, 0, AXIS * MM), 'ejection': (REAR * MM, 0, AXIS * MM), 'sights': (83 * MM, 34 * MM, 172 * MM), 'rightGrip': (-32.2 * MM, -29.4 * MM, -42 * MM), 'finger': (46.4 * MM, -1 * MM, 2.3 * MM), 'magazine': (-560 * MM, 0 * MM, 88 * MM)}
notes = {'style': 'tube', 'long': True}
facts = {
    'upright': True, 'butt': 230, 'tilt': -1,
    'poses': {'mag': {'at': [44, 88, -560], 'along': [-0.5, 0, 0.86], 'across': [0.1, 1, 0]}, 'pulled': {'at': [50, 80, -740], 'along': [-0.5, 0, 0.86], 'across': [0.1, 1, 0]}},
}
work('bazooka', made, paints, marks, notes, {'trigger': (34 * MM, 0, 18 * MM)}, {'mag': 0.7, 'trigger': 0.8, 'plate': 3.4}, {'trigger': ('body',), 'body': ('trigger',), 'mag': (), 'plate': ('body',)}, facts)
