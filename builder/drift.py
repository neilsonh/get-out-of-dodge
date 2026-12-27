import numpy as np

from align import STEPS

NEARBY = 80
OTHERS = 0.2
CALM = 0.004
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
    def __init__(self):
        self.spots, self.trips, self.costs, self.weights = [], [], [], []
        self.pull = CALM * (np.array(STEPS) ** 2).sum(axis=1)

    def __len__(self):
        return len(self.spots)

    def learn(self, photo, found):
        costs, weight = found
        if weight > 0:
            self.spots.append((photo["east"], photo["north"]))
            self.trips.append(photo["trip"])
            self.costs.append(costs)
            self.weights.append(weight)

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
