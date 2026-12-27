from build import distinct, lowered, tunnel


def test_each_piece_of_one_building_gets_its_own_id():
    assert distinct(["a", "b", "a", "a"]) == ["a", "b", "a-2", "a-3"]


def test_a_roof_scanned_above_a_filled_pit_is_measured_from_the_new_ground():
    assert lowered({"eave": 20.5, "middle": 22, "samples": 40}, 8) == {"eave": 12.5, "middle": 14, "samples": 40}


def test_only_a_road_that_is_a_tunnel_all_the_way_is_a_tunnel():
    assert tunnel([{"values": ["is_tunnel"], "between": None}])
    assert not tunnel([{"values": ["is_tunnel"], "between": [0, 0.5]}])
    assert not tunnel(None)
