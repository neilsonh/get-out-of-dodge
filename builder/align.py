import numpy as np

DENSITY = 5
ABOVE = 3.5
BELOW = 3
CLOSE = 0.4
ENOUGH = 0.35
UNDER = 2
MOST_LEAN = 0.8
CUT, TILT, HELD = 0.5, 0.6, 1
CLOSEST = 8
STEPS = [(east, north) for east in range(-4, 5) for north in range(-4, 5)]
WORST = 1.5
COARSE = [(out, along) for out in range(-4, 5) for along in range(-3, 4)]
FINE = [(out / 4, along / 4) for out in range(-3, 4) for along in range(-3, 4)]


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

    def gaps(self, camera, signed=False):
        heights = self.seen(camera)
        found = np.isfinite(heights)
        if found.mean() < ENOUGH:
            return None
        gaps = heights[found] - self.known[found]
        return gaps if signed else np.abs(gaps)

    def miss(self, camera):
        gaps = self.gaps(camera)
        return np.inf if gaps is None else float(np.median(gaps))

    def lean(self, camera):
        gaps = self.gaps(camera, True)
        if gaps is None:
            return 0.0, np.inf
        rise = float(np.clip(np.median(gaps), -MOST_LEAN, MOST_LEAN))
        return rise, float(np.median(np.abs(gaps - rise)))

    def slack(self, camera):
        gaps = self.gaps(camera, True)
        if gaps is None:
            return CUT
        rise = float(np.clip(np.median(gaps), -TILT, TILT))
        return float(np.minimum(np.abs(gaps - rise), CUT).mean()) + HELD * abs(rise)

    def worth(self, spot):
        toward = np.asarray(spot) - (self.start + self.end) / 2
        away = float(np.hypot(*toward))
        return self.count * max(0.0, float(toward @ self.out) / away) / max(away, CLOSEST)

    def cost(self, camera):
        gaps = self.gaps(camera)
        return np.inf if gaps is None else float(np.minimum(gaps, WORST).mean())

    def fit(self, camera_at):
        def miss(shift):
            move = self.out * shift[0] + self.along * shift[1]
            return self.cost(camera_at(move)) + 0.02 * float(np.hypot(*shift))

        best = min(COARSE, key=miss)
        best = min(((best[0] + a, best[1] + b) for a, b in FINE), key=miss)
        move = self.out * best[0] + self.along * best[1]
        return move, self.miss(camera_at(move))


def surface(lines, spot, camera_at):
    worth = np.array([line.worth(spot) for line in lines])
    costs = np.array([[line.slack(camera_at(step)) for line in lines] for step in STEPS])
    return costs @ worth, float(worth[(costs < CUT).any(axis=0)].sum())


def together(lines, camera_at):
    out, along = lines[0].out, lines[0].along
    weights = np.array([line.count for line in lines], float)

    def miss(shift):
        camera = camera_at(out * shift[0] + along * shift[1])
        costs = np.minimum([line.cost(camera) for line in lines], WORST)
        return float(costs @ weights / weights.sum()) + 0.02 * float(np.hypot(*shift))

    best = min(COARSE, key=miss)
    best = min(((best[0] + a, best[1] + b) for a, b in FINE), key=miss)
    return out * best[0] + along * best[1]
