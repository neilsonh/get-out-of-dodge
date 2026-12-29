import numpy as np

from follow import AHEAD, FURTHEST, aim


def test_someone_standing_still_is_painted_around():
    assert np.allclose(aim([(0, 5.0, 6.0)]), (5, 6))
    assert np.allclose(aim([(0, 5.0, 6.0), (3, 5.0, 6.0)]), (5, 6))


def test_someone_running_is_painted_ahead_of():
    assert np.allclose(aim([(0, 0.0, 0.0), (2, 0.0, -14.0)]), (0, -14 - 7 * AHEAD))


def test_a_fast_car_is_not_followed_out_of_reach():
    assert np.isclose(np.hypot(*(aim([(0, 0.0, 0.0), (1, 40.0, 0.0)]) - (40, 0))), FURTHEST)
