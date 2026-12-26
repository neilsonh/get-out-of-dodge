import numpy as np
import pytest
from scipy.spatial.transform import Rotation

from camera import Camera, combine, flatten, level_rotation, offset, shift, upright
from photos import disagrees, framed, guesswork
from walls import score

START, END, BOTTOM, TOP = (0, 10), (12, 10), 0, 6
WALL = {"start": START, "end": END, "length": 12, "out": (0, -1)}


def paint(across, up):
    return np.stack(
        [
            np.where((across * 6).astype(int) % 2 == 0, 210, 60),
            np.where((up * 3).astype(int) % 2 == 0, 180, 40),
            across * 200,
        ],
        axis=-1,
    )


def photograph(camera, width, height):
    columns, rows = np.meshgrid(np.arange(width) + 0.5, np.arange(height) + 0.5)
    if camera.kind == "spherical":
        lon = (columns - width / 2) / width * 2 * np.pi
        lat = (rows - height / 2) / width * 2 * np.pi
        rays = np.stack(
            [np.sin(lon) * np.cos(lat), np.sin(lat), np.cos(lon) * np.cos(lat)], -1
        )
    else:
        focal = camera.lens[0] * max(width, height)
        rays = np.stack(
            [
                (columns - width / 2) / focal,
                (rows - height / 2) / focal,
                np.ones_like(columns),
            ],
            -1,
        )
    world = rays @ camera.turn
    reach = (START[1] - camera.position[1]) / np.where(
        world[..., 1] > 1e-6, world[..., 1], np.nan
    )
    x = camera.position[0] + reach * world[..., 0]
    z = camera.position[2] + reach * world[..., 2]
    hit = (x > 0) & (x < 12) & (z > BOTTOM) & (z < TOP)
    across = np.where(hit, x / 12, 0)
    up = np.where(hit, z / TOP, 0)
    return np.where(hit[..., None], paint(across, up), 128).astype("f4")


def expected(density):
    across, down = np.meshgrid(
        (np.arange(12 * density) + 0.5) / (12 * density),
        (np.arange(6 * density) + 0.5) / (6 * density),
    )
    return paint(across, 1 - down)


@pytest.mark.parametrize("compass", [0, 90, 180, 300])
def test_flattens_360_photo_facing_any_way(compass):
    camera = Camera((5, 1, 2.2), "spherical", None, compass)
    flat = flatten(photograph(camera, 2400, 1200), camera, START, END, BOTTOM, TOP, 20)
    assert np.nanmean(np.abs(flat - expected(20))) < 6


def test_flattens_ordinary_photo_with_solved_rotation():
    turn = Rotation.from_matrix(level_rotation(8)).as_rotvec().tolist()
    camera = Camera((5, -2, 2.2), "perspective", [0.5, 0, 0], 0, turn)
    flat = flatten(photograph(camera, 2000, 1500), camera, START, END, BOTTOM, TOP, 20)
    assert np.nanmean(np.abs(flat - expected(20))) < 6


def test_shifted_photo_is_lined_up():
    rng = np.random.default_rng(1)
    image = np.kron(rng.uniform(0, 255, (12, 20)), np.ones((10, 10)))
    image = np.repeat(image[..., None], 3, axis=2)
    assert offset(image, shift(image, (6, -9)), 20) == (-6, 9)


def test_car_in_one_photo_disappears():
    clean = expected(20).astype("f4")
    blocked = clean.copy()
    blocked[80:120, 60:140] = 0
    assert np.abs(combine([clean, blocked, clean.copy()], 10) - clean).mean() < 1


def test_scoring_prefers_straight_on_and_rejects_behind():
    def photo(east, north):
        return {"east": east, "north": north, "around": True, "age": 1, "quality": 0.8}

    assert score(WALL, photo(6, 1)) > score(WALL, photo(14, 1)) > 0
    assert score(WALL, photo(6, 19)) == 0


def test_ordinary_photo_must_face_the_wall():
    photo = {"east": 6, "north": 1, "around": False, "age": 1, "quality": 0.8}
    assert score(WALL, {**photo, "compass": 0}) > 0
    assert score(WALL, {**photo, "compass": 180}) == 0


def test_a_camera_recorded_upside_down_is_turned_over():
    level = level_rotation(40)
    flipped = np.diag([-1, -1, 1]) @ level
    assert np.allclose(upright(Rotation.from_matrix(flipped).as_rotvec().tolist()), level)
    assert np.allclose(upright(Rotation.from_matrix(level).as_rotvec().tolist()), level)


def test_a_camera_lying_on_its_side_is_not_trusted():
    side = np.array([[0, 1, 0], [-1, 0, 0], [0, 0, 1]]) @ level_rotation(40)
    assert upright(Rotation.from_matrix(side).as_rotvec().tolist()) is None


def pictured(**changes):
    photo = {"east": 6, "north": 1, "up": 2.2, "kind": "perspective", "lens": [0.85, 0, 0], "compass": 0, "rotation": None, "around": False, "size": (4000, 3000)}
    return framed({**WALL, "bottom": BOTTOM, "top": TOP}, {**photo, **changes})


def test_a_wall_outside_the_frame_does_not_count():
    assert pictured(north=-20) == 1
    assert pictured(north=-20, compass=50) < 0.1
    assert 0.2 < pictured(north=4) < 0.8


def test_a_roof_that_cannot_be_read_is_not_a_mismatch():
    assert disagrees(1.2)
    assert not disagrees(np.inf) and not disagrees(0.1)


def test_a_small_wall_seen_from_far_away_is_guesswork():
    small = {"start": (0, 0), "end": (5, 0), "length": 5}
    large = {"start": (0, 0), "end": (25, 0), "length": 25}
    far, near = {"east": 2, "north": 40}, {"east": 2, "north": 12}
    assert guesswork(small, far)
    assert not guesswork(small, near)
    assert not guesswork(large, far)
