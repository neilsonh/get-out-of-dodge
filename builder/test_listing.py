from listing import listed


def place(name, x=0.0, sure=0.9, status="open"):
    return {"at": [x, 0.0], "name": name, "kind": "restaurant", "what": None}, sure, status


def names(*rows):
    return [one["name"] for one in listed(rows)]


def test_closed_and_doubtful_places_are_left_out():
    assert names(place("Open"), place("Gone", 20, status="permanently_closed"), place("Maybe", 40, sure=0.4), place("Bisl Food - Closed", 60)) == ["Open"]


def test_a_place_marked_open_needs_less_certainty():
    assert names(place("Exxon", sure=0.55), place("Maybe", 90, sure=0.55, status=None)) == ["Exxon"]


def test_a_place_with_no_status_stays():
    assert names(place("Open", status=None)) == ["Open"]


def test_a_filing_gives_way_to_the_shop_at_its_door():
    assert names(place("Lfdt Llc", 1), place("Joe's Diner")) == ["Joe's Diner"]


def test_a_filing_on_its_own_loses_the_ending():
    assert names(place("Fat Daddy's Pizzeria, Llc")) == ["Fat Daddy's Pizzeria"]


def test_the_same_shop_listed_twice_is_one_shop():
    assert names(place("Joe's Diner"), place("Joes Diner", 30), place("Joe's Diner", 500)) == ["Joe's Diner", "Joe's Diner"]
