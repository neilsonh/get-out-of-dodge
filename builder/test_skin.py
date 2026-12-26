import numpy as np
from PIL import Image
from skin import prepare


def plain(color):
    return Image.new("RGB", (100, 100), color)


def test_tells_skin_from_hair_and_eyes():
    color = np.zeros((100, 100, 3), np.uint8)
    color[:, 50:] = (210, 160, 125)
    color[:, :50] = (30, 28, 25)
    *_, detail = prepare(Image.fromarray(color), plain((128, 128, 255)), plain((20, 20, 20)), True)
    _, skin, hair = np.asarray(detail)[30, 80]
    assert skin > 240 and hair < 10
    _, skin, hair = np.asarray(detail)[30, 10]
    assert skin < 10 and hair > 240
    rough, skin, hair = np.asarray(detail)[95, 27]
    assert rough < 25 and skin == hair == 0


def test_shiny_places_are_smoother():
    normal, skin = plain((128, 128, 255)), plain((210, 160, 125))
    dull, shiny = (np.asarray(prepare(skin, normal, plain((level,) * 3), True)[2])[20, 50, 0] for level in (5, 60))
    assert shiny < dull


def test_dark_specks_become_dents():
    color = np.full((100, 100, 3), (210, 160, 125), np.uint8)
    color[30, 50] = (120, 90, 70)
    _, normal, _ = prepare(Image.fromarray(color), plain((128, 128, 255)), plain((20, 20, 20)), True)
    pixels = np.asarray(normal).astype(int)
    assert pixels[30, 49, 0] > 132 and pixels[30, 51, 0] < 124
    assert pixels[29, 50, 1] < 124 and pixels[31, 50, 1] > 132
