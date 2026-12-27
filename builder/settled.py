import numpy as np
from scipy import ndimage

CELL = 0.5
COARSE = 4
SMOOTH = 12
MOSTLY = 0.45
SMALLEST = 3000
TAN = 0.1
BRIGHT = 105
BARE = 0.06
LUSH = 85
LOST = 0.2
NEARBY = 40
DARK = 45
SHADED = 0.2
EDGE = 4


def greenness(pixels):
    red, infrared = pixels[0].astype("f4"), pixels[3].astype("f4")
    return (infrared - red) / np.maximum(infrared + red, 1)


def shade(pixels):
    return pixels[:3].mean(axis=0) < DARK


def dug(pixels):
    red, _, blue = colors = pixels[:3].astype("f4")
    middle = colors.mean(axis=0)
    return ((red - blue) > TAN * middle) & (middle > BRIGHT) & (greenness(pixels) < BARE)


def sites(pixels, cell=CELL):
    reach = max(1, int(SMOOTH / cell))
    crowded = ndimage.uniform_filter(dug(pixels).astype("f4"), reach) > MOSTLY
    joined = ndimage.binary_closing(crowded, iterations=reach)
    marks, count = ndimage.label(ndimage.binary_fill_holes(joined))
    areas = np.bincount(marks.ravel(), minlength=count + 1) * cell**2
    return [marks == number for number in range(1, count + 1) if areas[number] >= SMALLEST]


def lush(pixels):
    green = greenness(pixels)
    return green > np.percentile(green, LUSH)


def levels(pixels):
    return [np.percentile(band, [10, 50, 90]) for band in pixels]


def matched(pixels, before, after):
    result = np.empty(pixels.shape, "uint8")
    for band, (old, new) in enumerate(zip(before, after)):
        result[band] = np.clip(np.interp(pixels[band], [0, *old, 255], [0, *new, 255]), 1, 255)
    return result


def lost(waiting, now, old, cell):
    then, dark = lush(old), shade(old)
    usable = [site for site in waiting if old[:, site].max(axis=0).all() and dark[site].mean() <= SHADED]
    gone = {id(site): then[site].mean() - now[site].mean() for site in usable}
    found = [site for site in usable if gone[id(site)] >= LOST]
    if not found:
        return []
    near = ndimage.distance_transform_edt(~np.any(found, axis=0)) * cell <= NEARBY
    return [site for site in usable if gone[id(site)] >= (LOST / 2 if (site & near).any() else LOST)]


def settled(newest, earlier, small):
    rough = small(newest)
    cell = CELL * newest.shape[1] / rough.shape[1]
    waiting = sites(rough, cell)
    now = lush(rough)
    result, area = newest.copy(), 0
    for glance, read in earlier:
        if not waiting:
            break
        old = glance()
        found = lost(waiting, now, old, cell)
        if not found:
            continue
        waiting = [site for site in waiting if not any(site is other for other in found)]
        spot = np.any(found, axis=0)
        area += int(spot.sum() * cell**2)
        times = newest.shape[1] // rough.shape[1]
        wide = ndimage.binary_dilation(spot, iterations=max(1, int(EDGE / cell))).repeat(times, 0).repeat(times, 1)
        rows, columns = ndimage.find_objects(wide.astype(int))[0]
        photo = read(rows, columns)
        keep = wide[rows, columns] & (photo.max(axis=0) > 0) & (~shade(photo) | dug(newest[:, rows, columns]))
        result[:, rows, columns][:, keep] = matched(photo, levels(old), levels(rough))[:, keep]
    return result, area
