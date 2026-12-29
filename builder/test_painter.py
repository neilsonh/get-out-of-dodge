import numpy as np
from PIL import Image

from finder import BROAD, BUILDING, TALL
from painter import Hand, Painter, covered, evened, reached, saved, shade
from photos import DENSITY

WALL = {"building": 1, "edge": 2, "start": (0, 10), "end": (12, 10), "length": 12, "out": (0, -1), "bottom": 0, "top": 6, "line": [[0, 6], [12, 6]], "crown": None, "covers": []}


def test_the_part_of_a_wall_its_photo_reaches_is_measured():
    alpha = np.zeros((100, 400), "uint8")
    alpha[30:, 100:300] = 255
    assert covered(alpha) == [100 / DENSITY, 300 / DENSITY]
    assert covered(np.zeros((100, 400), "uint8")) == [0.0, 0.0]


def test_a_picture_knows_how_high_its_photo_reached():
    alpha = np.zeros((1000, 400), "uint8")
    alpha[300:, 100:200] = 255
    alpha[600:, 200:300] = 255
    alpha[100:300, 100:110] = 255
    found = reached(alpha, covered(alpha))
    assert found[0] == 700 / DENSITY and found[-1] == 400 / DENSITY
    assert reached(np.zeros((100, 400), "uint8"), [0.0, 0.0]) == [0.0]


def test_a_photo_taken_in_the_shade_is_lit_up_until_its_bright_parts_would_burn_out():
    def wall(value, part=0):
        pixels = np.full((90, 90, 4), value, "uint8")
        pixels[: 90 * part // 100] = 250
        pixels[..., 3] = 255
        return evened(pixels)

    assert wall(60) > 2 > wall(110) > 1 > wall(220) > 0.6
    assert wall(60, 20) == 1
    assert evened(np.zeros((90, 90, 4), "uint8")) == 1


def test_an_awning_takes_its_color_from_the_photo():
    pixels = np.full((100, 200, 4), (90, 90, 90, 255), "uint8")
    pixels[35:60, 40:120] = (200, 20, 30, 255)
    awning = {"from": 2.2, "to": 5.8, "top": 2.5, "low": 2.1}
    assert shade(pixels, awning, 0) == "#c8141e"
    pixels[..., 3] = 0
    assert shade(pixels, awning, 0) is None


def test_a_picture_is_replaced_in_one_step(tmp_path):
    for color in ((200, 0, 0), (0, 0, 200)):
        saved(tmp_path / "1-2-0.webp", Image.new("RGB", (40, 20), color))
    assert [file.name for file in tmp_path.iterdir()] == ["1-2-0.webp"]
    assert Image.open(tmp_path / "1-2-0.webp").convert("RGB").getpixel((5, 5))[2] > 150


class Desk:
    def __init__(self):
        self.asked = []

    def ask(self, name, picture, hidden=None):
        self.asked.append(name)
        return np.full((TALL, BROAD), BUILDING, "uint8") if name == "label" else np.where(hidden[..., None], 7, picture).astype("uint8")


def test_a_hand_labels_and_erases_through_the_desk():
    desk, picture = Desk(), Image.new("RGB", (300, 200), (90, 90, 90))
    hand = Hand(desk)
    assert hand.kinds(picture).shape == (200, 300) and desk.asked == ["label"]
    mask = np.zeros((200, 300), bool)
    mask[80:100, 100:130] = True
    bare = np.asarray(hand.erase(picture, mask))
    assert (bare[90, 115] == 7).all() and (bare[10, 10] == 90).all()


def photographed(spot, roof):
    rows, columns = np.mgrid[0:900, 0:900]
    up = 2.2 - (rows - 450) / 450 * (10 - spot[1])
    east = spot[0] + (columns - 450) / 450 * (10 - spot[1])
    pixels = np.full((900, 900, 3), (120, 170, 235), "uint8")
    pixels[(east > 0) & (east < 12) & (up < roof)] = (150, 90, 70)
    return {"id": str(spot), "east": spot[0], "north": spot[1], "up": 2.2, "kind": "perspective", "lens": [0.5, 0, 0], "compass": 0, "rotation": None, "around": False}, pixels


def corrected(tmp_path, *pairs):
    painter = Painter(tmp_path, tmp_path / "seen")
    painter.shelf.pixels = {photo["id"]: pixels for photo, pixels in pairs}.__getitem__
    pixels = {photo["id"]: picture for photo, picture in pairs}
    painter.shelf.pixels = lambda photo: pixels[photo["id"]]
    painter.shelf.read = lambda photo: {0: np.full((TALL, BROAD), BUILDING, "uint8")}
    job = {"wall": WALL, "views": [(1.0, photo) for photo, _ in pairs], "spare": []}
    return painter.corrected(job, {photo["id"]: np.zeros(2) for photo, _ in pairs})


def test_two_photos_that_agree_replace_a_measured_top_no_photo_fits(tmp_path):
    wall = corrected(tmp_path, photographed((4, 0), 8.5), photographed((9, 0), 8.5))
    assert abs(wall["top"] - 8.5) < 0.3 and wall["crown"] == wall["line"]


def test_a_measured_top_that_one_photo_fits_stays(tmp_path):
    assert corrected(tmp_path, photographed((4, 0), 8.5), photographed((9, 0), 6)) is WALL
    assert corrected(tmp_path, photographed((4, 0), 8.5)) is WALL


def test_a_photo_from_far_away_is_only_good_for_color():
    from painter import distant

    wall = {"start": (0, 0), "end": (10, 0)}
    assert not distant(wall, {"east": 5, "north": 55})
    assert distant(wall, {"east": 5, "north": 70})


def test_a_color_from_far_away_gives_way_to_a_closer_one():
    from clean import larger
    from painter import faint

    near, far = {"color": "#aa3333", "size": 300}, {"color": "#3e3a46", "size": 90000}
    assert larger(near, faint(far)) == near
    assert larger(None, faint(far))["color"] == far["color"]
    assert faint(None) is None
