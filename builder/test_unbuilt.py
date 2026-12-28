from build import unbuilt


def seen(middle, peak):
    return {"middle": middle, "peak": peak}


def test_a_tower_the_scan_never_saw_was_built_later():
    assert unbuilt(55, 16, seen(4.34, 8.71))
    assert unbuilt(18.5, None, seen(1.76, 8.19))


def test_a_scan_wins_over_a_poor_guess_of_a_low_building():
    assert not unbuilt(12.4, None, seen(4.8, 7.21))
    assert not unbuilt(14.5, 1, seen(5.96, 8.49))
    assert not unbuilt(63, 7, seen(22.2, 52.95))
    assert not unbuilt(None, None, seen(2, 3)) and not unbuilt(5, None, seen(2, 2.5))
