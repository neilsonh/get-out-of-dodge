import math
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import crate
import fittings
from fittings import HOUSING, LIT
from coach import Heap, Shell, beside, curve, grown, hidden, loop, soft, spaced, step, tone, within
from models import MODELS

GAPS = (0.065, 0.13, 0.3)
RUBBER, BLACK, DARK = tone('#0f1011'), tone('#0b0c0d'), tone('#17181a')


def tub(spec):
    top, plan, inset, nose, tail = (curve(spec[name]) for name in ('top', 'plan', 'inset', 'nose', 'tail'))
    half = spec['half']
    crown, bow, sweep = spec['crown'], spec['bow'], spec['sweep']
    creases = [(curve(line), much, wide, sharp) for line, much, wide, sharp in spec['creases']]
    ridges = [(curve(line), much, wide, sharp, span) for line, much, wide, sharp, span in spec['ridges']]
    reach = spec['wheel'] + spec['arch']

    def form(x, y, z):
        x = np.abs(x)
        share = x / half
        roof = top(z) - crown * share ** 2.4
        for line, much, wide, sharp, (low, high) in ridges:
            roof = roof + much * np.exp((sharp - np.sqrt((x - line(z)) ** 2 + sharp ** 2)) / wide) * step(z, low, low + 0.15) * (1 - step(z, high - 0.15, high))
        side = plan(z) - inset(y)
        for line, much, wide, sharp in creases:
            side = side + much * np.exp((sharp - np.sqrt((y - line(z)) ** 2 + sharp ** 2)) / wide)
        for axle in spec['axles']:
            away = np.hypot(z - axle, y - spec['wheel'])
            side = side + spec['flare'] * np.exp(-np.maximum(away - reach, 0) ** 2 / spec['spread'] ** 2) * step(y, 0.1, 0.4)
        front = z - nose(y) + bow * share ** 2.3
        back = tail(y) - z + sweep * share ** 2.3
        return soft(soft(soft(x - side, front, spec['corner']), back, spec['corner']), y - roof, spec['shoulder'])

    return form


def house(spec):
    roof, base, belt = curve(spec['roof']), curve(spec['base']), curve(spec['belt'])
    half = spec['half']
    zf, yf, slopef, bowf = spec['screen']
    zr, yr, sloper, bowr = spec['back']
    lean, bend = spec['lean']

    def form(x, y, z):
        x = np.abs(x)
        up = y - belt(z)
        side = base(z) - lean * up - bend * up * np.abs(up)
        for low, high, much in spec.get('flow', ()):
            side = side + much * np.exp(-np.maximum(up + 0.01, 0) / 0.05) * step(z, low, high)
        front = (z - zf + slopef * (y - yf) + bowf * (x / half) ** 2 - 0.05 * np.clip((y - yf) * (roof(0) - y), 0, 1) * 4) / math.hypot(1, slopef)
        back = (zr + sloper * (y - yr) + bowr * (x / half) ** 2 - z) / math.hypot(1, sloper)
        return soft(soft(soft(x - side, front, spec['post']), back, spec['post']), y - roof(z) + spec['dome'] * (x / half) ** 2.2, spec['cant'])

    return form


def aim(angle):
    flat = np.array([0, math.cos(angle), math.sin(angle)]) + np.array([0, 1, 0])
    flat /= np.linalg.norm(flat)
    return np.array([0.62, flat[1], flat[2]])


def outline(shell, spec, sides, foot):
    post, rail, rear = shell.lines['front']['post'], shell.lines['rail'], shell.lines['rear']['post']
    zs = np.arange(rear[0, 2], post[0, 2], 0.005)
    ys = np.arange(0.6, spec['roof'][1][1] + 0.1, 0.003)
    grid = np.stack(np.meshgrid(zs, ys, indexing='ij'), axis=-1)
    flat = grid.reshape(-1, 2)
    rim = np.concatenate([line[:, [2, 1]] for line in (shell.lines['sill'], post, rail[::-1], rear[::-1])])
    low, high, slant = sides
    margin = spec['frame']
    good = within(flat, rim[::4]) & (beside(flat, post[::4][:, [2, 1]]) > margin[0]) & (beside(flat, rail[::6][:, [2, 1]]) > margin[1]) & (beside(flat, rear[::4][:, [2, 1]]) > margin[2])
    belt = foot(flat[:, 0])
    good &= flat[:, 1] > belt
    good &= (flat[:, 0] > low - slant[0] * (flat[:, 1] - belt)) & (flat[:, 0] < high - slant[1] * (flat[:, 1] - belt))
    good = good.reshape(grid.shape[:2])
    kept = np.flatnonzero(good.sum(axis=1) > 6)
    tops = np.array([ys[np.flatnonzero(good[i]).max()] for i in kept])
    lows = np.array([ys[np.flatnonzero(good[i]).min()] for i in kept])
    return np.concatenate([np.stack([zs[kept], lows], axis=1), np.stack([zs[kept], tops], axis=1)[::-1]])


def rounded(polygon, gap, by):
    return loop(spaced(np.concatenate([polygon, polygon[:1]]), 0.02)[:-1], gap, by)


LOOKS = {
    'seal': ('trim', 0.003, tone('#0c0d0e'), (0.45, 0.0)),
    'gloss': ('trim', 0.002, tone('#08090a'), (0.12, 0.0)),
    'glass': ('glass', 0.006, tone('#141c1a'), 0.6),
    'tint': ('glass', 0.006, tone('#0a0d0d'), 0.86),
    'lens': ('glass', 0.001, tone('#c4ced3'), 0.07),
    'red': ('glass', 0.001, tone('#7c0606'), 0.74),
    'clear': ('glass', 0.0011, tone('#b8b8b4'), 0.45),
    'amber': ('glass', 0.0011, tone('#a84a06'), 0.7),
    'plastic': ('trim', 0.0, tone('#1b1c1e'), (0.62, 0.0)),
    'chrome': ('trim', -0.004, tone('#cfd2d4'), (0.12, 1.0)),
    'grille': ('trim', 0.045, tone('#060707'), (0.8, 0.0)),
    'arch': (None, 0.05, None, None),
    'hole': (None, 0.0, None, None),
    'bed': (None, 0.46, None, None),
}
BACKED = {'lens': (0.085, HOUSING, (0.24, 0.6)), 'red': (0.045, tone('#5a0a0a'), (0.35, 0.3)), 'clear': (0.045, tone('#a5a5a2'), (0.3, 0.6)), 'amber': (0.045, tone('#7a3a08'), (0.35, 0.3))}


def lay(heap, panel, chart, lift=0.0, both=True):
    points, normals, faces, names = (panel[name] for name in ('points', 'normals', 'faces', 'names'))
    depth = np.zeros(len(faces))
    for name in set(names):
        mine = faces[names == name]
        if name == 'paint':
            heap.add('paint', points, normals, mine, spots=chart(points), both=both)
            continue
        kind, down, color, finish = LOOKS[name]
        depth[names == name] = down
        if kind == 'glass':
            heap.add('glass', points - normals * down, normals, mine, color, both=both, clear=finish, spots=np.zeros((len(points), 2)))
        elif kind:
            heap.add('trim', points - normals * down, normals, mine, color, finish, both=both)
        if name in BACKED:
            deep, shade, shine = BACKED[name]
            heap.add('trim', points - normals * deep, normals, mine, shade, shine, both=both)
            depth[names == name] = deep
    edges = {}
    for i, face in enumerate(faces):
        for a, b in ((0, 1), (1, 2), (2, 0)):
            edges.setdefault(frozenset((face[a], face[b])), []).append((i, face[a], face[b]))
    walls, ways, corners, shades = [], [], [], []
    for held in edges.values():
        if len(held) != 2 or names[held[0][0]] == names[held[1][0]]:
            continue
        (i, a, b), (j, c, d) = held
        if depth[i] > depth[j]:
            i, a, b, j = j, c, d, i
        high, low = depth[i], depth[j]
        if low - high < 0.0025:
            continue
        inner = panel['middles'][j] - panel['middles'][i]
        inward = inner / max(np.linalg.norm(inner), 1e-9)
        at = len(walls)
        push = np.array([[-1, 0, 0]] * 2) if names[j] == 'arch' else np.array([[0, -1, 0]] * 2) if names[j] == 'bed' else -normals[[a, b]]
        walls += [points[a] - normals[a] * high, points[b] - normals[b] * high, points[b] + push[1] * low, points[a] + push[0] * low]
        ways += [inward] * 4
        shades += [HOUSING if names[j] == 'lens' else DARK] * 4
        corners += [[at, at + 1, at + 2], [at, at + 2, at + 3]]
    if walls:
        walls, ways, corners = np.array(walls), np.array(ways), np.array(corners)
        out = np.cross(walls[corners[:, 1]] - walls[corners[:, 0]], walls[corners[:, 2]] - walls[corners[:, 0]])
        turned = np.einsum('ij,ij->i', out, ways[corners[:, 0]]) < 0
        corners[turned] = corners[turned][:, ::-1]
        heap.add('trim', walls, ways, corners, np.array(shades), (0.4, 0.1), both=both)


class Chart:
    def __init__(self, spec, wide=2048):
        long = spec['ends'][1] - spec['ends'][0] + 0.06
        self.spec, self.wide = spec, wide
        self.scale = (wide - 8) / long
        self.back = spec['ends'][0] - 0.03
        self.high = spec['tall'] + 0.03
        self.flat = self.scale * 0.72
        rows = [math.ceil((self.high - 0.1) * self.scale) + 6, math.ceil((spec['half'] + 0.06) * self.flat) + 6, math.ceil((self.high - 0.1) * self.flat) + 6]
        self.starts = [6, 6 + rows[0], 6 + rows[0] + rows[1]]
        self.tall = (self.starts[2] + rows[2] + 7) // 8 * 8

    def spot(self, face, a, b):
        a, b = np.asarray(a, float), np.asarray(b, float)
        if face == 'side':
            u, v = (a - self.back) * self.scale + 4, self.starts[0] + (self.high - b) * self.scale
        elif face == 'top':
            u, v = (a - self.back) * self.flat + 4, self.starts[1] + b * self.flat + 2
        else:
            u, v = (6 if face == 'front' else self.wide // 2) + a * self.flat, self.starts[2] + (self.high - b) * self.flat
        return np.stack([u, v], axis=-1)

    def of(self, face):
        a, b, _ = Shell.AXES[face]
        return lambda points: self.spot(face, points[:, a], points[:, b]) / np.array([self.wide, self.tall])

    def livery(self, spec):
        held = np.full((self.tall, self.wide, 4), 1.0, np.float32)
        black = 0.075
        rows, columns = np.mgrid[0:self.tall, 0:self.wide]
        z = (columns - 4) / self.scale + self.back
        y = self.high - (rows - self.starts[0]) / self.scale
        side = rows < self.starts[1] - 3
        doors = (z > -1.09 + 0.17 * np.clip((0.95 - y) / 0.35, 0, 1)) & (z < 1.14)
        held[..., :3][side & ~(doors & (y > 0.3)) & (y < 1.6)] = black
        held[..., :3][rows >= self.starts[2] - 3] = black
        flat = (columns - 4) / self.flat + self.back
        lid = (rows >= self.starts[1] - 3) & (rows < self.starts[2] - 3) & ((flat > 0.9) | (flat < -2.1))
        held[..., :3][lid] = black
        held[:4, :4, :3] = 1
        return held

    def paint(self, lines, dips, words=()):
        height = np.zeros((self.tall, self.wide))
        shade = np.ones((self.tall, self.wide))
        for face, line, wide, dark in lines:
            line = self.spot(face, *np.asarray(line, float).T)
            size = (self.scale if face == 'side' else self.flat) * wide / 2
            low = np.maximum(np.floor(line.min(axis=0) - size - 4), 0).astype(int)
            high = np.minimum(np.ceil(line.max(axis=0) + size + 4), [self.wide, self.tall]).astype(int)
            if (high <= low).any():
                continue
            spots = np.stack(np.meshgrid(np.arange(low[0], high[0]) + 0.5, np.arange(low[1], high[1]) + 0.5), axis=-1)
            away = np.full(spots.shape[:2], np.inf)
            for a, b in zip(line[:-1], line[1:]):
                x0, x1 = (int(v) for v in (max(low[0], min(a[0], b[0]) - size - 5), min(high[0], max(a[0], b[0]) + size + 6)))
                y0, y1 = (int(v) for v in (max(low[1], min(a[1], b[1]) - size - 5), min(high[1], max(a[1], b[1]) + size + 6)))
                cell = (slice(y0 - low[1], y1 - low[1]), slice(x0 - low[0], x1 - low[0]))
                here = spots[cell]
                if here.size:
                    away[cell] = np.minimum(away[cell], beside(here.reshape(-1, 2), np.array([a, b])).reshape(here.shape[:2]))
            region = (slice(low[1], high[1]), slice(low[0], high[0]))
            cover = np.clip(size + 0.5 - away, 0, 1)
            shade[region] = np.minimum(shade[region], 1 - cover * dark)
            height[region] = np.minimum(height[region], -np.exp(-(away / (size + 0.9)) ** 2) * 1.5 * dark)
        for face, (a, b), (wide, tall), deep in dips:
            middle = self.spot(face, a, b)
            scale = self.scale if face == 'side' else self.flat
            reach = np.array([wide, tall]) * scale
            low, high = np.maximum(middle - reach * 1.6, 0).astype(int), np.minimum(middle + reach * 1.6, [self.wide, self.tall]).astype(int)
            x, y = np.meshgrid(np.arange(low[0], high[0]) + 0.5, np.arange(low[1], high[1]) + 0.5)
            far = (np.abs((x - middle[0]) / reach[0]) ** 2.6 + np.abs((y - middle[1]) / reach[1]) ** 2.6) ** (1 / 2.6)
            region = (slice(low[1], high[1]), slice(low[0], high[0]))
            bowl = 1 - step(far, 0.55, 1.0)
            height[region] -= bowl * deep * scale
            shade[region] = np.minimum(shade[region], 1 - 0.45 * bowl)
        down, across = np.gradient(height)
        normal = np.stack([-across, -down, np.ones_like(across)], axis=-1)
        normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
        held = np.ones((self.tall, self.wide, 4), np.float32)
        held[..., 0], held[..., 1], held[..., 2] = normal[..., 0] * 0.5 + 0.5, normal[..., 1] * 0.5 + 0.5, shade
        held[:4, :4] = (0.5, 0.5, 1, 1)
        return np.round(held * 255) / 255


def body(spec, level, heap, chart, lower, upper):
    gap = GAPS[level]
    belt = curve(spec['belt'])
    foot = lambda z: belt(z) + 0.014
    fine = {0: 0.05, 1: 0.1, 2: 0.24}[level]
    windows = []
    whole = outline(upper, spec, (spec['windows'][0][0], spec['windows'][-1][1], (spec['windows'][0][2][0], spec['windows'][-1][2][1])), foot)
    spec['opening'] = whole
    side = [('seal' if spec.get('matte') else 'gloss', grown(rounded(whole, fine, 0.03), 0.014))]
    for low, high, slant, *kind in spec['windows']:
        side.append((kind[0] if kind else 'glass', rounded(outline(upper, spec, (low, high, slant), foot), fine, 0.028)))
    screens = {}
    for end in ('front', 'rear'):
        post, brow = upper.lines[end]['post'], upper.lines[end]['brow']
        low = spec['sill'][0 if end == 'front' else 1]
        lip, edge, rim = spec['glazing'][0 if end == 'front' else 1]
        ys = np.linspace(low, brow[0, 1] - rim, 30)
        xs = np.interp(ys, post[:, 1], post[:, 0]) - edge
        top = brow[brow[:, 0] < xs[-1]]
        pane = np.concatenate([[[-0.3, low]], np.stack([xs, ys], axis=1)[:-1], np.stack([top[:, 0], top[:, 1] - rim], axis=1)[::-8], [[-0.3, brow[0, 1] - rim]]])
        pane = rounded(pane, fine, 0.05)
        kind = 'glass' if end == 'front' else spec['windows'][0][3] if len(spec['windows'][0]) > 3 else 'glass'
        screens[end] = [('gloss' if end == 'front' or not spec.get('matte') else 'seal', pane), (kind, grown(pane, -lip))]
    for face, marks in (('side', side), ('front', screens['front']), ('rear', screens['rear']), ('top', [])):
        panel = upper.panel(face, gap, marks, fine=(1.0, 0.75) if face == 'side' else (1, 1))
        finish(panel)
        lay(heap, panel, chart.of(face))
        if level == 0:
            rough = [(name, spaced(np.concatenate([line, line[:1]]), 0.09)[:-1]) for name, line in marks]
            fittings.liner(heap, upper.panel(face, 0.12, rough), spec)
    reach = spec['wheel'] + spec['arch']
    marks = {'side': [], 'top': [], 'front': [], 'rear': []}
    for axle in spec['axles']:
        angles = np.linspace(-0.45, math.pi + 0.45, {0: 30, 1: 16, 2: 9}[level])
        arc = np.stack([axle + np.cos(angles) * reach * spec['oval'], spec['wheel'] + np.sin(angles) * reach], axis=1)
        arc = np.concatenate([[[arc[0, 0], -0.2]], arc, [[arc[-1, 0], -0.2]]])
        if spec.get('cladding'):
            marks['side'].append(('plastic', grown(np.concatenate([arc[:1], arc[1:-1], arc[-1:]]), spec['cladding'])))
        marks['side'].append(('arch', arc))
    if spec.get('rocker'):
        zs = np.linspace(spec['axles'][0], spec['axles'][1], 12)
        marks['side'].insert(0, ('plastic', np.concatenate([np.stack([zs, np.full(12, -0.2)], axis=1), np.stack([zs, np.full(12, spec['rocker'])], axis=1)[::-1]])))
    for face, name, polygon, by, least in spec['marks']:
        if level > least:
            continue
        marks[face].append((name, loop(polygon, fine, by if level < 2 else 0)))
    inside = upper.lines
    shape = np.concatenate([inside['sill'][:, [2, 0]] - [0, 0.05], [[inside['front']['post'][0, 2], -0.4], [inside['rear']['post'][0, 2], -0.4]]])
    front, rear = (upper.solve(end, np.linspace(0, inside[end]['post'][0, 0] - 0.05, 12), np.full(12, spec['sill'][0 if end == 'front' else 1] - 0.03)) for end in ('front', 'rear'))
    hole = np.concatenate([[[rear[0, 2] + 0.05, -0.3]], np.stack([rear[:, 2] + 0.05, rear[:, 0]], axis=1), np.stack([front[:, 2] - 0.05, front[:, 0]], axis=1)[::-1], [[front[0, 2] - 0.05, -0.3]]])
    marks['top'].append(('hole', spaced(np.concatenate([hole, hole[:1]]), fine * 1.6)[:-1]))
    if spec.get('bed'):
        a, b, wide = spec['bed']
        marks['top'].append(('bed', loop([[a, -0.3], [a, wide], [b, wide], [b, -0.3]], fine)))
    for face in ('side', 'top', 'front', 'rear'):
        panel = lower.panel(face, gap, marks[face], fine=(1.0, 0.7) if face == 'side' else (1, 1) if face == 'top' else (0.8, 0.8))
        finish(panel)
        lay(heap, panel, chart.of(face))


def finish(panel):
    panel['middles'] = panel['points'][panel['faces']].mean(axis=1)


def lines(spec, lower, upper):
    found = []
    door = grown(rounded(spec['opening'], 0.03, 0.05), spec['door'])
    belt = curve(spec['belt'])
    zs, ys = door[:, 0], door[:, 1]
    for path, wide in spec['cuts']['side']:
        found.append(('side', path, wide, 0.93))
    over = door[ys > belt(zs) + 0.02]
    order = np.argsort(over[:, 0])
    found.append(('side', over[order], 0.005, 0.9))
    for low, high, slant, *_ in spec['windows'][1:]:
        if spec.get('split', True) and low in spec['pillars']:
            top = np.interp(low, over[order][:, 0], over[order][:, 1])
            found.append(('side', [[low + 0.03, 0.5], [low + 0.03, float(belt(low))], [low + 0.03 - slant[0] * (top - float(belt(low))), top]], 0.005, 0.9))
    for face in ('top', 'front', 'rear'):
        for path, wide in spec['cuts'].get(face, ()):
            found.append((face, path, wide, 0.93))
    return found


def assemble(name):
    spec = dict(MODELS[name])
    lower = Shell(tub(spec), curve(spec['low']), np.array([0.7, 0.8, 0.8]), np.array([0.7, 0.8, -0.8]), 0.0, 0.15)
    ahead, behind = aim(math.atan(1 / spec['screen'][2])), aim(math.atan(1 / max(spec['back'][2], 1e-3)))
    behind[2] *= -1
    feet = curve([(-3, spec['sill'][1] - 0.06), (spec['back'][0], spec['sill'][1] - 0.06), (spec['screen'][0], spec['sill'][0] - 0.06), (3, spec['sill'][0] - 0.06)])
    upper = Shell(house(spec), feet, ahead, behind, spec['center'], 0.6)
    chart = Chart(spec)
    levels = []
    for level in range(3):
        heap = Heap()
        body(spec, level, heap, chart, lower, upper)
        fittings.fit(heap, spec, level, lower, upper)
        kinds = {kind: heap.merged(kind) for kind in ('paint', 'glass', 'trim', 'wheel', 'plate')}
        fittings.settle(heap, spec, kinds['wheel'])
        hidden(list(kinds.values()), [kinds['paint'], kinds['trim'], heap.merged('wheels')], (0.045, 0.02, 0.005, 0.005, 0.01), rays=(48, 28, 16)[level])
        fittings.centered(spec, kinds['wheel'])
        fittings.brighten(kinds['trim'])
        fittings.polish(kinds['wheel'])
        kinds['plate']['open'][:] = 1
        levels.append(kinds)
        print(name, level, {kind: (len(part['points']), len(part['faces'])) for kind, part in kinds.items()}, flush=True)
    dips = [('side', *dip) for dip in spec.get('dips', ())]
    picture = chart.paint(lines(spec, lower, upper), dips)
    return spec, levels, picture, chart, chart.livery(spec) if spec.get('livery') else None


if __name__ == '__main__':
    out, *names = sys.argv[sys.argv.index('--') + 1:]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for name in names or MODELS:
        crate.ship(Path(out) / f'{name}.glb', *assemble(name))
