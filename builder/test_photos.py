import numpy as np
from scipy.spatial.transform import Rotation

from camera import level_rotation, upright
from photos import disagrees, guesswork, lean_of, projection, trusted, turned


def test_a_roof_that_cannot_be_read_is_not_a_mismatch():
    assert disagrees(1.2)
    assert not disagrees(np.inf) and not disagrees(0.1)


def test_a_small_wall_seen_from_far_away_is_guesswork():
    small = {"start": (0, 0), "end": (5, 0), "length": 5}
    large = {"start": (0, 0), "end": (25, 0), "length": 25}
    far, near = {"east": 2, "north": 40}, {"east": 2, "north": 12}
    assert guesswork(small, far)
    assert not guesswork(small, near)
    assert not guesswork(large, far)


def taken(quality, moved=1e-4):
    return {"geometry": {"coordinates": [-81.1, 32]}, "computed_geometry": {"coordinates": [-81.1 + moved, 32]}, "quality_score": quality}


def test_night_and_blur_are_not_trusted_and_an_unsolved_position_only_half():
    assert trusted(taken(0.7), False) == trusted(taken(None), False) == 1
    assert 0.1 < trusted(taken(0.35), False) < 0.2 < trusted(taken(0.5), False) < 0.7
    assert trusted(taken(0.25), False) == 0
    assert trusted(taken(0.7, 0), False) == 0.5
    assert trusted(taken(0.7, 0), True) == 1


def test_a_photo_is_moved_from_satellite_to_survey_ground():
    east, north = projection(26910, (730111.1, 4206834.94))(-120.38, 37.98)
    assert abs(east - 1.46) < 0.05 and abs(north + 0.24) < 0.05


def test_true_north_leans_away_from_the_middle_of_the_zone():
    assert abs(lean_of(26910, -120.38, 37.98) + 1.61) < 0.01
    assert abs(lean_of(26910, -123, 37.98)) < 0.01 < lean_of(26910, -125, 37.98)


def test_a_photo_is_turned_to_the_north_of_the_map():
    facing = Rotation.from_matrix(level_rotation(30)).as_rotvec()
    assert np.allclose(upright(turned(facing, -1.6)), level_rotation(28.4))
