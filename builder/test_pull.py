from area import Area
from pull import degree_squares


def test_squares_are_named_by_their_top_left_corner():
    assert degree_squares(Area(-81.8005, 24.5555, 1600)) == ["n25w082"]


def test_a_town_on_the_line_uses_both_squares():
    assert degree_squares(Area(-110.0, 45.5, 1600)) == ["n46w111", "n46w110"]
