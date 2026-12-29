import numpy as np
import torch
from PIL import Image, ImageDraw
from scipy import ndimage

import grasp

WIDE, TALL = 1100, 800
CLOSE = 3
NEAR = 0.03


def flat(spots, view, tall=TALL, fov=60):
    seen = np.c_[spots, np.ones(len(spots))] @ view.T
    depth = -seen[:, 2]
    scale = tall / 2 / np.tan(np.radians(fov) / 2)
    return np.c_[WIDE / 2 + seen[:, 0] / np.maximum(depth, 1e-6) * scale, tall / 2 - seen[:, 1] / np.maximum(depth, 1e-6) * scale], depth


def mask(spots, faces, view, fov):
    image = Image.new('1', (WIDE, TALL))
    draw = ImageDraw.Draw(image)
    at, depth = flat(spots, view, fov=fov)
    ok = (depth[faces] > NEAR).all(1)
    for a, b, c in at[faces[ok]]:
        draw.polygon([tuple(a), tuple(b), tuple(c)], fill=1)
    return np.array(image)


def holes(gun, hand):
    both = gun | hand
    disc = np.hypot(*np.mgrid[-CLOSE:CLOSE + 1, -CLOSE:CLOSE + 1]) <= CLOSE
    shut = ndimage.binary_erosion(ndimage.binary_dilation(both, disc), disc, border_value=1) | both
    inner = ndimage.binary_fill_holes(shut) & ~both
    named, many = ndimage.label(inner)
    count = 0
    for k in range(1, many + 1):
        spot = named == k
        rim = ndimage.binary_dilation(spot, iterations=2)
        if (rim & gun).any() and (rim & hand).any():
            count += int(spot.sum())
    return count


def guns(name, without=()):
    pieces, _ = grasp.parts(name)
    faces = np.concatenate([rows for key, rows in pieces.items() if key not in without])
    return faces.reshape(-1, 3), np.arange(len(faces) * 3).reshape(-1, 3)
