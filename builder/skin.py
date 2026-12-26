import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

EYE = (0.2, 0.352, 0.842, 1.0)
FLESH = [(0.33, 0.67, 0.17, 0.55), (0.215, 0.277, 0.31, 0.41), (0.723, 0.785, 0.31, 0.41)]


def ramp(values, low, high):
    share = np.clip((values - low) / (high - low), 0, 1)
    return share * share * (3 - 2 * share)


def regions(color, face):
    light = color.mean(axis=2)
    warm = color[..., 0] - color[..., 2]
    skin = ramp(gaussian_filter(light, 2), 0.24, 0.42) * ramp(gaussian_filter(warm, 2), 0.09, 0.17)
    hair = np.zeros_like(skin)
    eye = np.zeros_like(skin)
    if face:
        size = len(color)
        left, right, top, bottom = (round(side * size) for side in EYE)
        eye[top:bottom, left:right] = 1
        rows, columns = np.mgrid[0:size, 0:size] / size
        mouth = (columns < 0.2) & (rows > 0.59)
        hair = (1 - skin) * (1 - eye) * ~mouth
        skin = skin * (1 - eye) * ~mouth
        for left, right, top, bottom in FLESH:
            inside = (columns > left) & (columns < right) & (rows > top) & (rows < bottom)
            skin[inside], hair[inside] = 1, 0
    else:
        size = len(color)
        rows, columns = np.mgrid[0:size, 0:size] / size
        skin = skin * (rows > 0.565) * ((columns < 0.302) | (columns > 0.698))
    return skin, hair, eye


def roughness(shine, skin, hair, eye):
    level = shine.mean(axis=2)
    cloth = 0.94 - 1.6 * level
    flesh = 0.62 - 1.15 * level
    strand = 0.62 - 0.9 * level
    rest = np.clip(1 - skin - hair - eye, 0, 1)
    return np.clip(cloth * rest + flesh * skin + strand * hair + 0.05 * eye, 0.04, 1)


def raised(normal, color, skin, hair, eye):
    light = color.mean(axis=2)
    fine = light - gaussian_filter(light, 2.2)
    broad = gaussian_filter(light, 1) - gaussian_filter(light, 6)
    rest = np.clip(1 - skin - hair - eye, 0, 1)
    height = (fine * 5 + broad * 1.2) * skin + fine * 5 * hair + (fine * 5 + broad * 1.5) * rest
    down, across = np.gradient(height)
    bent = normal * 2 - 1
    bent[..., 0] -= across * (1 - eye)
    bent[..., 1] += down * (1 - eye)
    bent /= np.linalg.norm(bent, axis=2, keepdims=True)
    return bent / 2 + 0.5


def covered(color, skin, hair):
    size = len(color)
    rows, columns = np.mgrid[0:size, 0:size] / size
    crown = ((rows < 0.13) & (abs(columns - 0.5) > 0.03)).astype(np.float32)
    crown = gaussian_filter(crown, size / 200)
    light = color.mean(axis=2, keepdims=True)
    dark = np.median(color[(crown > 0.5) & (hair > 0.9)], axis=0) if ((crown > 0.5) & (hair > 0.9)).any() else np.zeros(3)
    tamed = np.minimum(color, dark * (0.75 + light))
    return color + (tamed - color) * crown[..., None], skin * (1 - crown), np.maximum(hair, crown)


def prepare(color, normal, shine, face):
    color, normal, shine = (np.asarray(image.convert("RGB"), dtype=np.float32) / 255 for image in (color, normal, shine))
    skin, hair, eye = regions(color, face)
    if face:
        color, skin, hair = covered(color, skin, hair)
    packed = np.dstack([roughness(shine, skin, hair, eye), skin, hair])
    return tuple(Image.fromarray((image * 255).round().astype(np.uint8)) for image in (color, raised(normal, color, skin, hair, eye), packed))
