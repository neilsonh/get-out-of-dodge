from build import distinct


def test_each_piece_of_one_building_gets_its_own_id():
    assert distinct(["a", "b", "a", "a"]) == ["a", "b", "a-2", "a-3"]
