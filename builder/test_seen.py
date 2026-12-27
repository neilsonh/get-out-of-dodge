import numpy as np

from finder import BROAD, BUILDING, SKY, TALL
from seen import NOTHING, Seen

WALL = {"start": (0, 10), "end": (12, 10), "length": 12, "out": (0, -1), "bottom": 0}
AROUND = {"east": 6, "north": 0, "up": 2, "kind": "spherical", "lens": None, "compass": 0, "rotation": None, "around": True}
PLAIN = {**AROUND, "kind": "perspective", "lens": [0.85, 0, 0], "around": False}


def looked(photo, size, upper=SKY, lower=BUILDING, middle=0.5):
    seen = Seen(photo, np.full((*size, 3), 120, "uint8"))
    kinds = np.full((TALL, BROAD), upper, "uint8")
    kinds[round(TALL * middle) :] = lower
    seen.kinds = {part: kinds for part in range(4 if photo["around"] else 1)}
    return seen


def test_a_full_circle_photo_is_read_only_where_a_wall_is():
    ahead = Seen(AROUND, np.zeros((500, 1000, 3), "uint8")).facing(WALL)
    behind = Seen({**AROUND, "compass": 180}, np.zeros((500, 1000, 3), "uint8")).facing(WALL)
    assert 0 in ahead and 2 not in ahead
    assert 2 in behind and 0 not in behind


def test_every_crop_has_the_same_size():
    for photo, size in ((AROUND, (500, 1000)), (PLAIN, (600, 800)), (PLAIN, (800, 600))):
        assert Seen(photo, np.zeros((*size, 3), "uint8")).crop(0).shape == (TALL, BROAD, 3)


def test_what_a_photo_shows_is_carried_onto_the_wall():
    _, kinds = looked(PLAIN, (900, 1200)).flat(WALL, 6, 10)
    assert (kinds[:, 60] == BUILDING).sum() == 20
    assert (kinds[:35, 5:-5] == SKY).all() and (kinds[45:, 5:-5] == BUILDING).all()
    assert (kinds[:, 0] == NOTHING).all()


def test_a_part_nobody_read_is_nothing():
    seen = looked(AROUND, (500, 1000))
    seen.kinds = {}
    assert (seen.flat(WALL, 6, 10)[1] == NOTHING).all()


def test_built_marks_the_same_pixels_as_the_labels():
    built = looked(AROUND, (500, 1000)).built()
    assert built.shape == (251, 501)
    assert not built[100].any() and built[150].all()


def test_a_wall_can_be_read_higher_up_and_taller():
    seen = looked(PLAIN, (900, 1200))
    edge = lambda kinds: 60 - (kinds[:, 60] == BUILDING).sum()
    assert edge(seen.flat(WALL, 6, 10)[1]) == 40
    assert edge(seen.flat(WALL, 6, 10, rise=0.5)[1]) == 45
    assert edge(seen.flat(WALL, 6, 10, stretch=1.25)[1]) == 35


def test_the_pavement_in_front_of_a_wall_is_found_in_its_photo():
    rows, columns = np.mgrid[0:500, 0:1000]
    pixels = np.where((rows < 275)[..., None], (150, 90, 70), (70, 75, 90)).astype("uint8")
    for photo in (AROUND, PLAIN):
        seen = Seen(photo, pixels)
        kinds = np.full((TALL, BROAD), BUILDING, "uint8")
        seen.kinds = {part: kinds for part in range(4 if photo["around"] else 1)}
        assert not len(seen.paving(WALL))
        seen.kinds = {part: np.zeros_like(kinds) for part in seen.kinds}
        found = seen.paving(WALL)
        assert len(found) > 1000 and (np.median(found, axis=0) == (70, 75, 90)).all()
