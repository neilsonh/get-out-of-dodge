import numpy as np
import rasterio
from scipy.ndimage import grey_opening

from finder import SKY
from seen import NOTHING

GROUND, SCAN = "elevation.tif", "height.npy"
SPAN = 8
SIDE = 2 * SPAN + 1
STEPS = np.array([(east, north) for east in range(-SPAN, SPAN + 1) for north in range(-SPAN, SPAN + 1)], "f4")
CELL = 0.5
THIN = 3
AWAY = np.r_[np.arange(2.5, 20, 0.5), np.arange(20, 50, 1), np.arange(50, 121, 2.5)].astype("f4")
AROUND = np.radians(np.arange(0, 360, 1.0))
TICK = 0.5
LOW, HIGH = -4, 64
UP = np.radians(np.arange(LOW, HIGH, TICK))
RISES = np.array([-0.5, 0, 0.5], "f4")
TALLER = 0.3
CUT = 6
KNOWN = 0.6
LEAST = 30
DISTANT = 1000


def land_of(raw):
    with rasterio.open(raw / GROUND) as source:
        ground = source.read(1).astype("f4").repeat(2, 0).repeat(2, 1)
    tall = np.nan_to_num(np.load(raw / SCAN).astype("f4"), nan=0)
    return ground + np.maximum(grey_opening(tall, THIN), 0)


def outlook(land, photo, ways=AROUND):
    side = land.shape[0]
    across, up = photo["east"] / CELL + side / 2, side / 2 - photo["north"] / CELL
    columns = np.clip((across + (STEPS[:, 0, None, None] + AWAY * np.sin(ways)[:, None]) / CELL).astype(int), 0, side - 1)
    rows = np.clip((up - (STEPS[:, 1, None, None] + AWAY * np.cos(ways)[:, None]) / CELL).astype(int), 0, side - 1)
    above = land[rows, columns] - photo["up"]
    return np.stack([np.arctan(((above - rise) / AWAY).max(axis=2)) for rise in RISES])


def misfit(seen, photo):
    level, high = np.cos(UP)[:, None], np.sin(UP)[:, None]
    far = np.stack([level * np.sin(AROUND), level * np.cos(AROUND), np.repeat(high, len(AROUND), 1)], axis=-1).reshape(-1, 3) * DISTANT
    kinds = seen.at(*seen.project(far + (photo["east"], photo["north"], photo["up"]))).reshape(len(UP), len(AROUND))
    known = kinds != NOTHING
    sky, solid = kinds == SKY, known & (kinds != SKY)
    start = np.zeros((1, len(AROUND)))
    wrong = np.r_[start, sky.cumsum(axis=0)] + solid.sum(axis=0) - np.r_[start, solid.cumsum(axis=0)]
    return np.minimum(wrong * TICK, CUT).astype("f4"), (known.mean(axis=0) > KNOWN) & sky.any(axis=0) & solid.any(axis=0)


def skyline(land, seen, photo):
    wrong, usable = misfit(seen, photo)
    if usable.sum() < LEAST:
        return None
    spots = np.clip(np.round((np.degrees(outlook(land, photo, AROUND[usable])) - LOW) / TICK).astype(int), 0, len(UP))
    costs = wrong[:, usable][spots, np.arange(int(usable.sum()))].mean(axis=2) + TALLER * np.abs(RISES)[:, None]
    return costs.min(axis=0) * float(usable.mean())
