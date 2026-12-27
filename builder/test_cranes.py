import numpy as np

from cranes import without_cranes


def yard():
    height = np.zeros((200, 200))
    height[40:100, 40:100] = 20
    return height


def test_a_crane_arm_is_taken_out():
    height = yard()
    height[70:74, 20:150] = 70
    cleared = without_cranes(height)
    assert np.isnan(cleared[70:74, 20:150]).all()
    assert (cleared[45:65, 45:95] == 20).all()


def test_a_spire_and_a_tall_slab_stay():
    height = yard()
    height[60:66, 60:66] = 50
    height[120:132, 20:180] = 60
    assert (without_cranes(height) == height).all()
