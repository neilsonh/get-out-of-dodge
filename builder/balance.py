import numpy as np
from PIL import Image

ROAD = 0
CURVE = 2.2
FEWEST = 1500
DIM, GLARE = 25, 245
ASPHALT = np.array([1.03, 1.0, 0.97])
COOL = 1.1
BLOWN, FADE = 250, 40
MOST = 2.2
LIGHT = np.array([0.2126, 0.7152, 0.0722])
SCALE = np.arange(256) / 255


def road_color(crops):
    seen = []
    for pixels, kinds in crops:
        road = pixels[np.asarray(Image.fromarray(kinds).resize(pixels.shape[1::-1], Image.NEAREST)) == ROAD]
        seen.append(road[(road.max(axis=1) < GLARE) & (road.mean(axis=1) > DIM)])
    seen = np.concatenate(seen) if seen else np.zeros((0, 3))
    return np.median(seen, axis=0) if len(seen) >= FEWEST else None


def correction(color):
    if color is None or max(color[1], color[2]) <= COOL * color[0]:
        return None
    light = (np.maximum(color, 1) / 255.0) ** CURVE
    cast = light / light.mean() / ASPHALT
    gains = np.clip(1 / cast, 1 / MOST, MOST)
    return gains * (light @ LIGHT) / ((light * gains) @ LIGHT)


def balanced(pixels, gains):
    if gains is None:
        return pixels
    tables = [np.clip((SCALE**CURVE * gain) ** (1 / CURVE) * 255, 0, 255) for gain in gains]
    fixed = np.dstack([table[pixels[..., band]] for band, table in enumerate(tables)])
    kept = np.clip((pixels.min(axis=2, keepdims=True).astype("f4") - (BLOWN - FADE)) / FADE, 0, 1)
    return (fixed * (1 - kept) + pixels * kept).astype("uint8")
