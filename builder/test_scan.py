from scan import stripped


def test_a_scan_without_standing_buildings_is_bare_ground():
    assert stripped(0, 400)
    assert stripped(12, 400)


def test_a_scan_that_shows_most_buildings_is_kept():
    assert not stripped(350, 400)


def test_a_place_with_hardly_any_buildings_is_not_judged():
    assert not stripped(0, 3)
