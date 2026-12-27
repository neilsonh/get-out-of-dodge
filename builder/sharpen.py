import io

import numpy as np
from PIL import Image
from scipy import ndimage

from photos import DENSITY
from seen import Seen

FINE = 40
SMALL = 2048
SAME = 9
EVEN = 10
LIKE = 5
WORST = 22
GAINS = (0.4, 2.5)
SOFT = 1.5


def blurred(picture, reach, shown):
    share = np.maximum(ndimage.gaussian_filter(shown.astype("f4"), reach), 1e-3)
    return np.stack([ndimage.gaussian_filter(np.where(shown, band, 0), reach) / share for band in np.moveaxis(picture, 2, 0)], axis=2)


def agreement(base, plain, shown):
    gain = np.clip((blurred(base, EVEN, shown) + 1) / (blurred(plain, EVEN, shown) + 1), *GAINS)
    apart = np.abs(base - plain * gain).mean(axis=2)
    apart = ndimage.uniform_filter(np.where(shown, apart, WORST), LIKE)
    return gain, np.clip(1 - (apart - SAME) / (WORST - SAME), 0, 1) * shown


def grown(picture, size, how=Image.BICUBIC):
    if picture.ndim == 2:
        return np.asarray(Image.fromarray(picture.astype("f4")).resize(size, how))
    return np.stack([np.asarray(Image.fromarray(band.astype("f4")).resize(size, how)) for band in np.moveaxis(picture, 2, 0)], axis=2)


def sharper(base, photo, pixels, wall, entry):
    small = np.asarray(Image.fromarray(pixels).resize((SMALL, round(pixels.shape[0] * SMALL / pixels.shape[1])), Image.BOX)) if pixels.shape[1] > SMALL else pixels
    top, held = wall["bottom"] + entry["tall"], (entry["move"], entry["rise"], entry["stretch"])
    plain, _ = Seen(photo, small).flat(wall, top, DENSITY, *held)
    detail, _ = Seen(photo, pixels).flat(wall, top, FINE, *held)
    whole = np.asarray(base.convert("RGBA"), "f4")
    shown = np.isfinite(plain[..., 0]) & (whole[..., 3] >= 128)
    plain = np.nan_to_num(plain)
    gain, trust = agreement(whole[..., :3], plain, shown)
    size = detail.shape[1::-1]
    known = np.isfinite(detail[..., 0])
    trust = ndimage.gaussian_filter(np.where(known, np.clip(grown(trust, size, Image.BILINEAR), 0, 1), 0), SOFT)[..., None]
    extra = (np.nan_to_num(detail) - grown(plain, size)) * grown(gain, size, Image.BILINEAR)
    result = (grown(whole[..., :3], size) + extra * trust).clip(0, 255)
    clear = grown(whole[..., 3], size, Image.BILINEAR) >= 128
    return Image.fromarray(np.dstack([result, clear * 255]).astype("uint8")), float(trust[clear].mean()) if clear.any() else 0.0


def opened(data):
    return np.asarray(Image.open(io.BytesIO(data)).convert("RGB"))
