import numpy as np

from relief import DEEPEST, covered, raised

CELL = 0.1
CLEAR = np.zeros((80, 100), bool)


def test_a_confirmed_bay_window_gets_the_scanned_size_and_depth():
    cover = {"from": 2.0, "to": 5.0, "top": 6.0, "bay": 3.5, "reach": 0.8}
    out = np.asarray(raised(80, 100, CLEAR, CELL, 0, [cover])) / 255 * DEEPEST
    assert np.allclose(out[20:45, 20:50], 0.8, atol=0.01)
    assert (out > 0).sum() == 25 * 30


def test_an_awning_or_balcony_does_not_bulge_the_wall():
    cover = {"from": 2.0, "to": 5.0, "top": 6.0, "reach": 0.8}
    assert np.asarray(raised(80, 100, CLEAR, CELL, 0, [cover])).max() == 0


def test_the_part_of_a_wall_its_photo_reaches_is_measured():
    alpha = np.zeros((200, 800), "uint8")
    alpha[60:, 200:600] = 255
    assert covered(alpha) == [5.0, 15.0]
    assert covered(np.zeros((200, 800), "uint8")) == [0.0, 0.0]
