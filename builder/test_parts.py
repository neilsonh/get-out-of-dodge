import numpy as np
import shapely

from parts import assemble, belongs

BLOCK = shapely.box(0, 0, 60, 30)
TOWER = shapely.box(0, 10, 10, 20)


def part(shape, height=None, base=None, floors=None, roof=None, rise=None, facing=None):
    return shape, height, base, floors, roof, rise, facing


def test_towers_stand_on_a_lower_body():
    body, tops = assemble(BLOCK, [part(BLOCK, 19), part(TOWER, 110)], 110)
    assert body == 19
    assert [(base, wall, shell) for _, base, wall, shell in tops] == [(19, 110, None)]


def test_a_steep_spire_ends_at_its_mapped_height():
    _, tops = assemble(BLOCK, [part(BLOCK, 32), part(TOWER, 60, roof="pyramidal")], 32)
    _, base, wall, (points, heights, faces, edge) = tops[0]
    assert base == 32 and 40 < wall < 50
    assert heights.max() == 60 and (heights[:edge] == wall).all()
    assert faces.max() < len(points)


def test_a_gabled_part_has_its_ridge_along_the_long_side():
    body, tops = assemble(BLOCK, [part(BLOCK, 20, roof="gabled", rise=6)], 20)
    points, heights, _, edge = tops[0][3]
    assert body == 14
    assert np.isclose(heights[np.isclose(points[:, 1], 15)], 20).all()
    assert np.isclose(heights[:edge].min(), 14) and np.isclose(heights[:edge].max(), 20)


def test_a_sloped_part_falls_toward_the_way_it_faces():
    _, tops = assemble(BLOCK, [part(BLOCK, 10, roof="skillion", rise=4, facing=90)], 10)
    points, heights, _, _ = tops[0][3]
    assert np.isclose(heights[np.isclose(points[:, 0], 60)], 6).all()
    assert np.isclose(heights[np.isclose(points[:, 0], 0)], 10).all()


def test_a_dome_rises_from_low_walls():
    body, tops = assemble(BLOCK, [part(BLOCK, 24, roof="dome", rise=25)], 24)
    assert body == 3 and tops[0][3][1].max() == 24


def test_a_measured_height_is_trusted_for_the_body():
    body, tops = assemble(BLOCK, [part(BLOCK, 19), part(TOWER, 60)], 60, 23)
    assert body == 23 and len(tops) == 1


def test_parts_that_cover_little_leave_the_building_as_mapped():
    assert assemble(BLOCK, [part(TOWER, 12)], 15) == (15, [])
    assert assemble(BLOCK, [], None) == (None, [])


def test_floors_stand_in_for_a_missing_height():
    body, tops = assemble(BLOCK, [part(BLOCK, floors=2), part(TOWER, floors=10)], None)
    assert body == 7 and tops[0][2] == 35


def test_a_detached_wing_does_not_own_the_parts():
    assert belongs(BLOCK, [part(TOWER, 60)])
    assert not belongs(shapely.box(100, 0, 120, 20), [part(TOWER, 60)])
