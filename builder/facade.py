import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, binary_opening, gaussian_gradient_magnitude, label, median_filter

BRIGHT = 185
MOST_GAIN = 1.9
SKY_REACH = 1.2
STEP = 2.5
LEVEL = 0.6
RISE = 1.2
DEEP = 80
RAGGED = 0.3
HALO = 0.35
STEADY = 5
MOST_STRETCH = 1.4
UNEVEN = 0.08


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


def finish(flat, margin, density, sky_near=None, cut=None, tint=1):
    empty = ~np.isfinite(flat).all(axis=2)
    lit = np.clip(even_light(flat) * tint, 0, 255)
    sky = sky_mask(flat, round((margin + SKY_REACH) * density))
    if sky_near is not None:
        sky &= binary_dilation(sky_near, iterations=round(HALO * density))
    if cut is not None:
        empty |= cut
    body = lit[round(margin * density) :]
    keep = ~sky[round(margin * density) :] & ~empty[round(margin * density) :]
    color = np.median(body[keep], axis=0) if keep.any() else np.array([150, 145, 135])
    alpha = np.where(sky | empty, 0, 255)
    pixels = np.dstack([np.nan_to_num(lit), alpha]).astype("uint8")
    return Image.fromarray(pixels), "#%02x%02x%02x" % tuple(int(v) for v in color)


def crowned(crown, bottom, size, density, over=0):
    rows, columns = size
    line = np.asarray(crown, float)
    tops = np.interp((np.arange(columns) + 0.5) / density, line[:, 0], line[:, 1])
    return bottom + (rows - np.arange(rows)[:, None] - 0.5) / density > tops + over


def stretched(pixels, clear, above):
    rows = clear.shape[0]
    top = np.minimum(above.sum(axis=0), rows - 2)
    seen = median_filter(skyline(clear), 2 * STEADY + 1, mode="nearest")
    rate = (rows - top) / np.maximum(rows - np.maximum(seen, top), 1)
    middle = float(np.median(rate))
    if not 1 < middle <= MOST_STRETCH or np.median(np.abs(rate - middle)) > UNEVEN:
        return pixels, clear | above, 1.0
    source = np.clip(rows - (rows - np.arange(rows) - 0.5) / middle, 0, rows - 1).astype(int)
    return pixels[source], clear[source] | above, middle


def skyline(clear):
    rows = clear.shape[0]
    return np.where(clear.any(axis=0), rows - np.argmax(clear[::-1], axis=0), 0)


def steps(depths, step, level):
    count = max(1, round(len(depths) / step))
    edges = np.linspace(0, len(depths), count + 1).round().astype(int)
    runs = [[first, last] for first, last in zip(edges, edges[1:])]
    cut = [np.percentile(depths[first:last], DEEP) for first, last in runs]
    while len(runs) > 1:
        gaps = np.abs(np.diff(cut))
        spot = int(np.argmin(gaps))
        if gaps[spot] >= level:
            break
        runs[spot][1] = runs.pop(spot + 1)[1]
        cut.pop(spot + 1)
        cut[spot] = np.percentile(depths[runs[spot][0] : runs[spot][1]], DEEP)
    flat = np.zeros(len(depths), int)
    for (first, last), depth in zip(runs, cut):
        flat[first:last] = round(depth)
    return flat


def squared(pixels, clear, margin, density):
    depths = skyline(clear)
    known = depths < clear.shape[0]
    top = round(margin * density)
    if not known.any() or (depths[known] > top + LEVEL * density).sum() < RAGGED * density:
        return pixels, clear
    spread = np.interp(np.arange(len(depths)), np.flatnonzero(known), depths[known])
    flat = steps(spread, STEP * density, RISE * density)
    rows = np.arange(clear.shape[0])[:, None]
    source = np.where(known, np.maximum(rows, depths), rows)
    filled = pixels[np.minimum(source, clear.shape[0] - 1), np.arange(clear.shape[1])]
    return filled, np.where(known, rows < flat, True)
