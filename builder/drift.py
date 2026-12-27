import numpy as np

from align import STEPS

NEARBY, ENOUGH = 80, 8
OTHERS = 0.2
CALM = 0.004
PARTS = ("spots", "trips", "costs", "weights")
SIDE = round(len(STEPS) ** 0.5)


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
        self.spots, self.trips, self.costs, self.weights = [], [], [], []
        self.pull = CALM * (np.array(STEPS) ** 2).sum(axis=1)
        self.file = file
        if file and file.exists():
            with np.load(file) as known:
                self.spots, self.trips, self.costs, self.weights = (list(known[part]) for part in PARTS)

    def save(self):
        np.savez_compressed(self.file, **{part: np.array(getattr(self, part)) for part in PARTS})

    def __len__(self):
        return len(self.spots)

    def learn(self, photo, found):
        costs, weight = found
        if weight > 0:
            self.spots.append((photo["east"], photo["north"]))
            self.trips.append(photo["trip"])
            self.costs.append(costs)
            self.weights.append(weight)

    def sure(self, photo):
        near = [spot for spot, trip in zip(self.spots, self.trips) if trip == photo["trip"]]
        return len(near) >= ENOUGH and int((np.hypot(*np.subtract(near, (photo["east"], photo["north"])).T) < NEARBY).sum()) >= ENOUGH

    def of(self, photo):
        if not self.spots:
            return np.zeros(2)
        away = np.hypot(*(np.array(self.spots) - (photo["east"], photo["north"])).T)
        same = np.array([trip == photo["trip"] for trip in self.trips])
        share = np.exp(-((away / NEARBY) ** 2) / 2) * np.where(same, 1, OTHERS)
        total = float(share @ self.weights)
        if total < 1e-6:
            return np.zeros(2)
        return lowest((share @ np.array(self.costs) / total + self.pull).reshape(SIDE, SIDE))
