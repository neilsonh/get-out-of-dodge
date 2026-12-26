import shapely

from coverage import abroad, unscanned


def test_scanned_places_are_open_and_the_rest_is_not():
    left = unscanned([shapely.box(-111, 45, -110, 46), shapely.box(-110.5, 45, -109, 46)])
    assert not left.contains(shapely.Point(-109.5, 45.5))
    assert left.contains(shapely.Point(-100, 45.5))


def test_scans_outside_the_country_do_not_count():
    assert unscanned([shapely.box(5, 45, 6, 46)]).contains(shapely.Point(5.5, 45.5))


def test_everywhere_outside_the_country_is_abroad():
    outside = abroad(shapely.box(-120, 30, -80, 48))
    assert not outside.contains(shapely.Point(-100, 40))
    assert outside.contains(shapely.Point(-100, 52))
