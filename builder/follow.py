import argparse
import json
import os
import shutil
import sys
import time
from collections import deque
from threading import Thread

import numpy as np

from album import Album
from distant import spread
from drift import Drift
from home import ROOT
from machine import team
from painter import KEPT
from photos import LISTED, REACH, survey
from safely import discard
from shelf import Shelf
from skyline import GROUND, SCAN
from sweep import NEAR, Record, Sweep, key_of, middle, planned
from system import calm, together

TEAMS = {"fetch": (1, 8), "hang": (team(4, 0.2 + KEPT * 0.018, 4), 1)}
CALM = 10
ROOM = (0, 0), (1, 2), (2, 8), (4, 8)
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
        self.steps, self.room, self.gone = deque([(0, 0.0, 0.0)], maxlen=4), 0, False
        Thread(target=self.listen, args=(lines,), daemon=True).start()

    def listen(self, lines):
        for line in lines:
            east, north, room = map(float, line.split())
            self.room = int(room)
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
    together()
    calm(CALM)
    player = Player(sys.stdin)
    walls, photos = survey(args.name)
    everyone = walls.near(0, 0, REACH)
    jobs = planned(Album(photos, walls.index), everyone, [np.hypot(*middle(wall)) < NEAR for wall in everyone])
    record = Record(ROOT / "towns" / args.name / args.folder)
    drift = Drift(record.folder / "drift.npz")
    raw = ROOT / "raw" / args.name
    sweep = Sweep(jobs, (raw / SCAN).exists(), record, Shelf(raw / args.labels), drift, TEAMS, True)
    for wall in everyone:
        entry = record.walls.get(key_of(wall))
        if entry and "sharp" not in entry:
            sweep.blur(wall, entry)
    sweep.hire(True)
    saved, fresh = time.monotonic(), False
    while not (player.gone or sweep.finished):
        sweep.most, sweep.hands = ROOM[player.room]
        told = sweep.step(player.look())
        for news in told or ():
            print(json.dumps(news, separators=(",", ":")), flush=True)
        fresh = fresh or bool(told)
        if fresh and (told is None or time.monotonic() - saved > SAVE):
            saved, fresh = time.monotonic(), False
            record.save()
            drift.save()
        if told is None:
            time.sleep(PAUSE)
    sweep.crew.dismiss()
    record.save()
    drift.save()
    spread(record.folder)
    shutil.rmtree(sweep.shelf.folder, ignore_errors=True)
    for name in (LISTED, SCAN, GROUND) if sweep.finished else ():
        discard(raw / name)
    os._exit(0)


if __name__ == "__main__":
    main()
