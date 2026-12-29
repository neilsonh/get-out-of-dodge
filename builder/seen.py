import numpy as np
from PIL import Image

from camera import Camera
from finder import BROAD, BUILDING, TALL

PARTS = 4
WIDE = 110
UP, DOWN = 55, 30
NOTHING = 255
SOFTER = 0.25
ALONG = np.linspace(-0.2, 1.2, 8)
PAVED, BEFORE, PACE = (0, 1), np.arange(0.3, 4, 0.12), 6


def camera_of(photo, move=(0, 0)):
    spot = photo["east"] + move[0], photo["north"] + move[1], photo["up"]
    return Camera(spot, photo["kind"], photo["lens"], photo["compass"], photo["rotation"])


def grid(start, end, bottom, top, density):
    start, end = np.asarray(start, float), np.asarray(end, float)
    wide = max(2, round(float(np.hypot(*(end - start))) * density))
    tall = max(2, round((top - bottom) * density))
    across, down = np.meshgrid((np.arange(wide) + 0.5) / wide, (np.arange(tall) + 0.5) / tall)
    ground = start + across.ravel()[:, None] * (end - start)
    return np.column_stack([ground, top - down.ravel() * (top - bottom)]), (tall, wide)


def sample(pixels, x, y, wrap):
    rows, columns = pixels.shape[:2]
    left, top = np.floor(x - 0.5).astype(int), np.floor(y - 0.5).astype(int)
    across, down = (x - 0.5 - left).astype("f4")[:, None], (y - 0.5 - top).astype("f4")[:, None]
    ends = [(left + step) % columns if wrap else np.clip(left + step, 0, columns - 1) for step in (0, 1)]
    lines = [np.clip(top + step, 0, rows - 1) for step in (0, 1)]
    spots = pixels.reshape(-1, pixels.shape[2])
    upper, lower = (spots.take(line * columns + ends[0], axis=0) * (1 - across) + spots.take(line * columns + ends[1], axis=0) * across for line in lines)
    return upper * (1 - down) + lower * down


class Seen:
    def __init__(self, photo, pixels):
        self.photo = photo
        self.pixels = pixels
        self.around = photo["around"]
        self.smaller = {0: pixels}
        self.kinds = {}
        self.houses = None

    def reduced(self, step):
        if step not in self.smaller:
            self.smaller[step] = np.asarray(Image.fromarray(self.pixels).reduce(2**step))
        return self.smaller[step]

    def box(self, part):
        rows, columns = self.pixels.shape[:2]
        if not self.around:
            return 0, columns, 0, rows
        wide = round(columns * WIDE / 360)
        first = round(columns / 2 + part * columns / PARTS - wide / 2)
        return first, wide, round(rows * (90 - UP) / 180), round(rows * (90 + DOWN) / 180)

    def parts(self, x):
        if not self.around:
            return np.zeros(np.shape(x), int)
        return np.round((np.nan_to_num(x) / self.pixels.shape[1] - 0.5) * PARTS).astype(int) % PARTS

    def facing(self, wall):
        if not self.around:
            return {0}
        ground = np.asarray(wall["start"]) + ALONG[:, None] * np.subtract(wall["end"], wall["start"])
        rows, columns = self.pixels.shape[:2]
        x, _ = camera_of(self.photo).pixels(np.column_stack([ground, np.full(len(ALONG), wall["bottom"] + 2)]), columns, rows)
        return set(self.parts(x[np.isfinite(x)]).tolist())

    def crop(self, part):
        first, wide, top, low = self.box(part)
        picture = self.pixels[top:low].take(np.arange(first, first + wide), axis=1, mode="wrap")
        return np.asarray(Image.fromarray(picture).resize((BROAD, TALL), Image.BILINEAR))

    def at(self, x, y):
        columns = self.pixels.shape[1]
        parts = self.parts(x)
        found = np.full(np.shape(x), NOTHING, "uint8")
        for part, kinds in self.kinds.items():
            first, wide, top, low = self.box(part)
            here = np.flatnonzero((parts == part) & np.isfinite(x) & np.isfinite(y))
            across = (x[here] - first) % columns if self.around else x[here]
            down = y[here] - top
            inside = (across >= 0) & (across < wide) & (down >= 0) & (down < low - top)
            here, across, down = here[inside], across[inside], down[inside]
            found[here] = kinds[(down * TALL / (low - top)).astype(int), (across * BROAD / wide).astype(int)]
        return found

    def built(self):
        if self.houses is None:
            rows, columns = (size // 2 + 1 for size in self.pixels.shape[:2])
            across = np.arange(columns) * 2 + 1.0
            self.houses = np.zeros((rows, columns), bool)
            for part, kinds in self.kinds.items():
                first, wide, top, low = self.box(part)
                own = np.flatnonzero(self.parts(across) == part)
                spot = (across[own] - first) % self.pixels.shape[1] if self.around else across[own]
                down = np.arange(top // 2, min(low // 2, rows))
                line = np.clip((down * 2 - top) * TALL // (low - top), 0, TALL - 1)
                self.houses[np.ix_(down, own)] = kinds[np.ix_(line, np.clip(spot * BROAD / wide, 0, BROAD - 1).astype(int))] == BUILDING
        return self.houses

    def project(self, points, move=(0, 0)):
        rows, columns = self.pixels.shape[:2]
        x, y = camera_of(self.photo, move).pixels(points, columns, rows)
        if self.around:
            x = x % columns
        inside = np.isfinite(x) & np.isfinite(y) & (y >= 0) & (y < rows - 1) & (x >= 0) & (x < (columns if self.around else columns - 1))
        return np.where(inside, x, np.nan), np.where(inside, y, np.nan)

    def paving(self, wall, move=(0, 0)):
        start, end, out = (np.asarray(wall[key], float) for key in ("start", "end", "out"))
        along = np.linspace(0, 1, max(2, round(wall["length"] * PACE)))[:, None, None]
        spots = (start + along * (end - start) + BEFORE[:, None] * out).reshape(-1, 2)
        x, y = self.project(np.column_stack([spots, np.full(len(spots), wall["bottom"])]), move)
        paved = np.isin(self.at(x, y), PAVED)
        return self.pixels[y[paved].astype(int), x[paved].astype(int)]

    def flat(self, wall, top, density, move=(0, 0), rise=0, stretch=1):
        points, size = grid(wall["start"], wall["end"], wall["bottom"], top, density)
        points[:, 2] = wall["bottom"] + rise + (points[:, 2] - wall["bottom"]) / stretch
        x, y = self.project(points, move)
        shown = np.isfinite(x)
        picture = np.full((len(points), 3), np.nan, "f4")
        if shown.any():
            pace = np.abs(np.diff(x.reshape(size), axis=1))
            pace = pace[np.isfinite(pace) & (pace < self.pixels.shape[1] / 2)]
            step = int(np.log2(max(np.median(pace), 1)) + SOFTER) if len(pace) else 0
            picture[shown] = sample(self.reduced(step), x[shown] / 2**step, y[shown] / 2**step, self.around)
        return picture.reshape(*size, 3), self.at(x, y).reshape(size)
