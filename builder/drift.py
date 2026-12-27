import numpy as np

from skyline import SIDE, STEPS

NEARBY = 15
HOLD = 0.05
PARTS = ("spots", "trips", "costs")


def dip(line):
    at = int(np.argmin(line))
    low, middle, high = line[max(at - 1, 0)], line[at], line[min(at + 1, len(line) - 1)]
    bend = low - 2 * middle + high
    return at + (float(np.clip(0.5 * (low - high) / bend, -0.5, 0.5)) if bend > 1e-9 else 0.0)


def lowest(costs):
    row, column = np.unravel_index(costs.argmin(), costs.shape)
    return np.array([dip(costs[:, column]), dip(costs[row])]) - len(costs) // 2


class Drift:
    def __init__(self, file=None):
        self.spots, self.trips, self.costs = [], [], []
        self.hold = HOLD * (STEPS**2).sum(axis=1)
        self.file = file
        if file and file.exists():
            with np.load(file) as known:
                self.spots, self.trips, self.costs = (list(known[part]) for part in PARTS)

    def save(self):
        np.savez_compressed(self.file, **{part: np.array(getattr(self, part)) for part in PARTS})

    def learn(self, photo, costs):
        self.spots.append((photo["east"], photo["north"]))
        self.trips.append(photo["trip"])
        self.costs.append(costs.astype("f4"))

    def of(self, photo):
        own = [number for number, trip in enumerate(self.trips) if trip == photo["trip"]]
        if not own:
            return np.zeros(2)
        away = np.hypot(*(np.array(self.spots)[own] - (photo["east"], photo["north"])).T)
        costs = np.exp(-((away / NEARBY) ** 2) / 2) @ np.array(self.costs)[own]
        return lowest((costs + self.hold).reshape(SIDE, SIDE))
