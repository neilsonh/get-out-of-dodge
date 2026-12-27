import numpy as np
from PIL import Image
from shared import spread


def test_clear_pixels_take_the_nearest_hair_color():
    pixels = np.zeros((20, 20, 4), np.uint8)
    pixels[:, :5] = (90, 60, 30, 255)
    done = np.asarray(spread(Image.fromarray(pixels)))
    assert tuple(done[10, 18]) == (90, 60, 30, 0)
