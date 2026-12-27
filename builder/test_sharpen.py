import numpy as np
from PIL import Image

from photos import DENSITY
from seen import Seen
from sharpen import FINE, sharper

WALL = {"start": (0, 10), "end": (8, 10), "length": 8, "out": (0, -1), "bottom": 0}
PHOTO = {"east": 4, "north": 0, "up": 2, "kind": "perspective", "lens": [1.2, 0, 0], "compass": 0, "rotation": None, "around": False}
HELD = {"tall": 4, "move": (0, 0), "rise": 0, "stretch": 1}


def stripes():
    pixels = np.random.default_rng(2).integers(90, 160, (300, 400, 3)).repeat(10, axis=0).repeat(10, axis=1).astype("uint8")
    pixels[:, ::6] = 20
    return pixels


def test_fine_detail_comes_back_from_the_full_size_photo():
    pixels = stripes()
    base, _ = Seen(PHOTO, np.asarray(Image.fromarray(pixels).resize((2048, 1536), Image.BOX))).flat(WALL, 4, DENSITY)
    shown = Image.fromarray(np.dstack([np.nan_to_num(base), np.full(base.shape[:2], 255)]).astype("uint8"))
    picture, trust = sharper(shown, PHOTO, pixels, WALL, HELD)
    assert picture.size == (8 * FINE, 4 * FINE) and trust > 0.9
    fine = lambda image: np.abs(np.diff(np.asarray(image.convert("L"), "f4"), axis=1)).mean()
    assert fine(picture) > 1.3 * fine(shown.resize(picture.size, Image.BICUBIC))


def test_a_photo_of_something_else_changes_nothing():
    shown = Image.fromarray(np.random.default_rng(3).integers(0, 255, (4 * DENSITY, 8 * DENSITY, 1)).repeat(3, axis=2).astype("uint8"))
    picture, trust = sharper(shown, PHOTO, stripes(), WALL, HELD)
    assert trust < 0.2
    assert np.abs(np.asarray(picture.convert("RGB"), "f4") - np.asarray(shown.resize(picture.size, Image.BICUBIC), "f4")).mean() < 6
