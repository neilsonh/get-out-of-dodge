import numpy as np

DENSITY = 5
ABOVE = 3.5
BELOW = 3
CLOSE = 0.4
WORST = 1.5
COARSE = [(out, along) for out in range(-4, 5) for along in range(-3, 4)]
FINE = [(out / 4, along / 4) for out in range(-3, 4) for along in range(-3, 4)]


def sky(pixels):
    red, green, blue = (pixels[..., band].astype("f4") for band in range(3))
    light = (red + green + blue) / 3
    blown = np.minimum(np.minimum(red, green), blue) > 240
    return ((blue > red + 12) & (blue >= green) & (light > 95)) | blown


class Roofline:
    def __init__(self, photo, wall, outline):
        self.photo = photo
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
        return np.where(found, self.top - edge / DENSITY, np.nan)

    def gaps(self, camera):
        heights = self.seen(camera)
        found = np.isfinite(heights)
        return np.abs(heights[found] - self.known[found]) if found.mean() >= 0.5 else None

    def miss(self, camera):
        gaps = self.gaps(camera)
        return np.inf if gaps is None else float(np.median(gaps))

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
