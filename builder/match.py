import argparse
import json
import warnings
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.cluster.vq import kmeans2
from scipy.ndimage import binary_opening, find_objects, gaussian_filter, gaussian_filter1d, label, uniform_filter, median_filter

ROOT = Path(__file__).parent.parent
DENSITY = 40
SHOP = 3.05
LEAST_BAY = 3.6
PAINT = 4
ZONES = 3
DARK = 38
APART = 14
SHEET = 2048


def to_lab(pixels):
    value = np.asarray(pixels, "float32") / 255
    linear = np.where(value <= 0.04045, value / 12.92, ((value + 0.055) / 1.055) ** 2.4)
    matrix = np.array(
        [[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]]
    )
    xyz = linear @ matrix.T / np.array([0.9505, 1.0, 1.089])
    root = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    x, y, z = np.moveaxis(root, -1, 0)
    return np.stack([116 * y - 16, 500 * (x - y), 200 * (y - z)], axis=-1)


def clear_haze(image, solid):
    if solid.sum() < 100:
        return image
    seen = image[solid].astype("float32")
    dark = min(np.percentile(seen.min(axis=1), 2), 60)
    bright = np.percentile((seen - dark).mean(axis=1), 93)
    gain = np.clip(205 / max(bright, 1), 0.85, 2.6)
    return np.clip((image - dark) * gain, 0, 236).astype("uint8")


def brick_like(lab):
    light, red, yellow = np.moveaxis(np.asarray(lab), -1, 0)
    hue = np.degrees(np.arctan2(yellow, red))
    return (red > 6) & (np.hypot(red, yellow) > 13) & (hue > -5) & (hue < 71) & (light < 84)


def leafy(lab):
    blue = ((lab[..., 2] < -14) & (lab[..., 0] > 25)) | ((lab[..., 1] < -7) & (lab[..., 2] < 4) & (lab[..., 0] > 45))
    return ((lab[..., 1] < -5) & (lab[..., 2] > 9)) | blue


def sky_like(lab):
    return lab[0] > 25 and lab[1] < 8 and (lab[2] < -13 or (lab[0] > 40 and lab[1] < -7 and lab[2] < 4))


def pick_wall(pixels):
    lab = to_lab(pixels)
    green = leafy(lab)
    if green.mean() > 0.6:
        return None
    pixels, lab = pixels[~green], lab[~green]
    lit = lab[:, 0] > 24
    if lit.sum() < 100:
        return biggest(pixels)
    pixels, lab = pixels[lit], lab[lit]
    bricks = brick_like(lab)
    if bricks.mean() > 0.2:
        return bricks.mean(), np.median(pixels[bricks], axis=0), np.median(lab[bricks], axis=0)
    return biggest(pixels)


def to_hex(color):
    return "#%02x%02x%02x" % tuple(int(np.clip(v, 0, 255)) for v in color)


def main_colors(pixels, count=4):
    if len(pixels) < 50:
        return []
    sample = pixels[:: max(1, len(pixels) // 4000)].astype("float64")
    lab = to_lab(sample).astype("float64")
    _, group = kmeans2(lab, count, seed=3, minit="++")
    found = []
    for index in range(count):
        mine = group == index
        if mine.any():
            found.append((mine.mean(), np.median(sample[mine], axis=0), np.median(lab[mine], axis=0)))
    return sorted(found, key=lambda item: -item[0])


def biggest(pixels, darkest=28):
    colors = main_colors(pixels)
    bright = [item for item in colors if item[2][0] > darkest]
    return (bright or colors or [None])[0]


def rhythm(profile, shortest, longest):
    wave = profile - gaussian_filter1d(profile, longest)
    power = (wave**2).sum()
    if power < 1e-6 or len(wave) < longest * 2:
        return 0, 0
    echo = np.correlate(wave, wave, "full")[len(wave) - 1 :] / power
    best = shortest + int(np.argmax(echo[shortest : longest + 1]))
    dip = echo[1:best].min() if best > 1 else 0
    return best, echo[best] - max(dip, 0) if dip < 0.1 else 0


def split(columns, least):
    count = len(columns)
    best, where = 0, None
    for cut in range(least, count - least + 1):
        gap = np.linalg.norm(np.median(columns[:cut], axis=0) - np.median(columns[cut:], axis=0))
        if gap > best:
            best, where = gap, cut
    if where is None or best < 20:
        return [count]
    left = split(columns[:where], least)
    return left + [where + edge for edge in split(columns[where:], least)]


def material(color, texture):
    if brick_like(color):
        return "brick"
    return "wood" if texture > 0.2 else "stucco"


class Wall:
    def __init__(self, path, margin, bottom=0, shape=None):
        pixels = np.asarray(Image.open(path).convert("RGBA"))
        self.solid = pixels[..., 3] > 128
        seen = pixels[..., :3][self.solid]
        self.contrast = float(np.ptp(np.percentile(seen, [2, 97]))) if len(seen) > 100 else 0
        self.high, self.wide = self.solid.shape
        self.eave = self.high / DENSITY - margin
        face = self.solid.copy()
        face[: round((margin + 0.4) * DENSITY)] = False
        face[self.high - round(1.6 * DENSITY) :] = False
        self.image = clear_haze(pixels[..., :3], face)
        full = np.flatnonzero(self.solid.mean(axis=1) > 0.72)
        self.height = (self.high - full[0]) / DENSITY if len(full) else self.eave

        self.covers = []
        self.followed = bool(shape)
        if shape:
            self.follow(shape, bottom)

    def follow(self, shape, bottom):
        spots = (np.arange(self.wide) + 0.5) / DENSITY
        line = np.array(shape["outline"])
        sky = np.interp(spots, line[:, 0], line[:, 1] - bottom)
        up = (self.high - np.arange(self.high) - 0.5) / DENSITY
        self.solid &= up[:, None] < sky[None] - 0.2
        self.height = float(np.median(sky))
        self.covers = [
            {**cover, "top": cover["top"] - bottom, "low": cover["low"] - bottom}
            for cover in shape["covers"]
        ]

    def above(self, left, right):
        left, right = left / DENSITY, (self.wide if right is None else right) / DENSITY
        tops = [
            cover["top"]
            for cover in self.covers
            if cover["from"] < right - 0.5 and cover["to"] > left + 0.5 and cover["top"] < SHOP + 2.4
        ]
        return max(tops, default=3.4) + 0.3

    def zone(self, low, high, left=0, right=None):
        rows = slice(max(0, self.high - round(high * DENSITY)), max(1, self.high - round(low * DENSITY)))
        columns = slice(left, right)
        return self.image[rows, columns], self.solid[rows, columns]

    def band(self, left=0, right=None):
        top = self.height
        if self.covers or self.followed:
            low = min(self.above(left, right), top - 0.7)
            return self.zone(low, self.high / DENSITY, left, right)
        return self.zone(3.9 if top > 5 else top - 1.1, top - 0.15, left, right)


def find_cover(wall, left, right, color):
    zone = (2.8, 3.9)
    if wall.followed:
        real = [
            cover
            for cover in wall.covers
            if min(cover["to"], right / DENSITY) - max(cover["from"], left / DENSITY) > 0.8
            and cover["top"] < SHOP + 2.4
        ]
        if not real:
            return None, None, None
        cover = max(real, key=lambda item: item["reach"])
        zone = (cover["low"] + 0.1, max(cover["top"] - 0.1, cover["low"] + 0.5))
    pixels, solid = wall.zone(*zone, left, right)
    colors = main_colors(pixels[solid], 4)
    if not colors:
        return None, None, None
    shadow = sum(item[0] for item in colors if item[2][0] <= 24)
    lit = [item for item in colors if item[2][0] > 24]
    other = [item for item in lit if np.linalg.norm(item[2] - color) >= 14]
    if wall.followed and lit:
        other = lit
    share, tone, lab = other[0] if other else (0, color, color)
    lines = to_lab(pixels)[..., 0].mean(axis=0)
    period, strength = rhythm(lines, 5, 26)
    if strength > 0.45 and np.std(lines - gaussian_filter1d(lines, 20)) > 5:
        order = np.argsort(lines)
        third = max(1, len(order) // 3)
        dark = np.median(pixels[:, order[:third]].reshape(-1, 3), axis=0)
        light = np.median(pixels[:, order[-third:]].reshape(-1, 3), axis=0)
        return "awning", to_hex(dark), to_hex(light)
    if share < 0.28:
        return ("flat", None, None) if shadow > 0.3 else (None, None, None)
    chroma = np.hypot(lab[1], lab[2])
    kind = "awning" if chroma > 11 or lab[0] < 42 else "metal"
    return kind, to_hex(tone), None


def find_windows(wall, color):
    if wall.eave < 6.8:
        return []
    pixels, solid = wall.zone(4.0, wall.height - 0.45)
    dark = (to_lab(pixels)[..., 0] < color[0] - 13) & solid
    if not dark.size:
        return []
    regions, _ = label(binary_opening(dark, np.ones((9, 9))))
    spots = []
    for rows, columns in find_objects(regions):
        tall = (rows.stop - rows.start) / DENSITY
        across = (columns.stop - columns.start) / DENSITY
        if 0.8 < tall < 2.9 and 0.4 < across < 1.9:
            spots.append((columns.start + columns.stop) / 2)
    return spots


def read_front(wall):
    pixels, solid = wall.band()
    base = pick_wall(pixels[solid])
    if base is None or sky_like(base[2]):
        return None
    lab = to_lab(pixels)
    lab[~solid] = np.nan
    step = DENSITY // 2
    bins = wall.wide // step
    with np.errstate(all="ignore"):
        columns = np.array(
            [np.nanmedian(lab[:, i * step : (i + 1) * step].reshape(-1, 3), axis=0) for i in range(bins)]
        )
    columns = np.nan_to_num(columns, nan=0.0)
    least = round(LEAST_BAY * 2)
    edges = split(columns, least) if bins >= least * 2 else [bins]
    rows = lab[..., 0]
    line = np.nan_to_num(np.nanmedian(rows, axis=1), nan=0.0) if rows.size else np.zeros(1)
    _, texture = rhythm(line, 4, 9)
    bays, start = [], 0
    for edge in edges:
        left, right = start * step, wall.wide if edge == bins else edge * step
        part, seen = wall.band(left, right)
        tone = pick_wall(part[seen]) or base
        if sky_like(tone[2]):
            tone = base
        kind, color, stripe = find_cover(wall, left, right, tone[2])
        low, ok = wall.zone(0.5, 2.6, left, right)
        front = biggest(low[ok], 36)
        bay = {
            "share": round((right - left) / wall.wide, 3),
            "cover": kind,
            "color": color,
            "stripe": stripe,
            "front": to_hex(front[1]) if front else "#5a5048",
        }
        if len(edges) > 1:
            bay |= {"wall": to_hex(tone[1]), "finish": material(tone[2], texture)}
        bays.append(bay)
        start = edge
    return {
        "wall": to_hex(base[1]),
        "material": material(base[2], texture),
        "bays": bays,
        "upper": ["rect"] * min(len(find_windows(wall, base[2])), int(wall.wide / DENSITY / 1.3)),
        "texture": round(float(texture), 2),
    }


def paint_of(wall):
    block = DENSITY // PAINT
    rows, columns = wall.high // block, wall.wide // block
    if not rows or not columns:
        return None
    image = wall.image[wall.high - rows * block :, : columns * block].astype("float32")
    solid = wall.solid[wall.high - rows * block :, : columns * block]
    lab = to_lab(image)
    good = (solid & ~leafy(lab)).reshape(rows, block, columns, block)
    cells = image.reshape(rows, block, columns, block, 3)
    count = good.sum(axis=(1, 3))
    with np.errstate(all="ignore"):
        mean = (cells * good[..., None]).sum(axis=(1, 3)) / count[..., None]
    mean[count < block * block * 0.4] = np.nan
    return mean.astype("float32")


def read_view(job):
    path, margin, bottom, shape = job
    wall = Wall(path, margin, bottom, shape)
    if wall.zone(0.3, min(4, wall.eave - 1))[1].mean() < 0.93:
        return None
    front = read_front(wall)
    return (wall.contrast, front, paint_of(wall)) if front else None


def blend(paints, base, shape, bottom):
    paints = [paint for paint in paints if paint is not None]
    if not paints:
        return None
    rows = min(len(paint) for paint in paints)
    columns = min(paint.shape[1] for paint in paints)
    with np.errstate(all="ignore"), warnings.catch_warnings():
        warnings.simplefilter("ignore")
        paint = np.nanmedian(np.stack([p[len(p) - rows :, :columns] for p in paints]), axis=0)
    for cover in shape["covers"] if shape else []:
        top = cover["top"] - bottom
        if top > SHOP + 2.4:
            continue
        clear = rows - int((top + 0.5) * PAINT)
        left, right = int(cover["from"] * PAINT), int(np.ceil(cover["to"] * PAINT))
        if clear - 2 < 0:
            continue
        with np.errstate(all="ignore"), warnings.catch_warnings():
            warnings.simplefilter("ignore")
            above = np.nanmedian(paint[max(0, clear - 3) : clear, left:right], axis=0)
        paint[clear:, left:right] = above
    missing = ~np.isfinite(paint).all(axis=2)
    paint[missing] = base
    return zones(paint, ~missing)


def bands(grid, base, share):
    count = grid.shape[1]
    line = np.full(count, base)
    for index in range(count):
        values, votes = np.unique(grid[:, index], return_counts=True)
        if votes.max() / votes.sum() >= share:
            line[index] = values[np.argmax(votes)]
    return median_filter(line, 3, mode="nearest")


def zones(paint, known):
    rows, columns = paint.shape[:2]
    cells = paint.reshape(-1, 3).astype("float64")
    lab = to_lab(cells).astype("float64")
    seen = known.ravel() & (lab[:, 0] > DARK)
    if seen.sum() < max(ZONES * 8, 0.3 * len(cells)):
        seen = known.ravel()
    if seen.sum() < ZONES * 8:
        return np.clip(paint, 0, 255).astype("uint8")
    _, group = kmeans2(lab[seen], ZONES, seed=5, minit="++")
    share = np.array([(group == index).mean() for index in range(ZONES)])
    centers = np.array([np.median(lab[seen][group == index], axis=0) if share[index] else np.zeros(3) for index in range(ZONES)])
    base = int(np.argmax(share))
    keep = [index for index in range(ZONES) if share[index] >= 0.12 and np.linalg.norm(centers[index] - centers[base]) >= APART] + [base]
    nearest = np.argmin(np.linalg.norm(lab[:, None, :] - centers[keep][None], axis=2), axis=1)
    grid = np.array(keep)[nearest].reshape(rows, columns)
    grid[~seen.reshape(rows, columns)] = base
    upright = bands(grid, base, 0.6)
    level = bands(grid.T, base, 0.75)
    final = np.repeat(upright[None, :], rows, axis=0)
    final[level != base] = level[level != base][:, None]
    colors = np.array([np.median(cells[seen & (grid.ravel() == index)], axis=0) if (seen & (grid.ravel() == index)).any() else np.zeros(3) for index in range(ZONES)])
    soft = gaussian_filter(colors[final], (0.4, 0.4, 0))
    return np.clip(soft, 0, 255).astype("uint8")


def pack(paints):
    order = sorted(paints, key=lambda key: -paints[key].shape[0])
    x, y, tall, spots = 6, 0, 0, {}
    for key in order:
        rows, columns = paints[key].shape[:2]
        if x + columns + 2 > SHEET:
            x, y, tall = 0, y + tall, 0
        spots[key] = (x + 1, y + 1)
        x, tall = x + columns + 2, max(tall, rows + 2)
    sheet = np.full((y + tall, SHEET, 3), 255, "uint8")
    for key, (left, top) in spots.items():
        paint = paints[key]
        rows, columns = paint.shape[:2]
        sheet[top - 1 : top + rows + 1, left - 1 : left + columns + 1] = np.pad(paint, ((1, 1), (1, 1), (0, 0)), "edge")
    sheet[:4, :4] = 255
    return sheet, spots


def from_hex(color):
    return np.array([int(color[i : i + 2], 16) for i in (1, 3, 5)], "float32")


def middle(colors, weights):
    lab = to_lab(np.array([from_hex(color) for color in colors]))
    gaps = np.linalg.norm(lab[:, None] - lab[None], axis=2)
    return colors[int(np.argmin(gaps @ weights))]


def agree(views):
    views = sorted(views, key=lambda view: -view[0])
    weights = np.array([view[0] ** 2 for view in views]) + 1
    weights /= weights.sum()
    fronts = [view[1] for view in views]
    votes = {}
    for weight, front in zip(weights, fronts):
        votes[front["material"]] = votes.get(front["material"], 0) + weight
    kind = "brick" if votes.get("brick", 0) > 0.34 else max(votes, key=votes.get)
    same = [i for i, front in enumerate(fronts) if front["material"] == kind]
    wall = middle([fronts[i]["wall"] for i in same], weights[same])
    counts = {}
    for weight, front in zip(weights, fronts):
        counts[len(front["bays"])] = counts.get(len(front["bays"]), 0) + weight
    usual = max(counts, key=counts.get)
    alike = [i for i, front in enumerate(fronts) if len(front["bays"]) == usual]
    bays = []
    for index in range(usual):
        options = [fronts[i]["bays"][index] for i in alike]
        shares = weights[alike] / weights[alike].sum()
        covered = [k for k, bay in enumerate(options) if bay["cover"]]
        bay = {**options[0], "cover": None, "color": None, "stripe": None}
        if shares[covered].sum() > 0.45:
            striped = [k for k in covered if options[k]["stripe"]]
            group = striped if shares[striped].sum() > shares[covered].sum() * 0.4 else covered
            group = [k for k in group if options[k]["color"]] or group
            named = [options[k]["color"] or options[k]["front"] for k in group]
            tone = middle(named, shares[group])
            chosen = options[group[named.index(tone)]]
            bay |= {"cover": chosen["cover"], "color": tone, "stripe": chosen["stripe"]}
        bay["front"] = middle([option["front"] for option in options], shares)
        if "wall" in bay:
            bay["wall"] = middle([option["wall"] for option in options], shares)
            bay["finish"] = "brick" if brick_like(to_lab(from_hex(bay["wall"]))) else kind
        bays.append(bay)
    windows = int(round(float(np.quantile([len(front["upper"]) for front in fronts], 0.7))))
    return {"wall": wall, "material": kind, "bays": bays, "upper": ["rect"] * (windows if windows > 1 else 0)}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    args = parser.parse_args()
    town = ROOT / "towns" / args.name
    buildings = json.loads((town / "town.json").read_text())["buildings"]
    photos = [p for p in json.loads((town / "walls" / "walls.json").read_text()) if p["length"] >= 3]
    file = town / "shapes.json"
    shapes = json.loads(file.read_text()) if file.exists() else []
    shapes = {(shape["id"], shape["edge"]): shape for shape in shapes}
    jobs = [
        (town / "walls" / f"{p['building']}-{p['edge']}-{p['view']}.webp", p["margin"], p["bottom"],
         shapes.get((buildings[p["building"]]["id"], p["edge"])))
        for p in photos
    ]
    groups = {}
    with ProcessPoolExecutor(6) as pool:
        for photo, view in zip(photos, pool.map(read_view, jobs, chunksize=16)):
            if view:
                groups.setdefault((photo["building"], photo["edge"]), []).append(view)
    found, paints, sizes = [], {}, {}
    for (building, edge), views in groups.items():
        key = (buildings[building]["id"], edge)
        front = agree(views)
        found.append({"id": key[0], "edge": edge, **front})
        floor = buildings[building]["floor"]
        paint = blend([view[2] for view in views], from_hex(front["wall"]), shapes.get(key), floor)
        if paint is not None:
            paints[key] = paint
            sizes[key] = floor
    (town / "matched.json").write_text(json.dumps(found))
    sheet, spots = pack(paints)
    Image.fromarray(sheet).save(town / "paint.png", optimize=True)
    record = [
        {
            "id": key[0],
            "edge": key[1],
            "at": [left, top, paints[key].shape[1], paints[key].shape[0]],
            "bottom": sizes[key],
            "tall": paints[key].shape[0] / PAINT,
        }
        for key, (left, top) in spots.items()
    ]
    (town / "paint.json").write_text(json.dumps({"size": [sheet.shape[1], sheet.shape[0]], "walls": record}))
    print(f"{len(found)} walls read from {len(jobs)} views")


if __name__ == "__main__":
    main()
