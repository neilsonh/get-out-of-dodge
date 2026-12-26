import numpy as np
import shapely
from scipy.ndimage import convolve, generic_filter
from scipy.spatial import Delaunay

CELL = 0.5
STEP = 1.25
PITCHED_SHARE = 0.45
SLOPES = (0.18, 1.8)
HIGHEST = 12
PLANAR_SHARE = 0.6
PLANAR_GAP = 0.2
STEPPED = 3.5


def sample(height, bounds, x, y):
    column = np.clip(((x - bounds.left) / CELL).astype(int), 0, height.shape[1] - 1)
    row = np.clip(((bounds.top - y) / CELL).astype(int), 0, height.shape[0] - 1)
    return height[row, column]


def grid_inside(polygon, step):
    if polygon.is_empty:
        return np.empty(0), np.empty(0)
    left, bottom, right, top = polygon.bounds
    x, y = np.meshgrid(np.arange(left, right, step), np.arange(bottom, top, step))
    x, y = x.ravel(), y.ravel()
    within = shapely.contains_xy(polygon, x, y)
    return x[within], y[within]


def window(height, bounds, polygon):
    left, bottom, right, top = polygon.buffer(2).bounds
    c0 = max(0, int((left - bounds.left) / CELL))
    c1 = int((right - bounds.left) / CELL) + 1
    r0 = max(0, int((bounds.top - top) / CELL))
    r1 = int((bounds.top - bottom) / CELL) + 1
    piece = height[r0:r1, c0:c1].astype("f4")
    piece = np.where(piece > 1.5, piece, np.nan)
    with np.errstate(all="ignore"):
        smooth = generic_filter(piece, np.nanmedian, size=3, mode="nearest")
    origin = type(bounds)(
        bounds.left + c0 * CELL, 0, 0, bounds.top - r0 * CELL
    )
    return smooth, origin


def is_planar(smooth, origin, inner):
    bumps = np.abs(smooth - convolve(smooth, np.full((5, 5), 1 / 25), mode="nearest"))
    x, y = grid_inside(inner.buffer(-0.6), CELL)
    if len(x) < 20:
        return False
    return (sample(bumps, origin, x, y) < PLANAR_GAP).mean() > PLANAR_SHARE


def is_pitched(smooth, origin, inner):
    rows, columns = np.gradient(smooth, CELL)
    x, y = grid_inside(inner, CELL)
    if len(x) < 40:
        return False
    slope = np.hypot(sample(rows, origin, x, y), sample(columns, origin, x, y))
    slope = slope[np.isfinite(slope)]
    if len(slope) < 40:
        return False
    return ((slope > SLOPES[0]) & (slope < SLOPES[1])).mean() > PITCHED_SHARE


def scanned_roof(height, bounds, polygon, eave):
    inner = polygon.buffer(-0.7)
    if inner.is_empty or inner.geom_type != "Polygon":
        return None
    smooth, origin = window(height, bounds, polygon)
    if not is_pitched(smooth, origin, inner) or not is_planar(smooth, origin, inner):
        return None
    x, y = grid_inside(inner, STEP)
    z = sample(smooth, origin, x, y)
    good = np.isfinite(z)
    x, y, z = x[good], y[good], np.clip(z[good], eave, eave + HIGHEST)
    if len(z) < 8:
        return None
    edge = shapely.segmentize(polygon, STEP * 1.6).exterior.coords[:-1]
    edge = np.asarray(edge)
    gaps = np.hypot(edge[:, :1] - x, edge[:, 1:2] - y)
    closest = np.argsort(gaps, axis=1)[:, :3]
    rim = np.median(z[closest], axis=1)
    if np.ptp(rim) > STEPPED:
        return None
    points = np.vstack([edge[:, :2], np.column_stack([x, y])])
    heights = np.concatenate([rim, z])
    faces = Delaunay(points).simplices
    centers = points[faces].mean(axis=1)
    faces = faces[shapely.contains_xy(polygon, centers[:, 0], centers[:, 1])]
    return points, heights, faces, len(edge)
