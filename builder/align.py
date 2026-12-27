import numpy as np
from scipy.ndimage import median_filter

DENSITY = 5
ABOVE = 3.5
BELOW = 3
CLOSE = 0.4
ENOUGH = 0.35
UNDER = 2
MOST_LEAN = 0.8
CUT, TILT, HELD = 0.5, 0.6, 1
CLOSEST = 8
APART, MOSTLY, ALIKE = 2.5, 0.7, 0.25
STEADY, FLAT = 5, 0.15
STEPS = [(east, north) for east in range(-4, 5) for north in range(-4, 5)]


def sky(pixels):
    red, green, blue = (pixels[..., band].astype("f4") for band in range(3))
    light = (red + green + blue) / 3
    blown = np.minimum(np.minimum(red, green), blue) > 240
    return ((blue > red + 12) & (blue >= green) & (light > 95)) | blown


class Roofline:
    def __init__(self, photo, wall, outline, built=None):
        self.photo = photo
        self.built = built
        self.start = np.asarray(wall["start"], float)
        self.end = np.asarray(wall["end"], float)
        self.out = np.asarray(wall["out"], float)
        length = wall["length"]
        self.along = (self.end - self.start) / length
        line = np.asarray(outline, float)
        count = max(4, round(length * DENSITY))
        spots = (np.arange(count) + 0.5) / count
        self.known = np.interp(spots * length, line[:, 0], line[:, 1])
        self.top = float(line[:, 1].max()) + ABOVE
        low = float(line[:, 1].min()) - BELOW
        self.rows = max(4, round((self.top - low) * DENSITY))
        across, down = np.meshgrid(spots, (np.arange(self.rows) + 0.5) / DENSITY)
        ground = self.start + across.ravel()[:, None] * (self.end - self.start)
        self.points = np.column_stack([ground, self.top - down.ravel()])
        self.count = count

    def seen(self, camera):
        rows, columns = self.photo.shape[:2]
        x, y = camera.pixels(self.points, columns, rows)
        if camera.kind in ("spherical", "equirectangular"):
            x = x % columns
        ok = np.isfinite(x) & np.isfinite(y) & (y >= 0) & (y < rows) & (x >= 0) & (x < columns)
        picked = self.photo[np.where(ok, y, 0).astype(int), np.where(ok, x, 0).astype(int)]
        ok = ok.reshape(self.rows, self.count)
        clear = sky(picked).reshape(self.rows, self.count) & ok
        first = np.argmax(ok, axis=0)
        below = np.arange(self.rows)[:, None] >= first
        solid = ok & ~clear & below
        edge = np.argmax(solid, axis=0)
        found = clear[first, np.arange(self.count)] & solid.any(axis=0)
        if self.built is not None:
            under = np.minimum(edge + UNDER, self.rows - 1), np.arange(self.count)
            down, over = (np.where(ok, spot.reshape(ok.shape), 0)[under].astype(int) for spot in (y, x))
            found &= self.built[down // 2, over // 2]
        return np.where(found, self.top - edge / DENSITY, np.nan)

    def gaps(self, camera):
        heights = self.seen(camera)
        found = np.isfinite(heights)
        return heights[found] - self.known[found] if found.mean() >= ENOUGH else None

    def lean(self, camera):
        gaps = self.gaps(camera)
        if gaps is None:
            return 0.0, np.inf
        rise = float(np.clip(np.median(gaps), -MOST_LEAN, MOST_LEAN))
        return rise, float(np.median(np.abs(gaps - rise)))

    def slack(self, camera):
        gaps = self.gaps(camera)
        if gaps is None:
            return CUT
        rise = float(np.clip(np.median(gaps), -TILT, TILT))
        return float(np.minimum(np.abs(gaps - rise), CUT).mean()) + HELD * abs(rise)

    def worth(self, spot):
        toward = np.asarray(spot) - (self.start + self.end) / 2
        away = float(np.hypot(*toward))
        return self.count * max(0.0, float(toward @ self.out) / away) / max(away, CLOSEST)


def agreed(seen):
    for number, (spot, line) in enumerate(seen):
        for other, second in seen[number + 1 :]:
            both = np.isfinite(line) & np.isfinite(second)
            if np.hypot(*np.subtract(spot, other)) < APART or both.mean() < MOSTLY or np.median(np.abs(line - second)[both]) > ALIKE:
                continue
            known = np.flatnonzero(both)
            smooth = median_filter(np.interp(np.arange(len(line)), known, (line + second)[known] / 2), STEADY, mode="nearest")
            ends = np.r_[0, np.flatnonzero(np.abs(np.diff(smooth)) > FLAT) + 1, len(line)]
            return [[round(float(side) / DENSITY, 2), round(float(np.median(smooth[first:last])), 2)] for first, last in zip(ends, ends[1:]) for side in (first, last - 0.1)]
    return None


def surface(lines, spot, camera_at):
    worth = np.array([line.worth(spot) for line in lines])
    costs = np.array([[line.slack(camera_at(step)) for line in lines] for step in STEPS])
    return costs @ worth, float(worth[(costs < CUT).any(axis=0)].sum())
