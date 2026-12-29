import json
import sys
import zlib
from pathlib import Path

import numpy as np
import torch

sys.path.insert(0, str(Path(__file__).parent))

import cuff
import flesh
import grasp
import hand as anatomy
import holds
from field import smoothstep

HERE = Path(__file__).parent
OUT = HERE.parent / 'game/src/reach'
SLOTS = {'L': ('L', 'mag', 'extended', 'taped', 'quick', 'pull', 'slap', 'round', 'lid', 'barrel'), 'R': ('R', 'mag', 'pull', 'round')}
RELAXED = [[0.0, 0.15, 0.25], [0.15, 0, 0], [0.2, 0, 0]] + [[0.32, 0, 0], [0.42, 0, 0], [0.25, 0, 0]] * 4
LEATHER = 0.075
ROOM = (115, 125, 135)
SHOULDER = np.array([28.6, -5.7, -26.0])
FORE = 26.5
AROUND = 304
UNITS = {'spots': 1000, 'normals': 32000, 'moved': 4000, 'turned': 16000, 'sleeve': 500, 'sleeveNormals': 32000, 'shade': 200}
SLIGHT = {'moved': 100, 'turned': 128}


def planed(rows):
    halves = np.frombuffer(rows.reshape(-1, 3).T.astype('<i2').tobytes(), np.uint8)
    return np.concatenate([halves[::2], halves[1::2]])


def packed(path, header, arrays):
    blobs, spot = [], 0
    header = {**header, 'parts': {}}
    for name, rows in arrays.items():
        rows = np.ascontiguousarray(rows)
        spot += -spot % 4
        header['parts'][name] = ['p2' if rows.dtype == np.int16 else rows.dtype.str[1:], spot, rows.size]
        rows = planed(rows) if rows.dtype == np.int16 else rows
        blobs.append((spot, rows.tobytes()))
        spot += rows.nbytes
    head = json.dumps(header, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    body = bytearray(spot)
    for at, blob in blobs:
        body[at:at + len(blob)] = blob
    path.parent.mkdir(exist_ok=True)
    path.write_bytes(zlib.compress(len(head).to_bytes(4, 'little') + head + bytes(body), 9))
    print(path.name, path.stat().st_size, flush=True)


def small(rows, scale):
    out = np.round(np.asarray(rows) * scale)
    assert np.abs(out).max() < 32768, np.abs(out).max()
    return out.astype(np.int16)


def slimmed(rest):
    anatomy.TIPS = (anatomy.TIPS[0] * grasp.SLIM[0], *anatomy.TIPS[1:])
    anatomy.GIRTH = (anatomy.GIRTH[0] * grasp.SLIM[1], *anatomy.GIRTH[1:])
    return {name: {**spec, 'at': [value * grasp.SLIM[0] for value in spec['at']]} if name[1:] == 'Finger02' else spec for name, spec in rest.items()}


def matrices(hand, pose):
    with torch.no_grad():
        bones = hand.bones(torch.tensor(pose['digits'], dtype=torch.float32)[None])
        fore = grasp.swung(hand, pose['turn'], pose['arm'])[0]
        for name in ('Twist1', 'Twist2'):
            bones[name] = (fore @ torch.linalg.inv(hand.into[name]))[None]
        stack = np.stack([(bones[name][0] @ hand.into[name]).numpy() for name in hand.names])
    return np.einsum('vb,bij->vij', hand.weight, stack)


def finished(hand, pose, rest, solid):
    blend = matrices(hand, pose)
    start = np.einsum('vij,vj->vi', blend[:, :3, :3], hand.bind) + blend[:, :3, 3]
    _, first, own = np.unique(np.round(start, 3), axis=0, return_index=True, return_inverse=True)
    own = own.ravel()
    faces = own[hand.faces]
    edges = np.unique(np.sort(np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]]), 1), axis=0)
    edges = edges[edges[:, 0] != edges[:, 1]]
    many = np.maximum(np.bincount(edges.ravel(), minlength=len(first)), 1)[:, None]
    flip = np.array([1, 1, hand.flip])

    def mean(rows):
        total = np.zeros_like(rows)
        np.add.at(total, edges[:, 0], rows[edges[:, 1]])
        np.add.at(total, edges[:, 1], rows[edges[:, 0]])
        return total / many

    skin = flesh.Flesh.bent(flesh.plain(), rest, hand.side, pose['digits'], anatomy.TIPS, flesh.leaning(pose['turn'].T @ pose['arm']), last=-99)
    skin.relief = lambda spots: np.zeros(len(spots))
    plain = skin.far
    skin.far = lambda spots: plain(spots) - LEATHER
    was = start[first] * flip
    out, facing = skin.settled(was, edges, most=1.2)
    out = was + (out - was) * smoothstep(-3.2, -1.6, was[:, :1])
    thumb = smoothstep(0.3, 0.0, skin.digit(out, 0))[:, None] * smoothstep(1.5, 3.0, out[:, :1])
    for step in range(10):
        out = out + (mean(out) - out) * thumb * (-0.57 if step % 2 else 0.55)
    out = out * (np.array([1, 0, 0]) + np.array([0, 1, 1]) * (1 - 0.16 * smoothstep(-2.0, -3.4, out[:, :1])))
    out, facing = out * flip, facing * flip
    if solid:
        far = lambda spots: solid.far(torch.tensor(spots / 100 @ pose['turn'].T + pose['at'], dtype=torch.float32)).numpy() * 100
        shift = np.zeros_like(out)
        for step in range(12):
            here = out + shift
            way = np.stack([far(here + one) - far(here - one) for one in np.eye(3) * 0.15], 1)
            way /= np.linalg.norm(way, axis=1, keepdims=True) + 1e-9
            shift += way * np.clip(-far(here) - 0.04, 0, 0.2)[:, None] * (out[:, :1] > -2)
            if step < 9:
                shift = 0.75 * shift + 0.25 * mean(shift)
        out = out + shift
        corner = out[faces]
        flat = np.cross(corner[:, 1] - corner[:, 0], corner[:, 2] - corner[:, 0])
        total = np.zeros_like(out)
        for k in range(3):
            np.add.at(total, faces[:, k], flat)
        total /= np.linalg.norm(total, axis=1, keepdims=True) + 1e-12
        pressed = np.clip(np.linalg.norm(shift, axis=1, keepdims=True) * 20, 0, 1)
        facing = facing * (1 - pressed) + total * pressed
        facing /= np.linalg.norm(facing, axis=1, keepdims=True)
        gap = far(out[out[:, 0] > -1])
        print('  sunk mm', round(float(-gap.min() * 10), 2), 'touching', int((gap < 0.1).sum()), flush=True)
    back = np.linalg.inv(blend[:, :3, :3])
    spots = np.einsum('vij,vj->vi', back, out[own] - blend[:, :3, 3]) - hand.bind
    turned = np.einsum('vij,vj->vi', back, facing[own])
    turned /= np.linalg.norm(turned, axis=1, keepdims=True)
    return spots, turned - hand.facing


def sleeve(pose):
    wrist, elbow = pose['at'] * 100, pose['at'] * 100 - pose['arm'] * FORE
    u, spots, normals, shade = cuff.sleeve(wrist, elbow, SHOULDER, pose['turn'][:, 2], pose['turn'][:, 1], wide=AROUND)
    along = -pose['arm']
    side = grasp.unit(pose['turn'][:, 2] - along * (pose['turn'][:, 2] @ along))
    frame = np.stack([along, np.cross(side, along), side], 1)
    upper = grasp.unit(SHOULDER - elbow) @ frame
    knit = np.r_[np.arange(0, 12), np.arange(12, 119, 5), 118]
    cloth = np.r_[118, np.arange(119, 180, 2), np.arange(180, 240, 4), np.arange(240, len(u), 8), len(u) - 1]
    blocks = [(np.unique(knit), AROUND), (np.unique(cloth), 101)]
    rows = {name: [] for name in ('sleeve', 'sleeveNormals', 'shade', 'run')}
    shape = []
    for pick, count in blocks:
        ring = np.r_[np.round(np.linspace(0, AROUND, count + 1)).astype(int)[:-1], 0]
        shape.append([len(pick), len(ring)])
        rows['sleeve'].append((spots[pick][:, ring] - wrist).reshape(-1, 3) @ frame)
        rows['sleeveNormals'].append(normals[pick][:, ring].reshape(-1, 3) @ frame)
        rows['shade'].append(shade[pick][:, ring].ravel())
        rows['run'].append(u[pick])
    grown = {name: np.concatenate(parts) for name, parts in rows.items()}
    arrays = {
        'sleeve': small(grown['sleeve'], UNITS['sleeve']),
        'sleeveNormals': small(grown['sleeveNormals'], UNITS['sleeveNormals']),
        'shade': np.clip(np.round(grown['shade'] * UNITS['shade']), 0, 255).astype(np.uint8),
        'run': grown['run'].astype(np.float32),
    }
    return {'blocks': shape, 'upper': upper.round(5).tolist(), 'fore': FORE}, arrays


def handed(hand):
    order = np.argsort(-hand.weight, axis=1)[:, :4]
    share = np.round(np.take_along_axis(hand.weight, order, 1) * 255).astype(int)
    share[:, 0] += 255 - share.sum(1)
    side = hand.side
    return {
        'names': hand.names, 'at': hand.at.numpy().round(5).tolist(), 'rest': hand.rest.numpy()[:, [1, 2, 3, 0]].round(6).tolist(),
        'bound': hand.bound.numpy()[:, [1, 2, 3, 0]].round(6).tolist(),
        'into': [hand.into[name].numpy().T.ravel().round(6).tolist() for name in hand.names],
    }, {
        f'{side}spots': small(hand.bind, UNITS['spots']), f'{side}normals': small(hand.facing, UNITS['normals']),
        f'{side}uv': np.round(hand.uv * 65535).astype(np.uint16), f'{side}skin': order.astype(np.uint8), f'{side}weight': share.astype(np.uint8),
        f'{side}index': hand.faces.astype(np.uint16),
    }


def limited(hand):
    order = np.argsort(-hand.weight, axis=1)[:, :4]
    kept = np.zeros_like(hand.weight)
    np.put_along_axis(kept, order, np.take_along_axis(hand.weight, order, 1), 1)
    hand.weight = kept / kept.sum(1, keepdims=True)
    return hand


def eased(hands, rest):
    relaxed = {'at': np.zeros(3), 'turn': np.eye(3), 'digits': np.array(RELAXED), 'arm': np.array([1.0, 0, 0])}
    return {side: finished(hand, relaxed, rest, None) for side, hand in hands.items()}


def main():
    torch.set_num_threads(5)
    rig = holds.rig()
    hands = {side: limited(grasp.Hand(rig, side)) for side in 'LR'}
    rest = slimmed(rig['rest'])
    known = json.loads(holds.MADE.read_text())
    guns = [name for name in sys.argv[1:] if name != 'arms']
    loose = eased(hands, rest)
    if 'arms' in sys.argv[1:]:
        header, arrays = {'units': UNITS, 'slim': grasp.SLIM[0], 'thin': grasp.SLIM[1], 'relaxed': np.array(RELAXED).ravel().tolist()}, {}
        for side, hand in hands.items():
            header[side], own = handed(hand)
            moved, turned = loose[side]
            arrays.update({**own, f'{side}moved': small(moved, UNITS['moved']), f'{side}turned': small(turned, UNITS['turned'])})
        header['sleeve'], own = sleeve(holds.unpacked(known['mp5']['L']))
        packed(OUT / 'arms.bin', header, {**arrays, **own})
    for gun in guns:
        header, arrays = {'units': SLIGHT, 'slots': {}}, {}
        sided = lambda slot: 'R' if slot == 'R' else holds.GUNS[gun][slot].get('side', 'L')
        for side, hand in hands.items():
            header['slots'][side] = [slot for slot in SLOTS[side] if slot in known[gun] and sided(slot) == side]
            for slot in header['slots'][side]:
                pose = holds.unpacked(known[gun][slot])
                print(gun, side, slot, flush=True)
                middle = pose['at'] * 1000 + pose['turn'] @ np.array([60.0, 10, 0])
                moved, turned = finished(hand, pose, rest, holds.solid(gun, holds.WORN.get(slot), middle, ROOM, held=holds.filled(hands['R'], holds.unpacked(known[gun]['R'])) if holds.GUNS[gun][slot].get('gripped') else None, loose=holds.GUNS[gun][slot].get('loose piece'), seated=holds.GUNS[gun][slot].get('seated')))
                arrays.update({f'{side}{slot}moved': small(moved - loose[side][0], SLIGHT['moved']), f'{side}{slot}turned': small(turned - loose[side][1], SLIGHT['turned'])})
        packed(OUT / f'{gun}.bin', header, arrays)


if __name__ == '__main__':
    main()
