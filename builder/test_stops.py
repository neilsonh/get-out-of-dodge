import math

from stops import DEGREE, FEWEST, standing, stops


def cluster(lon, lat, count, armed=0):
    across = DEGREE * math.cos(math.radians(lat))
    around = [(lon + (i % 7) * 40 / across, lat + (i // 7) * 40 / DEGREE, False) for i in range(count)]
    return around + [(lon + 100 / across, lat, True)] * armed


def test_a_town_is_its_busiest_square():
    [(lon, lat, eats, guns)] = stops(cluster(-100, 40.01, 30, armed=2) + cluster(-100.03, 40.02, 9))
    assert (eats, guns) == (30, 2)
    assert abs(lon + 100) < 0.003 and abs(lat - 40.01) < 0.003


def test_a_place_with_too_little_is_no_town():
    assert stops(cluster(-100, 40.01, FEWEST - 1, armed=3)) == []


def test_the_order_of_the_rows_does_not_matter():
    rows = cluster(-100, 40.01, 30, 1) + cluster(-104, 42, 12)
    assert stops(rows) == stops(rows[::-1])


def test_closed_and_doubtful_places_do_not_count():
    assert standing("Cafe", 0.7, None) and standing("Cafe", 0.55, "open")
    assert not standing("Cafe", 0.55, None)
    assert not standing("Cafe", 0.9, "permanently_closed")
    assert not standing("Cafe (closed)", 0.9, "open")
