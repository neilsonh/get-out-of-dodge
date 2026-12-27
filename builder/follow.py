import argparse
import json
import os
import sys
import time
from collections import deque
from threading import Thread

import numpy as np

from album import Album
from drift import Drift
from photos import REACH, survey
from shelf import Shelf
from sweep import NEAR, ROOT, Record, Sweep, covers_of, key_of, middle, planned

TEAMS = {"fetch": (1, 8), "hang": (4, 1)}
CALM = 10
AHEAD, FURTHEST = 10, 120
AROUND = 450
PAUSE, SAVE = 0.5, 5


def aim(steps):
    (first, *start), (last, *spot) = steps[0], steps[-1]
    if last <= first:
        return np.array(spot)
    lead = np.subtract(spot, start) / (last - first) * AHEAD
    return spot + lead * min(1, FURTHEST / max(np.hypot(*lead), 1e-6))


class Player:
    def __init__(self, lines):
        self.steps, self.gone = deque([(0, 0.0, 0.0)], maxlen=4), False
        Thread(target=self.listen, args=(lines,), daemon=True).start()

    def listen(self, lines):
        for line in lines:
            east, north = map(float, line.split())
            if not self.steps[0][0]:
                self.steps.clear()
            self.steps.append((time.monotonic(), east, north))
        self.gone = True

    def away(self, spot):
        apart = float(np.hypot(*(spot - self.goal)))
        return apart if apart < AROUND else np.inf

    def look(self):
        self.goal = aim(list(self.steps))
        return self.away


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("--folder", default="walls")
    parser.add_argument("--labels", default="seen")
    args = parser.parse_args()
    os.nice(CALM)
    player = Player(sys.stdin)
    walls, photos = survey(args.name)
    everyone = walls.near(0, 0, REACH)
    jobs, measured = planned(Album(photos, walls.index), everyone, [np.hypot(*middle(wall)) < NEAR for wall in everyone])
    record = Record(ROOT / "towns" / args.name / args.folder)
    drift = Drift(record.folder / "drift.npz")
    sweep = Sweep(jobs, measured, record, Shelf(ROOT / "raw" / args.name / args.labels), drift, TEAMS, True)
    for wall in everyone:
        entry = record.walls.get(key_of(wall))
        if entry and not entry.get("sharp"):
            sweep.blur(wall, entry)
    sweep.hire(covers_of(walls), True)
    saved, fresh = time.monotonic(), False
    while not player.gone:
        told = sweep.step(player.look(), lambda: player.gone)
        for news in told or ():
            print(json.dumps(news, separators=(",", ":")), flush=True)
        fresh = fresh or bool(told)
        if fresh and (told is None or time.monotonic() - saved > SAVE):
            saved, fresh = time.monotonic(), False
            record.save()
            drift.save()
        if told is None:
            time.sleep(PAUSE)
    record.save()
    drift.save()
    os._exit(0)


if __name__ == "__main__":
    main()
