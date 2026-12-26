import numpy as np
from PIL import Image
from scipy.ndimage import binary_opening, gaussian_gradient_magnitude, label

BRIGHT = 185
MOST_GAIN = 1.9
SKY_REACH = 1.2


def even_light(image):
    level = np.nanpercentile(image.mean(axis=2), 85)
    gain = np.clip(BRIGHT / max(level, 1), 0.85, MOST_GAIN)
    return np.clip(image * gain, 0, 255)


def sky_mask(image, lowest):
    red, green, blue = np.moveaxis(np.nan_to_num(image), -1, 0)
    light = (red + green + blue) / 3
    blueish = (blue > red + 12) & (blue >= green) & (light > 95)
    blown = np.minimum(np.minimum(red, green), blue) > 247
    smooth = gaussian_gradient_magnitude(light, 1.2) < 9
    candidate = binary_opening((blueish | blown) & smooth, iterations=2)
    candidate[lowest:] = False
    regions, _ = label(candidate)
    touching = np.unique(regions[:3])
    return np.isin(regions, touching[touching > 0])


def finish(flat, margin, density):
    empty = ~np.isfinite(flat).all(axis=2)
    lit = even_light(flat)
    sky = sky_mask(flat, round((margin + SKY_REACH) * density))
    body = lit[round(margin * density) :]
    keep = ~sky[round(margin * density) :] & ~empty[round(margin * density) :]
    color = np.median(body[keep], axis=0) if keep.any() else np.array([150, 145, 135])
    alpha = np.where(sky | empty, 0, 255)
    pixels = np.dstack([np.nan_to_num(lit), alpha]).astype("uint8")
    return Image.fromarray(pixels), "#%02x%02x%02x" % tuple(int(v) for v in color)
