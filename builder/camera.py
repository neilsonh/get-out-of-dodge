import math

import numpy as np
from scipy.ndimage import map_coordinates
from scipy.spatial.transform import Rotation


def level_rotation(compass):
    angle = math.radians(compass)
    return np.array(
        [
            [math.cos(angle), -math.sin(angle), 0],
            [0, 0, -1],
            [math.sin(angle), math.cos(angle), 0],
        ]
    )


UPRIGHT = 0.8


def upright(rotation):
    turn = Rotation.from_rotvec(rotation).as_matrix()
    if turn[1][2] > 0:
        turn = np.diag([-1, -1, 1]) @ turn
    return turn if turn[1][2] < -UPRIGHT else None


def reach(k1, k2):
    turns = [root.real for root in np.roots([5 * k2, 3 * k1, 1]) if abs(root.imag) < 1e-9 and root.real > 0]
    return min(turns, default=np.inf)


class Camera:
    def __init__(self, position, kind, lens, compass, rotation=None):
        self.position = np.asarray(position, float)
        self.kind = kind
        self.lens = lens or []
        turn = upright(rotation) if rotation else None
        self.turn = level_rotation(compass) if turn is None else turn

    def pixels(self, points, width, height):
        x, y, z = self.turn @ (np.asarray(points, float) - self.position).T
        size = max(width, height)
        if self.kind in ("spherical", "equirectangular"):
            u = np.arctan2(x, z) / (2 * np.pi)
            v = np.arctan2(y, np.hypot(x, z)) / (2 * np.pi)
            return u * size + width / 2, v * size + height / 2
        focal, k1, k2 = (list(self.lens) + [0.85, 0, 0][len(self.lens) :])[:3]
        ahead = np.where(z > 0.1, z, np.nan)
        if self.kind == "fisheye":
            flat = np.hypot(x, y)
            theta = np.arctan2(flat, ahead)
            bend = theta * (1 + theta**2 * (k1 + theta**2 * k2))
            bend = np.where(theta**2 < reach(k1, k2), bend, np.nan)
            scale = np.divide(bend, flat, out=np.ones_like(flat), where=flat > 1e-9)
            u, v = x * scale, y * scale
        else:
            u, v = x / ahead, y / ahead
            spread = u**2 + v**2
            bend = np.where(spread < reach(k1, k2), 1 + spread * (k1 + spread * k2), np.nan)
            u, v = u * bend, v * bend
        return u * focal * size + width / 2, v * focal * size + height / 2


def flatten(photo, camera, start, end, bottom, top, density):
    start, end = np.asarray(start, float), np.asarray(end, float)
    width = max(2, round(float(np.hypot(*(end - start))) * density))
    height = max(2, round((top - bottom) * density))
    across, down = np.meshgrid(
        (np.arange(width) + 0.5) / width, (np.arange(height) + 0.5) / height
    )
    ground = start + across.ravel()[:, None] * (end - start)
    points = np.column_stack([ground, top - down.ravel() * (top - bottom)])
    rows, columns = photo.shape[:2]
    x, y = camera.pixels(points, columns, rows)
    around = camera.kind in ("spherical", "equirectangular")
    if around:
        x = x % columns
    seen = np.isfinite(x) & np.isfinite(y) & (y >= 0) & (y < rows - 1)
    seen &= (x >= 0) & (x < columns if around else x < columns - 1)
    at = [np.where(seen, y, 0) - 0.5, np.where(seen, x, 0) - 0.5]
    mode = "grid-wrap" if around else "nearest"
    flat = np.stack(
        [
            map_coordinates(photo[..., band].astype("f4"), at, order=1, mode=mode)
            for band in range(3)
        ],
        axis=-1,
    )
    flat[~seen] = np.nan
    return flat.reshape(height, width, 3)


def offset(reference, other, limit):
    def edges(image):
        gray = np.nan_to_num(image.mean(axis=2), nan=float(np.nanmean(image)))
        rows, columns = np.gradient(gray)
        strength = np.hypot(rows, columns)
        taper = np.outer(np.hanning(gray.shape[0]), np.hanning(gray.shape[1]))
        return (strength - strength.mean()) * taper

    product = np.fft.fft2(edges(reference)) * np.conj(np.fft.fft2(edges(other)))
    match = np.fft.ifft2(product / (np.abs(product) ** 0.5 + 1e-6)).real
    rows = np.fft.fftfreq(match.shape[0], 1 / match.shape[0])
    columns = np.fft.fftfreq(match.shape[1], 1 / match.shape[1])
    allowed = (np.abs(rows)[:, None] <= limit) & (np.abs(columns)[None] <= limit)
    best = np.unravel_index(np.where(allowed, match, -np.inf).argmax(), match.shape)
    return int(rows[best[0]]), int(columns[best[1]])


def shift(image, move):
    result = np.full_like(image, np.nan)
    height, width = image.shape[:2]
    down, right = move
    result[max(0, down) : height + min(0, down), max(0, right) : width + min(0, right)] = (
        image[max(0, -down) : height - max(0, down), max(0, -right) : width - max(0, right)]
    )
    return result


def combine(flats, limit):
    base = flats[0]
    aligned = [base]
    for flat in flats[1:]:
        moved = shift(flat, offset(base, flat, limit))
        level = np.nanmedian(base, axis=(0, 1)) / np.maximum(
            np.nanmedian(moved, axis=(0, 1)), 1
        )
        aligned.append(np.clip(moved * np.clip(level, 0.6, 1.6), 0, 255))
    if len(aligned) < 3:
        return base
    with np.errstate(all="ignore"):
        return np.nanmedian(np.stack(aligned), axis=0)
