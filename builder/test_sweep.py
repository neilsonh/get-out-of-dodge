import json
from collections import deque

import numpy as np

from drift import Drift
from shelf import Shelf
from skyline import STEPS
from sweep import BLOCK, KEYS, LONGEST, Record, Sweep, cell_of, planned, wanted

TEAMS = {"fetch": (1, 2), "hang": (1, 1)}


def wall(number, east, **changes):
    return {"building": number, "edge": 0, "start": (east, 0), "end": (east + 10, 0), "length": 10, "out": (0, -1), "bottom": 0, "top": 5, "line": None, **changes}


def photo(key):
    return {"id": key, "east": 0, "north": 0, "up": 2, "kind": "spherical", "around": True, "lens": None, "compass": 0, "rotation": None, "trip": "t", "credit": "", "size": (4, 2), "url": "u"}


def job(number, east, views, spare=(), **changes):
    return {"wall": wall(number, east, **changes), "views": [(1.0, photo(key)) for key in views], "spare": [(1.0, photo(key)) for key in spare]}


class Crew:
    def __init__(self, painted, outage=0):
        self.outage, self.painted, self.idle, self.busy, self.orders = outage, painted, {"fetch": deque([1, 2]), "hang": deque([1])}, {}, []

    def give(self, team, name, given, key):
        self.busy[len(self.orders)] = team, name, given, key
        self.idle[team].popleft()
        self.orders.append((name, key))

    def answers(self):
        team, name, given, key = self.busy.pop(min(self.busy))
        self.idle[team].append(1)
        yield name, key, getattr(self, name)(*given)

    def fetch(self, one, walls):
        if one["id"] == "unreachable" or self.outage:
            self.outage = max(0, self.outage - 1)
            return None
        return one["id"] != "gone"

    def settle(self, one):
        return None if one["id"] == "cloudy" else np.zeros(len(STEPS))

    def hang(self, jobs, shifts):
        found = []
        for one in jobs:
            entry = {"building": one["wall"]["building"], "edge": 0, "length": 10, "photo": one["views"][0][1]["id"]} if one["views"] and one["wall"]["building"] in self.painted else None
            found.append((one["wall"]["building"], entry, {"color": "#aabbcc", "size": 5}))
        return found

    def enlarge(self, one):
        return {"lost": False, "offline": None}.get(one["id"], True)

    def sharpen(self, one, pairs):
        return True


def swept(folder, jobs, painted, scanned=False, outage=0, **options):
    sweep = Sweep(jobs, scanned, Record(folder), Shelf(folder / "seen"), Drift(), TEAMS, **options)
    sweep.crew, told = Crew(painted, outage), []
    while (news := sweep.step(lambda spot: float(np.hypot(*spot)))) is not None:
        told += news
    return sweep, told


def test_the_nearest_block_is_painted_first(tmp_path):
    sweep, told = swept(tmp_path, [job(1, 200, ["far"]), job(2, 0, ["near"])], {1, 2})
    assert [key for name, key in sweep.crew.orders if name == "hang"] == [cell_of(wall(2, 0)), cell_of(wall(1, 200))]
    assert told[0]["walls"][0]["building"] == 2 and told[0]["walls"][0]["stamp"] > 0
    assert sweep.record.done == {cell_of(wall(1, 200)), cell_of(wall(2, 0))}


def test_only_near_walls_are_sharpened(tmp_path):
    sweep, _ = swept(tmp_path, [job(1, 200, ["far"]), job(2, 0, ["near"])], {1, 2})
    assert [key for name, key in sweep.crew.orders if name == "sharpen"] == ["near"]
    assert sweep.record.walls[2, 0]["sharp"] and "sharp" not in sweep.record.walls[1, 0]


def test_a_wall_keeps_its_picture_when_the_large_photo_cannot_be_had(tmp_path):
    sweep, _ = swept(tmp_path, [job(1, 0, ["lost"]), job(2, 0, ["near"]), job(3, 0, ["offline"])], {1, 2, 3})
    assert [key for name, key in sweep.crew.orders if name == "sharpen"] == ["near"]
    assert sweep.record.walls[1, 0]["sharp"] is False and "sharp" not in sweep.record.walls[3, 0] and not sweep.honing


def test_a_town_is_finished_once_every_picture_is_sharp(tmp_path):
    jobs = [job(1, 200, ["far"]), job(2, 0, ["near"])]
    assert not swept(tmp_path / "some", jobs, {1, 2})[0].finished
    assert swept(tmp_path / "all", jobs, {1, 2}, sharp=np.inf)[0].finished


def test_a_busy_game_gets_one_block_at_a_time(tmp_path):
    sweep = Sweep([job(number, number * 100, ["near"]) for number in range(4)], False, Record(tmp_path), Shelf(tmp_path / "seen"), Drift(), {"fetch": (1, 2), "hang": (4, 1)})
    sweep.crew, most = Crew({0, 1, 2, 3}), []
    sweep.crew.idle["hang"].extend([1, 1, 1])
    for sweep.most in (1, 1, 3, 3):
        sweep.step(lambda spot: float(np.hypot(*spot)))
        most.append(sum(order[0] == "hang" for order in sweep.crew.busy.values()))
    assert max(most[:2]) <= 1 and max(most[2:]) > 1


def test_nothing_is_painted_while_driving(tmp_path):
    sweep = Sweep([job(number, number * 100, [f"photo {number}"]) for number in range(4)], False, Record(tmp_path), Shelf(tmp_path / "seen"), Drift(), {"fetch": (1, 2), "hang": (4, 1)})
    sweep.crew = Crew({0, 1, 2, 3})
    sweep.most = sweep.hands = 0
    for _ in range(3):
        assert sweep.step(lambda spot: float(np.hypot(*spot))) is None
    assert not sweep.crew.orders and not sweep.finished
    sweep.most, sweep.hands = 1, 1
    while sweep.step(lambda spot: float(np.hypot(*spot))) is not None:
        assert sweep.working("fetch") <= 1
    assert len(sweep.record.walls) == 4


def test_a_photo_that_is_gone_does_not_hold_a_block_up(tmp_path):
    sweep, _ = swept(tmp_path, [job(1, 0, ["gone", "here"])], {1})
    assert sweep.record.walls[1, 0]["photo"] == "here"


def test_photos_wait_for_the_internet_to_come_back(tmp_path):
    sweep, _ = swept(tmp_path, [job(1, 0, ["a"]), job(2, 200, ["b"])], {1, 2}, outage=9)
    assert sweep.record.walls.keys() == {(1, 0), (2, 0)} and not sweep.missing


def test_a_photo_that_never_comes_is_given_up(tmp_path):
    sweep, _ = swept(tmp_path, [job(1, 0, ["unreachable", "here"])], {1})
    assert sweep.record.walls[1, 0]["photo"] == "here" and sweep.missing == {"unreachable"}


def test_a_block_whose_photos_never_came_is_tried_again_next_time(tmp_path):
    sweep, _ = swept(tmp_path, [job(1, 0, ["unreachable"]), job(2, 0, ["here"]), job(3, 200, ["here"])], {1, 2, 3}, sharp=np.inf)
    assert sweep.record.walls.keys() == {(2, 0), (3, 0)}
    assert sweep.record.done == {cell_of(wall(3, 200))} and not sweep.finished
    sweep.record.save()
    sweep, _ = swept(tmp_path, [job(1, 0, ["back"]), job(2, 0, ["here"])], {1, 2}, sharp=np.inf)
    assert sweep.record.walls.keys() == {(1, 0), (2, 0), (3, 0)} and cell_of(wall(1, 0)) in sweep.record.done
    assert ("fetch", "here") not in sweep.crew.orders and sweep.finished


def test_a_spare_photo_that_never_came_leaves_its_block_for_next_time(tmp_path):
    sweep, _ = swept(tmp_path, [job(1, 0, ["a"], ["unreachable"]), job(2, 200, ["unreachable"])], {2})
    assert not sweep.record.done and not sweep.finished


def test_a_town_with_a_large_photo_out_of_reach_is_not_finished(tmp_path):
    sweep, _ = swept(tmp_path, [job(1, 0, ["offline"])], {1}, sharp=np.inf)
    assert "sharp" not in sweep.record.walls[1, 0] and not sweep.finished


def test_a_wall_whose_photos_failed_waits_for_its_spare_ones(tmp_path):
    sweep, _ = swept(tmp_path, [job(1, 0, ["a"], ["b"]), job(2, 200, ["b"])], {2})
    hung = [key for name, key in sweep.crew.orders if name == "hang"]
    assert hung.count(cell_of(wall(1, 0))) == 2


def test_photos_of_a_scanned_town_are_settled_before_they_are_used(tmp_path):
    sweep, _ = swept(tmp_path, [job(1, 0, ["a"])], {1}, True)
    assert [name for name, _ in sweep.crew.orders] == ["fetch", "settle", "hang", "enlarge", "sharpen"]


def test_a_photo_with_no_skyline_is_still_used(tmp_path):
    sweep, _ = swept(tmp_path, [job(1, 0, ["cloudy"])], {1}, True)
    assert sweep.record.walls[1, 0]["photo"] == "cloudy" and not sweep.drift.spots


def test_a_block_that_failed_is_not_marked_done(tmp_path):
    jobs = [job(1, 0, ["a"])]
    sweep = Sweep(jobs, False, Record(tmp_path), Shelf(tmp_path / "seen"), Drift(), TEAMS)
    assert sweep.take("hang", cell_of(jobs[0]["wall"]), None) is None
    assert not sweep.record.done


def test_a_second_run_picks_up_where_the_first_stopped(tmp_path):
    jobs = [job(1, 0, ["a"]), job(2, 200, ["b"])]
    first, _ = swept(tmp_path, jobs[:1], {1})
    first.record.save()
    second, _ = swept(tmp_path, jobs, {1, 2})
    assert [key for name, key in second.crew.orders if name == "hang"] == [cell_of(wall(2, 200))]
    second.record.save()
    assert {entry["building"] for entry in json.loads((tmp_path / "walls.json").read_text())} == {1, 2}
    assert json.loads((tmp_path / "tones.json").read_text())["1"]["color"] == "#aabbcc"


def test_the_picture_on_a_building_decides_its_color(tmp_path):
    record = Record(tmp_path)
    photos = {"a": {key: "" for key in KEYS}}
    hung = lambda edge, color: {"building": 1, "edge": edge, "photo": "a", "length": 5, "tone": {"color": color, "size": 100}}
    record.add([(1, None, {"color": "#ffffff", "size": 900})], photos)
    assert record.tones["1"]["color"] == "#ffffff"
    record.add([(1, hung(0, "#96604a"), {"color": "#96604a", "size": 100})], photos)
    assert record.tones["1"]["color"] == "#96604a"
    record.add([(1, None, {"color": "#222222", "size": 5000})], photos)
    assert record.tones["1"]["color"] == "#96604a"
    record.save()
    assert Record(tmp_path).own[1][1, 0]["color"] == "#96604a"


class Album:
    def __init__(self, found):
        self.found = found

    def ranked(self, one):
        return [(score, 1.0, {**photo(key), "size": (4000, 2000), "east": one["start"][0] + 5, "north": -8, "trip": key}) for key, score in self.found[one["building"]]]


def test_far_walls_only_get_photos_already_wanted_as_spares():
    walls = [wall(1, 0), wall(2, 400)]
    jobs = planned(Album({1: [("a", 9), ("b", 8)], 2: [("c", 9), ("d", 8), ("e", 1)]}), walls, [True, False])
    assert [photo["id"] for _, photo in jobs[0]["views"]] == ["a", "b"]
    assert {photo["id"] for _, photo in jobs[1]["views"]} == {"c", "d"} and jobs[1]["spare"] == []


def test_a_block_is_as_wide_as_its_name():
    assert cell_of(wall(1, -10)) == (-1, 0) and cell_of(wall(1, BLOCK * 3)) == (3, 0)


def test_blocks_out_of_reach_wait_without_holding_up_the_end(tmp_path):
    sweep = Sweep([job(1, 0, ["a"]), job(2, 400, ["a"])], False, Record(tmp_path), Shelf(tmp_path / "seen"), Drift(), TEAMS)
    sweep.crew, reach = Crew({1, 2}), 1000
    away = lambda spot: float(np.hypot(*spot)) if np.hypot(*spot) < reach else np.inf
    while sweep.step(away) is not None:
        reach = 100
    assert sweep.record.done == {cell_of(wall(1, 0))} and not sweep.finished
    reach = 1000
    while sweep.step(away) is not None:
        pass
    assert sweep.record.done == {cell_of(wall(1, 0)), cell_of(wall(2, 400))}


def test_photos_for_blocks_now_out_of_reach_are_left_for_later(tmp_path):
    sweep = Sweep([job(1, 0, ["a", "b"]), job(2, 400, ["c", "d", "e"])], False, Record(tmp_path), Shelf(tmp_path / "seen"), Drift(), TEAMS)
    sweep.crew, reach = Crew({1, 2}), 1000
    away = lambda spot: float(np.hypot(*spot)) if np.hypot(*spot) < reach else np.inf
    fetched = lambda: {key for name, key in sweep.crew.orders if name == "fetch"}
    while not fetched() & {"c", "d", "e"}:
        sweep.step(away)
    reach = 100
    while sweep.step(away) is not None:
        pass
    assert len(fetched()) < 5 and not sweep.finished
    reach = 1000
    while sweep.step(away) is not None:
        pass
    assert len(fetched()) == 5 and sweep.record.done == {cell_of(wall(1, 0)), cell_of(wall(2, 400))}


class SlowPainter(Crew):
    def answers(self):
        team, name, given, key = self.busy.pop(min(self.busy, key=lambda order: (self.busy[order][0] == "hang", order)))
        self.idle[team].append(1)
        yield name, key, getattr(self, name)(*given)


def test_photos_are_not_fetched_far_ahead_of_the_painting(tmp_path):
    sweep = Sweep([job(number, 100 * number, [str(number)]) for number in range(12)], False, Record(tmp_path), Shelf(tmp_path / "seen"), Drift(), TEAMS)
    sweep.crew, ahead = SlowPainter(set(range(12))), []
    while sweep.step(lambda spot: float(np.hypot(*spot))) is not None:
        ahead.append(sum(name == "fetch" for name, _ in sweep.crew.orders) - len(sweep.record.done))
    assert max(ahead) <= 6 and len(sweep.record.done) == 12


def test_a_photo_used_by_two_blocks_is_sharpened_for_one_at_a_time(tmp_path):
    sweep = Sweep([job(1, 0, ["a"]), job(2, 100, ["a"])], False, Record(tmp_path), Shelf(tmp_path / "seen"), Drift(), {"fetch": (2, 2), "hang": (1, 1)}, sharp=np.inf)
    sweep.crew = Crew({1, 2})
    sweep.crew.idle["fetch"].extend([3, 4])
    while sweep.step(lambda spot: float(np.hypot(*spot))) is not None:
        assert len([order for order in sweep.crew.busy.values() if order[1] in ("enlarge", "sharpen")]) <= 1
    assert sweep.record.walls[1, 0]["sharp"] and sweep.record.walls[2, 0]["sharp"]


def test_near_walls_are_waited_for_but_not_forever():
    asked = lambda far, spent, waiting=True: wanted(far, spent, 150, 300, 100, waiting)
    assert asked(50, 140) and not asked(50, LONGEST + 1)
    assert asked(400, 50) and not asked(400, 50, False) and not asked(200, 120)
    assert wanted(50, 10**6, 150, 300, 0, False)
