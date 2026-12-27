import numpy as np
from scipy import ndimage

SPAN = 9
RISE = 15
LONG = 18
SLIM = 5
REACH = 1


def sizes(rows, columns):
    spots = np.column_stack([rows, columns]).astype(float)
    spots -= spots.mean(axis=0)
    _, _, ways = np.linalg.svd(spots, full_matrices=False)
    long, wide = np.ptp(spots @ ways.T, axis=0) + 1
    return long, len(rows) / long


def without_cranes(height, cell=0.5):
    known = np.where(np.isfinite(height), height, 0)
    thin = known - ndimage.grey_opening(known, SPAN) > RISE
    marks, _ = ndimage.label(thin, np.ones((3, 3)))
    crane = np.zeros(thin.shape, bool)
    for number, place in enumerate(ndimage.find_objects(marks), 1):
        if max(side.stop - side.start for side in place) * cell < LONG / 2:
            continue
        part = marks[place] == number
        long, wide = sizes(*np.nonzero(part))
        if long * cell >= LONG and wide * cell <= SLIM and long >= SLIM * wide:
            crane[place] |= part
    if not crane.any():
        return height
    crane = ndimage.binary_dilation(crane, np.ones((3, 3)), iterations=REACH)
    return np.where(crane, np.nan, height)
