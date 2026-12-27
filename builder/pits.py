import heapq

import numpy as np
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve

CELL = 2
SHALLOW = 0.3
SUNK = 2
DEEP = 5
WIDE = 10
LARGEST = 40000
STEEP = 0.5
TOUCHING = 15
NEARBY = 50
SURROUNDED = 0.9
THROUGH = 15
SHARE = 0.1
CLIFF = 12
MARGIN = 2
SHELF = 0.5
ROUNDS = 4


def flooded(ground):
    high, wide = ground.shape
    levels = ground.astype(float).tolist()
    seen = np.zeros(ground.shape, bool)
    seen[[0, -1]] = seen[:, [0, -1]] = True
    queue = [(levels[row][column], row, column) for row, column in np.argwhere(seen).tolist()]
    heapq.heapify(queue)
    seen = seen.tolist()
    while queue:
        level, row, column = heapq.heappop(queue)
        for r, c in ((row + 1, column), (row - 1, column), (row, column + 1), (row, column - 1)):
            if 0 <= r < high and 0 <= c < wide and not seen[r][c]:
                seen[r][c] = True
                levels[r][c] = max(level, levels[r][c])
                heapq.heappush(queue, (levels[r][c], r, c))
    return np.array(levels) - ground


def slope(ground, cell):
    return np.hypot(*np.gradient(ground.astype(float), cell))


def drawn(shapes, form, cell):
    shapes = [shape for shape in shapes if not shape.is_empty]
    if not shapes:
        return np.zeros(form, bool)
    half = form[0] * cell / 2
    return rasterize(shapes, form, transform=from_origin(-half, half, cell, cell), all_touched=True).astype(bool)


def steep_sided(pit, steepness):
    edge = ndimage.binary_dilation(pit, iterations=2) & ~ndimage.binary_erosion(pit, iterations=1)
    return np.median(steepness[edge]) >= STEEP


def surrounded(pit, near_built, near_town):
    edge = ndimage.binary_dilation(pit, iterations=2) & ~pit
    return near_built[pit].any() and near_town[edge].mean() >= SURROUNDED


def within(area, reach, cell):
    return ndimage.distance_transform_edt(~area) * cell <= reach if area.any() else area


def grown(pit, steepness, cell):
    reach = within(pit, CLIFF, cell)
    walls = ndimage.binary_propagation(pit, mask=pit | (reach & (steepness > STEEP)))
    return ndimage.binary_fill_holes(ndimage.binary_dilation(walls, iterations=MARGIN))


def bridged(ground, hole):
    rows, columns = np.nonzero(hole)
    number = np.full(ground.shape, -1)
    number[rows, columns] = np.arange(len(rows))
    here = np.arange(len(rows))
    total, count = np.zeros(len(rows)), np.zeros(len(rows))
    links = []
    for down, right in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        r, c = rows + down, columns + right
        inside = (r >= 0) & (r < ground.shape[0]) & (c >= 0) & (c < ground.shape[1])
        count += inside
        r, c, spot = r[inside], c[inside], here[inside]
        other = number[r, c]
        links.append((spot[other >= 0], other[other >= 0]))
        np.add.at(total, spot[other < 0], ground[r, c][other < 0])
    first, second = (np.concatenate(part) for part in zip(*links))
    size = len(rows)
    matrix = coo_matrix(
        (np.concatenate([count, -np.ones(len(first))]), (np.concatenate([here, first]), np.concatenate([here, second]))),
        (size, size),
    ).tocsr()
    result = ground.astype(float).copy()
    result[rows, columns] = spsolve(matrix, total)
    return result


def excavations(ground, buildings, streets, ways, natural, cell=CELL):
    depth = flooded(ground)
    groups, _ = ndimage.label(depth > SHALLOW)
    deepest = ndimage.maximum(depth, groups, np.arange(groups.max() + 1))
    candidates = [number for number in np.nonzero(deepest >= DEEP)[0] if number]
    if not candidates:
        return []
    steepness = slope(ground, cell)
    built = drawn(buildings, ground.shape, cell)
    near_built = within(built, TOUCHING, cell)
    near_town = within(built | drawn(streets, ground.shape, cell), NEARBY, cell)
    travelled = drawn(ways, ground.shape, cell)
    real = drawn([shape for shape in natural if shape.area], ground.shape, cell)
    flowing = drawn([shape for shape in natural if not shape.area], ground.shape, cell)
    found = []
    for number in candidates:
        pit = groups == number
        if pit.sum() * cell**2 > LARGEST:
            continue
        width = ndimage.distance_transform_edt(np.pad(pit, 1)).max() * cell
        if width < WIDE or not steep_sided(pit, steepness) or not surrounded(pit, near_built, near_town):
            continue
        sunk = pit & (depth > SUNK)
        if max((travelled & sunk).sum(), (flowing & pit).sum()) * cell >= THROUGH or real[pit].mean() >= SHARE:
            continue
        found.append(pit)
    return found


def closed(ground, pit, cell=CELL):
    hole = grown(pit, slope(ground, cell), cell)
    result = bridged(ground, hole)
    for _ in range(ROUNDS):
        groups, _ = ndimage.label(flooded(result) > SHELF)
        beside = np.setdiff1d(np.unique(groups[ndimage.binary_dilation(hole, iterations=2)]), [0])
        cut_off = np.isin(groups, beside)
        if not cut_off.any() or (hole | cut_off).sum() * cell**2 > 2 * LARGEST:
            break
        hole |= grown(cut_off, slope(result, cell), cell)
        result = bridged(ground, hole)
    return hole


def without_pits(ground, buildings, streets, ways, natural):
    step = CELL
    coarse = ground[::step, ::step]
    pits = excavations(coarse, buildings, streets, ways, natural)
    result = ground
    for pit in pits:
        hole = np.kron(closed(coarse, pit), np.ones((step, step), bool))[: ground.shape[0], : ground.shape[1]]
        result = bridged(result, hole)
    return result.astype(ground.dtype)
