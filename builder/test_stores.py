from stores import apart


def test_a_store_listed_twice_at_one_spot_is_kept_once():
    rows = [("Walmart Supercenter", "a", "department_store", -111.7001, 40.3), ("Walmart", "a", "department_store", -111.7, 40.3), ("Walmart", "a", "department_store", -111.8, 40.3), ("Bob's Guns", "b", "gun_store", -111.7, 40.3)]
    assert [(row["name"], row["lon"]) for row in apart(rows)] == [("Walmart Supercenter", -111.7001), ("Walmart", -111.8), ("Bob's Guns", -111.7)]
