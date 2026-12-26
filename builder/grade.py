import numpy as np
import shapely
from scipy import ndimage

STEP = 2
SMOOTH = 2
CROSSFALL = 0.05
SHOULDER = 1.5
FADE = 4
MOST = 1.5


def sample(ground, x, y, spacing):
    half = (ground.shape[0] - 1) * spacing / 2
    return ndimage.map_coordinates(ground, [(half - y) / spacing, (x + half) / spacing], order=1, mode="nearest")


def grade(ground, spacing, roads, keep):
    side = ground.shape[0]
    half = (side - 1) * spacing / 2
    total = np.zeros(ground.shape)
    weights = np.zeros(ground.shape)
    most = np.zeros(ground.shape)
    for line, width in roads:
        if line.length < STEP:
            continue
        reach = width / 2 + SHOULDER + FADE
        left, bottom, right, top = line.bounds
        columns = np.arange(max(0, int((left - reach + half) / spacing)), min(side, int((right + reach + half) / spacing) + 2))
        rows = np.arange(max(0, int((half - top - reach) / spacing)), min(side, int((half - bottom + reach) / spacing) + 2))
        if not len(columns) or not len(rows):
            continue
        row, column = (part.ravel() for part in np.meshgrid(rows, columns, indexing="ij"))
        spots = shapely.points(column * spacing - half, half - row * spacing)
        away = shapely.distance(line, spots)
        near = away < reach
        row, column, spots, away = row[near], column[near], spots[near], away[near]
        along = np.linspace(0, line.length, max(2, round(line.length / STEP) + 1))
        middle = shapely.get_coordinates(shapely.line_interpolate_point(line, along))
        level = ndimage.gaussian_filter1d(sample(ground, middle[:, 0], middle[:, 1], spacing), SMOOTH, mode="nearest")
        center = np.interp(shapely.line_locate_point(line, spots), along, level)
        rise = ground[row, column] - center
        allowed = CROSSFALL * away
        change = np.clip(np.clip(rise, -allowed, allowed) - rise, -MOST, MOST)
        weight = np.clip((reach - away) / FADE, 0, 1)
        total[row, column] += weight**2 * change
        weights[row, column] += weight**2
        most[row, column] = np.maximum(most[row, column], weight)
    result = ground + np.divide(total, weights, out=np.zeros_like(total), where=weights > 0) * most
    return np.where(keep, ground, result).astype(ground.dtype)
