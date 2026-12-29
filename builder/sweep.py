import argparse
import sys
import time
from collections import Counter, defaultdict, deque
from pathlib import Path
from threading import Event, Thread

import numpy as np

from album import Album, best, detail, shared
from clean import larger, voted
from crew import Crew
from drift import Drift
from home import ROOT
from machine import plain, plenty, team
from painter import KEPT, minds, start
from photos import REACH, surveyed
from shelf import Shelf, read, replace
from skyline import SCAN
from walls import MOST_FAR

NEAR = 150
VIEWS, FAR_VIEWS = 3 if plain() else 5, 2
CLOSE_ENOUGH = 0.5
SPARE = 4
FINEST_LEAST, STEEP = 18, 0.36
BLOCK = 40
SHARP, LATER, READY, TRIES = 75, 60, 2, 20
LONGEST = 150
TEAMS = {"fetch": (3 if plenty() and not plain() else 1, 8), "hang": (team(3 if plain() else 8, 0.2 + KEPT * 0.018, 3.5), 1)}
KEYS = ("id", "east", "north", "up", "kind", "around", "lens", "compass", "rotation", "trip", "credit", "size")


def clear_enough(wall, photo):
    density, facing = detail(wall, photo)
    return density >= FINEST_LEAST and facing >= STEEP


def middle(wall):
    return np.add(wall["start"], wall["end"]) / 2


def cell_of(wall):
    return tuple(int(side) for side in middle(wall) // BLOCK)


def key_of(wall):
    return wall["building"], wall["edge"]


def needed(job):
    return {photo["id"]: photo for _, photo in job["views"] + job["spare"]}


def first(job):
    return {photo["id"] for _, photo in job["views"] or job["spare"][:1]}


def planned(album, walls, near):
    everything = [album.ranked(wall) for wall in walls]
    ranked = [[one for one in found if clear_enough(wall, one[2])] for wall, found in zip(walls, everything)]
    views = [best(found, VIEWS) if close else None for found, close in zip(ranked, near)]
    far = [number for number, close in enumerate(near) if not close]
    for number, found in zip(far, shared([ranked[number] for number in far], [FAR_VIEWS] * len(far), CLOSE_ENOUGH)):
        views[number] = [(sight, photo) for _, sight, photo in found]
    used = {photo["id"] for found in views for _, photo in found}
    jobs = []
    for wall, chosen, found, seen in zip(walls, views, ranked, everything):
        if chosen or any(photo["id"] in used for *_, photo in seen):
            taken = {photo["id"] for _, photo in chosen}
            open_to = [(sight, photo) for _, sight, photo in (found if chosen else seen) if photo["id"] in used]
            spare = [(sight, photo) for sight, photo in open_to if photo["id"] not in taken][:SPARE]
            jobs.append({"wall": wall, "views": chosen, "spare": spare})
    return jobs


def stamped(entries):
    now = round(time.time() * 1000)
    for entry in entries:
        entry["stamp"] = now
    return entries


class Record:
    def __init__(self, folder):
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=True)
        self.walls = {key_of(entry): entry for entry in read(self.folder / "walls.json", [])}
        self.tones = read(self.folder / "tones.json", {})
        self.photos = read(self.folder / "photos.json", {})
        self.done = {tuple(cell) for cell in read(self.folder / "done.json", [])}
        self.own = defaultdict(dict)
        for key, entry in self.walls.items():
            self.keep(key, entry)

    def keep(self, key, entry):
        if entry.get("tone"):
            self.own[key[0]][key] = entry["tone"]

    def add(self, found, photos):
        for building, entry, tone in found:
            if entry:
                self.walls[key_of(entry)] = entry
                self.photos[entry["photo"]] = {key: photos[entry["photo"]][key] for key in KEYS}
                self.keep(key_of(entry), entry)
            if tone:
                self.tones[str(building)] = voted(self.own[building].values()) or larger(self.tones.get(str(building)), tone)

    def gone(self, photo):
        for entry in self.walls.values():
            if entry["photo"] == photo:
                entry["sharp"] = False

    def save(self):
        replace(self.folder / "walls.json", sorted(self.walls.values(), key=lambda entry: entry["length"]))
        replace(self.folder / "tones.json", self.tones)
        replace(self.folder / "photos.json", self.photos)
        replace(self.folder / "done.json", sorted(self.done))


def wanted(far, spent, radius, reach, seconds, waiting):
    if far < radius:
        return not seconds or spent < LONGEST
    return spent < seconds and (far < reach or waiting)


def hired(folder, labels, teams=TEAMS, quiet=False):
    return Crew(start, (folder, labels), teams, minds, quiet)


class Sweep:
    def __init__(self, jobs, scanned, record, shelf, drift, teams=TEAMS, tidy=False, sharp=SHARP):
        self.jobs, self.photos, self.faces, self.cells = defaultdict(list), {}, defaultdict(list), defaultdict(set)
        for job in jobs:
            cell = cell_of(job["wall"])
            if cell not in record.done and key_of(job["wall"]) not in record.walls:
                self.jobs[cell].append(job)
                for key, photo in needed(job).items():
                    self.photos[key] = photo
                    self.faces[key].append(job["wall"])
                    self.cells[key].add(cell)
        self.scanned, self.record, self.shelf, self.drift, self.tidy, self.sharp = scanned, record, shelf, drift, tidy, sharp
        self.left = set(self.jobs)
        self.asked, self.settled, self.missing, self.tried, self.waiting, self.had = set(), set(), set(), set(), {}, {}
        self.fetching, self.settling, self.hanging, self.blurry, self.honing, self.enlarged = deque(), deque(), [], {}, {}, set()
        self.hands, self.most = teams["fetch"][0] * teams["fetch"][1], teams["hang"][0] * teams["hang"][1]
        self.teams, self.given, self.crew = teams, None, None
        self.tries, self.unreached, self.short = Counter(), set(), set()

    def hire(self, quiet=False):
        self.crew = hired(self.record.folder, self.shelf.folder, self.teams, quiet)

    def blur(self, wall, entry):
        self.blurry.setdefault(entry["photo"], []).append((wall, entry))

    def open(self, cell):
        self.left.discard(cell)
        keys = {key for job in self.jobs[cell] for key in first(job)}
        self.fetching.extend(keys - self.asked)
        self.asked |= keys
        self.waiting[cell] = keys - self.settled
        if not self.waiting[cell]:
            self.hanging.append(cell)

    def ready(self, key):
        self.settled.add(key)
        for cell in self.cells[key]:
            if key in self.waiting.get(cell, ()):
                self.waiting[cell].discard(key)
                if not self.waiting[cell]:
                    self.hanging.append(cell)

    def block(self, cell):
        self.had[cell] = set(self.settled)
        jobs = [{**job, **{name: [one for one in job[name] if one[1]["id"] in self.settled - self.missing] for name in ("views", "spare")}} for job in self.jobs[cell]]
        return jobs, {key: self.drift.of(photo) for job in jobs for key, photo in needed(job).items()}

    @property
    def finished(self):
        return not (self.left or self.fetching or self.settling or self.hanging or self.blurry or self.unreached or self.crew.busy)

    def working(self, team):
        return sum(order[0] == team for order in self.crew.busy.values())

    def step(self, rank):
        spot = lambda cell: rank((np.array(cell) + 0.5) * BLOCK)
        nearest = lambda key: min((spot(cell) for cell in self.cells[key]), default=np.inf)
        within = lambda keys: sorted((key for key in keys if np.isfinite(nearest(key))), key=nearest)
        while self.left and len(within(self.fetching)) < self.hands and sum(np.isfinite(spot(cell)) for cell in self.hanging) < READY * self.most:
            cell = min(self.left, key=spot)
            if not np.isfinite(spot(cell)):
                break
            self.open(cell)
        soft = {key: min(rank(middle(wall)) for wall, _ in pairs) for key, pairs in self.blurry.items()}
        for key in sorted((key for key, away in soft.items() if away < self.sharp and key not in self.honing), key=soft.get)[: max(0, self.hands // 2 - len(self.honing))]:
            if not self.crew.idle["fetch"] or self.working("fetch") >= self.hands:
                break
            photo = {**self.record.photos[key], "url": self.photos.get(key, {}).get("url")}
            self.honing[key] = photo, self.blurry.pop(key)
            self.crew.give("fetch", "enlarge", (photo,), key)
        for key in within(self.fetching)[: max(0, min(len(self.crew.idle["fetch"]), self.hands - self.working("fetch")))]:
            self.fetching.remove(key)
            self.crew.give("fetch", "fetch", (self.photos[key], self.faces[key]), key)
        ready = {key: min(rank(middle(wall)) for wall, _ in self.honing[key][1]) for key in self.enlarged}
        spare = lambda: self.crew.idle["hang"] and self.working("hang") < self.most
        for key in within(self.settling):
            if not spare():
                break
            self.settling.remove(key)
            self.crew.give("hang", "settle", (self.photos[key],), key)
        while spare():
            cell = min((cell for cell in self.hanging if np.isfinite(spot(cell))), key=spot, default=None)
            key = min(ready, key=ready.get, default=None)
            if key and (cell is None or ready[key] + LATER < spot(cell)):
                ready.pop(key)
                self.enlarged.discard(key)
                self.crew.give("hang", "sharpen", self.honing[key], key)
            elif cell:
                self.hanging.remove(cell)
                self.crew.give("hang", "hang", self.block(cell), cell)
            else:
                break
        return [news for answer in self.crew.answers() if (news := self.take(*answer))] if self.crew.busy else None

    def again(self, key):
        self.tries[key] += 1
        if self.tries[key] >= TRIES:
            self.unreached.add(key)
            self.short |= self.cells[key]
            self.record.done -= self.cells[key]
        return key not in self.unreached

    def take(self, name, key, result):
        if name == "fetch":
            if result is None and self.again(key):
                self.fetching.append(key)
                return None
            if not result:
                self.missing.add(key)
            if result and self.scanned:
                self.settling.append(key)
            else:
                self.ready(key)
        elif name == "settle":
            if result is not None:
                self.drift.learn(self.photos[key], result)
            self.ready(key)
        elif name == "hang":
            return self.hung(key, result) if result is not None else None
        elif name == "enlarge":
            if result:
                self.enlarged.add(key)
                return None
            _, pairs = self.honing.pop(key)
            if result is False:
                self.record.gone(key)
            elif self.again(key):
                self.blurry.setdefault(key, []).extend(pairs)
        elif name == "sharpen":
            _, pairs = self.honing.pop(key)
            return self.honed(pairs) if result else None
        return None

    def hung(self, cell, found):
        walls = {key_of(job["wall"]): job["wall"] for job in self.jobs[cell]}
        fresh = [entry for _, entry, _ in found if entry]
        self.record.add(found, self.photos)
        if cell not in self.short:
            self.record.done.add(cell)
        for entry in fresh:
            self.blur(walls[key_of(entry)], entry)
        painted = {key_of(entry) for entry in fresh}
        jobs, self.jobs[cell] = self.jobs[cell], []
        if cell not in self.tried:
            self.tried.add(cell)
            self.jobs[cell] = [job for job in jobs if job["views"] and key_of(job["wall"]) not in painted and needed(job).keys() - self.had[cell]]
            self.waiting[cell] = {key for job in self.jobs[cell] for key in needed(job)} - self.settled
            if self.jobs[cell] and not self.waiting[cell]:
                self.hanging.append(cell)
        for photo in {photo for job in jobs for photo in needed(job)} - {photo for job in self.jobs[cell] for photo in needed(job)}:
            self.cells[photo].discard(cell)
            if self.tidy and not self.cells[photo]:
                self.shelf.drop(photo)
        return {"walls": stamped(fresh), "tones": {str(building): self.record.tones[str(building)] for building, _, tone in found if tone}}

    def honed(self, pairs):
        entries = [entry for _, entry in pairs]
        for entry in entries:
            entry["sharp"] = True
        return {"walls": stamped(entries), "tones": {}}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("--radius", type=float, default=NEAR)
    parser.add_argument("--reach", type=float, default=REACH)
    parser.add_argument("--seconds", type=float, default=0)
    parser.add_argument("--wait", action="store_true")
    parser.add_argument("--start", type=float, nargs=2)
    parser.add_argument("--sharp", type=float, default=SHARP)
    parser.add_argument("--folder", default="walls")
    parser.add_argument("--labels", default="seen")
    args = parser.parse_args()
    folder, labels = ROOT / "towns" / args.name / args.folder, ROOT / "raw" / args.name / args.labels
    crew = hired(folder, labels)
    alone = Event()
    if args.wait:
        if not sys.stdin.readline():
            crew.dismiss()
            return
        Thread(target=lambda: sys.stdin.read() or alone.set(), daemon=True).start()
    began = time.time()
    lap = lambda what: print(f"{time.time() - began:5.1f}s {what}", flush=True)
    further = args.seconds and args.reach > args.radius
    far = (args.reach if further else args.radius) + 2 * BLOCK
    walls, photos, crowded = surveyed(args.name, np.inf if args.start else far + 2 * MOST_FAR)
    lap(f"{len(photos)} photos")
    x, z = walls.town.get("start", (0, 0))
    start_at = args.start or (x, -z)
    everyone = walls.near(*start_at, REACH if further and not crowded else far)
    away = lambda spot: float(np.hypot(*(spot - start_at)))
    jobs = planned(Album(photos, walls.index), everyone, [away(middle(wall)) < NEAR for wall in everyone])
    if args.seconds and not further:
        jobs = [job for job in jobs if away((np.array(cell_of(job["wall"])) + 0.5) * BLOCK) < args.radius]
    lap(f"{len(everyone)} walls, {len(jobs)} seen in photos")
    record = Record(folder)
    drift = Drift(record.folder / "drift.npz")
    sweep = Sweep(jobs, (ROOT / "raw" / args.name / SCAN).exists(), record, Shelf(labels), drift, sharp=args.sharp)
    sweep.crew = crew
    close = [cell for cell in (cell_of(job["wall"]) for job in jobs) if away((np.array(cell) + 0.5) * BLOCK) < args.radius]
    counted = -1
    saved = began
    due = lambda far: wanted(far, time.time() - began, args.radius, args.reach, args.seconds, args.wait and not alone.is_set())
    while sweep.step(lambda spot: away(spot) if due(away(spot)) else np.inf) is not None:
        painted = sum(cell in record.done for cell in close)
        if painted > counted:
            counted = painted
            print(f"done {painted} of {len(close)}", flush=True)
        if time.time() - saved > 5:
            saved = time.time()
            record.save()
            lap(f"{len(record.walls)} walls, {len(record.done)} blocks")
    sweep.crew.leave()
    record.save()
    drift.save()
    lap(f"{len(record.walls)} walls have a picture")


if __name__ == "__main__":
    main()
