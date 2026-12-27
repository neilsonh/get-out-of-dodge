import numpy as np
import shapely

from sections import cost, divided, roofline, shape, shaped, unpacked

AXES = np.array([1.0, 0.0]), np.array([0.0, 1.0])


def grid(wide, long):
    x, z = np.meshgrid(np.arange(0.25, wide, 0.5), np.arange(0.25, long, 0.5))
    return np.column_stack([x.ravel(), z.ravel()])


def building(points, height=5, gable=None, ridge=None):
    return {"points": points, "floor": 100, "height": height, "ridge": ridge, "gable": gable, "tops": []}


def test_a_pitched_roof_is_measured():
    spots = grid(12, 20)
    high = 9 - 0.65 * np.abs(spots[:, 0] - 6)
    miss, found = divided(spots, high, AXES)
    assert len(found) == 1
    assert miss < 0.15
    assert abs(found[0][1].level - 9) < 0.3
    assert abs(found[0][1].middle - 6) < 0.6


def test_a_low_wing_becomes_its_own_part():
    spots = grid(12, 30)
    high = np.where(spots[:, 1] < 18, 9 - 0.65 * np.abs(spots[:, 0] - 6), 3)
    outline = shapely.box(0, 0, 12, 30)
    sections = shaped(spots, high, outline, AXES, len(spots))
    low, tall = sorted(sections, key=lambda section: section[1].level)
    assert low[1].slope == 0 and abs(low[0].area - 144) < 15
    assert tall[1].slope > 0


def test_a_flat_box_stays_as_drawn():
    spots = grid(12, 20)
    assert shaped(spots, np.full(len(spots), 5.0), shapely.box(0, 0, 12, 20), AXES, len(spots)) is None


def test_a_mostly_hidden_roof_is_left_alone():
    spots = grid(12, 20)
    high = 9 - 0.65 * np.abs(spots[:, 0] - 6)
    assert shaped(spots[:100], high[:100], shapely.box(0, 0, 12, 20), AXES, len(spots)) is None


def test_a_guessed_tent_over_a_flat_roof_is_flattened():
    points = [[0, 0], [12, 0], [12, 20], [0, 20]]
    house = building(points, 3.7, points, 4.8)
    spots = grid(12, 20)
    high = np.full(len(spots), 3.8)
    sections = shaped(spots, high, shapely.Polygon(points), AXES, len(spots), np.full(len(spots), 4.3))
    shape(house, sections)
    assert house["gable"] is None and house["tops"] == [] and abs(house["height"] - 3.8) < 0.1
    assert house["drawn"] == {"height": 3.7, "ridge": 4.8, "gable": points}


def test_a_good_guess_is_kept():
    spots = grid(12, 20)
    high = 9 - 0.65 * np.abs(spots[:, 0] - 6)
    assert shaped(spots, high, shapely.box(0, 0, 12, 20), AXES, len(spots), high) is None


def test_the_wall_line_follows_the_measured_roof():
    points = [[0, 0], [12, 0], [12, 20], [0, 20]]
    hall = building(points)
    spots = grid(12, 20)
    shape(hall, shaped(spots, 9 - 0.65 * np.abs(spots[:, 0] - 6), shapely.Polygon(points), AXES, len(spots)))
    line = np.array(roofline(hall, points[0], points[1]))
    assert abs(line[:, 1].max() - 109) < 0.4
    assert line[0][1] < 106 and line[-1][1] < 106
    side = np.array(roofline(hall, points[1], points[2]))
    assert np.ptp(side[:, 1]) < 0.1


def test_cost_shrugs_off_a_chimney():
    high = np.full(100, 5.0)
    high[0] = 50
    assert cost(high, 5.0) < 0.03
    assert unpacked({"level": 5, "slope": 0, "down": [1, 0], "middle": 0}).at([[3, 3]])[0] == 5
