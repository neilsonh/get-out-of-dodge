import re

from stores import NAMES, apart, current, saved


def test_a_store_listed_twice_at_one_spot_is_kept_once():
    rows = [("Walmart Supercenter", "a", "department_store", -111.7001, 40.3), ("Walmart", "a", "department_store", -111.7, 40.3), ("Walmart", "a", "department_store", -111.8, 40.3), ("Bob's Guns", "b", "gun_store", -111.7, 40.3)]
    assert [(row["name"], row["lon"]) for row in apart(rows)] == [("Walmart Supercenter", -111.7001), ("Walmart", -111.8), ("Bob's Guns", -111.7)]


def test_closed_stores_are_left_out_and_names_match_the_town():
    rows = [("Bob's Guns LLC", "a", "gun_store", -111.7, 40.3, 0.9, "open"), ("Old Pawn", "b", "pawn_shop", -111.8, 40.3, 0.9, "permanently_closed"), ("Maybe Pawn", "b", "pawn_shop", -111.9, 40.3, 0.55, None)]
    assert current(rows, 40.3) == [("Bob's Guns", "a", "gun_store", -111.7, 40.3)]


def test_target_counts_only_when_it_starts_the_name():
    assert [bool(re.search(NAMES, name)) for name in ("Target", "SuperTarget", "On Target", "Targeted Ads")] == [True, True, False, False]


def test_the_wide_list_and_the_local_list_are_kept_apart():
    assert saved(-111.7, 40.3, 20) != saved(-111.7, 40.3, 20, True)
    assert saved(-111.7, 40.3, 20) != saved(-111.7, 40.3, 40)
