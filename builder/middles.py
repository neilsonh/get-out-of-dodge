import numpy as np


def middles(heights, least=1):
    around = np.lib.stride_tricks.sliding_window_view(np.pad(heights, 1, mode="edge").astype("f8"), (3, 3)).reshape(-1, 9)
    ordered, known = np.sort(around, axis=1), 9 - np.isnan(around).sum(axis=1)
    rows = np.arange(len(ordered))
    middle = (ordered[rows, np.maximum(known - 1, 0) // 2] + ordered[rows, np.minimum(known // 2, 8)]) / 2
    return np.where(known >= least, middle, np.nan).reshape(heights.shape).astype(heights.dtype)
