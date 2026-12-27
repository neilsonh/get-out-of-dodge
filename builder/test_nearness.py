from PIL import Image

from nearness import TALLS, level


def test_a_wall_is_read_in_the_nearest_of_a_few_shapes():
    assert level(Image.new("RGB", (400, 400))) == 518
    assert level(Image.new("RGB", (740, 100))) == 70
    assert level(Image.new("RGB", (5000, 100))) == 42
    assert all(tall % 14 == 0 for tall in TALLS)
