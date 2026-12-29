import shapely

from borders import CANADA, MEXICO, WORLD, chosen, landed

HERE = shapely.box(-110, 30, -100, 40)


def port(name, border):
    return {"port_name": name, "border": f"US-{border} Border", "latitude": "1", "longitude": "2"}


def test_a_crossing_outside_the_country_moves_just_inside():
    [near] = landed([("mexico", "Somewhere", -105, 29.99)], WORLD.difference(HERE))
    assert HERE.contains(shapely.Point(near["lon"], near["lat"]))
    assert abs(near["lat"] - 30) < 0.01 and near["lon"] == -105


def test_a_crossing_well_inside_stays_put():
    [near] = landed([("canada", "Somewhere", -105, 39.5)], WORLD.difference(HERE))
    assert (near["lon"], near["lat"]) == (-105, 39.5)


def test_every_crossing_is_found_once_on_its_own_border():
    found = [*(port(name, "Mexico") for name in MEXICO), *(port(name, "Canada") for name in CANADA)]
    names = [name for _, name, _, _ in chosen(found)]
    assert len(names) == len(set(names)) == len(MEXICO) + len(CANADA)
