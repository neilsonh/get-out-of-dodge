import argparse
import io
import json
import os
import time
import traceback
from collections import OrderedDict, defaultdict, deque
from pathlib import Path

import numpy as np
from PIL import Image

from album import Album, best, detail, shared
from align import Roofline, surface
from clean import MOVING, Eraser, glimpsed, larger, prepared, tidied
from crew import Crew
from drift import Drift, lowest
from facade import crowned, finish
from finder import BUILDING, GREEN, SIDE, SKY
from photos import DENSITY, MARGIN, disagrees, fetch, guesswork, survey
from relief import covered
from seen import BROAD, NOTHING, TALL, Seen, camera_of

ROOT = Path(__file__).parent.parent
NEAR = 150
VIEWS, FAR_VIEWS = 5, 2
CLOSE_ENOUGH = 0.5
SPARE = 4
STEADY = 60
SLIDE = 0.5
SLIDES = np.arange(-3, 4) * SLIDE
HOLD = 0.012
BLOCK = 40
UNREAD = 0.05
HOUSE, PLAIN, FRONTAL, PARKED = 0.45, 0.5, 0.32, 0.35
STRAIGHT, CLEAR, LEAFY = 0.8, 40, 0.3
FINEST_LEAST, FACING, STEEP, LONG = 18, 0.57, 0.36, 8
KEPT = 48
TEAMS = {"fetch": (3, 8), "hang": (8, 1)}
QUALITY = 84
OFTEN = 250


def replace(file, data):
    fresh = file.with_suffix(".new")
    fresh.write_text(json.dumps(data))
    os.replace(fresh, file)


class Shelf:
    def __init__(self, folder):
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=True)

    def picture(self, photo):
        return self.folder / f"{photo['id']}.jpg"

    def labels(self, photo):
        return self.folder / f"{photo['id']}.npz"

    def pixels(self, photo):
        file = self.picture(photo)
        if not file.exists():
            fresh = file.with_suffix(f".{os.getpid()}")
            fresh.write_bytes(fetch(photo["small"]))
            os.replace(fresh, file)
        return np.asarray(Image.open(file).convert("RGB"))

    def read(self, photo):
        file = self.labels(photo)
        if not file.exists():
            return {}
        with np.load(file) as found:
            return {int(part): found[part] for part in found.files if found[part].shape == (TALL, BROAD)}

    def write(self, photo, kinds):
        file = self.labels(photo)
        fresh = file.with_suffix(".new.npz")
        np.savez_compressed(fresh, **{str(part): labels for part, labels in kinds.items()})
        os.replace(fresh, file)


class Painter:
    def __init__(self, target, shelf, outlines):
        self.target, self.shelf, self.outlines = Path(target), Shelf(shelf), outlines
        self.kept = OrderedDict()

    def tasks(self):
        return {"fetch": self.fetch, "settle": self.settle, "hang": self.hang}

    def fetch(self, desk, photo, walls):
        try:
            seen = Seen(photo, self.shelf.pixels(photo))
        except OSError:
            return False
        kinds = self.shelf.read(photo)
        wanted = set().union(*(seen.facing(wall) for wall in walls)) - kinds.keys()
        if wanted:
            self.shelf.write(photo, kinds | {part: desk.ask("label", seen.crop(part)) for part in wanted})
        return True

    def seen(self, photo):
        if photo["id"] in self.kept:
            self.kept.move_to_end(photo["id"])
            return self.kept[photo["id"]]
        seen = Seen(photo, self.shelf.pixels(photo))
        seen.kinds = self.shelf.read(photo)
        self.kept[photo["id"]] = seen
        if len(self.kept) > KEPT:
            self.kept.popitem(last=False)
        return seen

    def outline(self, wall):
        return self.outlines.get((wall["building"], wall["edge"]))

    def settle(self, desk, photo, walls):
        seen = self.seen(photo)
        lines = [Roofline(seen.pixels, wall, self.outline(wall), seen.built()) for wall in walls]
        return surface(lines, (photo["east"], photo["north"]), lambda move: camera_of(photo, move))

    def slid(self, job, shifts):
        wall, line = job["wall"], self.outline(job["wall"])
        photos = {photo["id"]: photo for _, photo in job["views"]}
        if not line or not photos:
            return np.zeros(2)
        ways = np.array([wall["out"], np.subtract(wall["end"], wall["start"]) / wall["length"]])
        costs = HOLD * len(photos) * (SLIDES[:, None] ** 2 + SLIDES**2)
        for key, photo in photos.items():
            seen = self.seen(photo)
            own = Roofline(seen.pixels, wall, line, seen.built())
            costs += [[own.slack(camera_of(photo, shifts[key] + (away, along) @ ways)) for along in SLIDES] for away in SLIDES]
        return (lowest(costs) * SLIDE) @ ways

    def view(self, desk, wall, sight, photo, move):
        seen, fit, rise = self.seen(photo), None, 0
        if line := self.outline(wall):
            rise, miss = Roofline(seen.pixels, wall, line, seen.built()).lean(camera_of(photo, move))
            if disagrees(miss):
                return None
            fit = round(miss, 2) if np.isfinite(miss) else None
        unsure = fit is None and guesswork(wall, photo)
        margin = 0 if wall["crown"] else MARGIN
        flat, kinds = seen.flat(wall, wall["top"] + margin, DENSITY, move, rise)
        above = crowned(wall["crown"], wall["bottom"], kinds.shape, DENSITY) if wall["crown"] else None
        if above is not None:
            flat[above], kinds[above] = np.nan, SKY
        density, facing = detail(wall, photo)
        picture, color = finish(flat, margin, DENSITY, (kinds == SKY) | (kinds == NOTHING))
        unread = (np.isfinite(flat[..., 0]) & (kinds == NOTHING)).mean() > UNREAD
        least = PLAIN if unsure else FRONTAL if density >= CLEAR and facing >= STRAIGHT else HOUSE
        if unread or not self.whole(kinds, above, margin, least) and (kinds == GREEN).mean() < LEAFY:
            kinds = Hand(desk).kinds(picture.convert("RGB"))
        known = facing >= FACING or wall["length"] >= LONG or fit is not None
        whole = known and self.whole(kinds, above, margin, least)
        return {"picture": picture, "kinds": kinds, "whole": whole, "margin": margin, "above": above, "fit": fit, "open": sight, "length": wall["length"], "color": color, "photo": photo, "move": move, "rise": rise}

    def whole(self, kinds, above, margin, least):
        body = kinds[round(margin * DENSITY) :]
        body = body if above is None else body[~above]
        return bool((body == BUILDING).mean() >= least and np.isin(body, MOVING).mean() <= PARKED)

    def hang(self, desk, jobs, shifts):
        found = []
        for job in jobs:
            try:
                found.append(self.paint(desk, job, shifts))
            except Exception:
                traceback.print_exc()
        return found

    def paint(self, desk, job, shifts):
        wall, hand, slide = job["wall"], Hand(desk), self.slid(job, shifts)
        found, tone, views, partial = None, None, [], []
        for choices in (job["views"], job["spare"]):
            seen = [view for sight, photo in choices if (view := self.view(desk, wall, sight, photo, shifts[photo["id"]] + slide))]
            partial += [view for view in seen if not view["whole"]]
            fresh = [view for view in seen if view["whole"]]
            if not fresh:
                continue
            views = views + fresh
            found, color = tidied(hand, hand, views)
            tone = larger(tone, color)
            if found:
                break
        for view in partial if tone is None else []:
            tone = larger(tone, glimpsed(view))
        if not found or not job["views"]:
            return None, tone
        chosen, picture = views[found[0]], found[1]
        picture.save(self.target / f"{wall['building']}-{wall['edge']}-0.webp", quality=QUALITY)
        return {
            "building": wall["building"],
            "edge": wall["edge"],
            "view": 0,
            "length": round(wall["length"], 1),
            "tall": round(picture.height / DENSITY, 2),
            "bottom": wall["bottom"],
            "corners": [[round(float(value), 3) for value in wall[end]] for end in ("start", "end")],
            "margin": chosen["margin"],
            "crown": wall["crown"],
            "fit": chosen["fit"],
            "color": chosen["color"],
            "photo": chosen["photo"]["id"],
            "credit": chosen["photo"]["credit"],
            "move": [round(float(step), 2) for step in chosen["move"]],
            "rise": round(chosen["rise"], 2),
            "span": covered(np.asarray(picture)[..., 3]),
        }, tone


class Hand:
    def __init__(self, desk):
        self.desk, self.finder = desk, self

    def kinds(self, picture):
        labels = self.desk.ask("label", np.asarray(picture.resize((SIDE, SIDE), Image.BILINEAR)))
        return np.asarray(Image.fromarray(labels).resize(picture.size, Image.NEAREST))

    def near(self, picture):
        return self.desk.ask("near", picture)

    def erase(self, picture, mask):
        window, colors, hidden = prepared(picture, mask)
        result = np.array(picture)
        result[window] = self.desk.ask("fill", colors, hidden)[: window[0].stop - window[0].start, : window[1].stop - window[1].start]
        return Image.fromarray(result)


def start(*given):
    return Painter(*given).tasks()


def clear_enough(wall, photo):
    density, facing = detail(wall, photo)
    return density >= FINEST_LEAST and facing >= STEEP


def planned(album, walls, near, outlines):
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
    lined = [wall for wall in walls if (wall["building"], wall["edge"]) in outlines]
    return jobs, album.seeing(lined, {key for job in jobs for key in needed(job)})


def needed(job):
    return {photo["id"]: photo for _, photo in job["views"] + job["spare"]}


def swept(jobs, outlines, measured, start_at, target, shelf, helpers, told=lambda *_: None):
    blocks = defaultdict(list)
    for job in jobs:
        middle = np.add(job["wall"]["start"], job["wall"]["end"]) / 2
        blocks[tuple(np.floor(middle / BLOCK).astype(int))].append(job)
    order = sorted(blocks, key=lambda cell: np.hypot(*((np.array(cell) + 0.5) * BLOCK - start_at)))
    faces, waiting, wanted = defaultdict(list), {}, OrderedDict()
    for cell in order:
        waiting[cell] = set()
        for job in blocks[cell]:
            for key, photo in needed(job).items():
                wanted[key] = photo
                faces[key].append(job["wall"])
                waiting[cell].add(key)
    seeing = defaultdict(list)
    for cell in order:
        for key in waiting[cell]:
            seeing[key].append(cell)
    crew = Crew(start, (target, shelf, outlines), TEAMS)
    fetching, settling, hanging = deque(wanted), deque(), deque()
    drift, missing, record, tones, done = Drift(), set(), [], {}, 0

    def ready(key):
        for cell in seeing[key]:
            waiting[cell].discard(key)
            if not waiting[cell]:
                hanging.append(cell)

    def without(found):
        return [one for one in found if one[1]["id"] not in missing]

    while fetching or settling or hanging or crew.busy:
        while fetching and crew.idle["fetch"]:
            key = fetching.popleft()
            crew.give("fetch", "fetch", (wanted[key], faces[key]), key)
        while (settling or hanging) and crew.idle["hang"]:
            if hanging and (len(drift) >= STEADY or not settling):
                cell = hanging.popleft()
                block = [{**job, **{name: without(job[name]) for name in ("views", "spare")}} for job in blocks[cell]]
                photos = {key: photo for job in block for key, photo in needed(job).items()}
                crew.give("hang", "hang", (block, {key: drift.of(photo) for key, photo in photos.items()}), cell)
            else:
                key = settling.popleft()
                crew.give("hang", "settle", (wanted[key], measured[key]), key)
        for name, key, result in crew.answers(helpers):
            if name == "fetch":
                if not result:
                    missing.add(key)
                if result and key in measured:
                    settling.append(key)
                else:
                    ready(key)
            elif name == "settle":
                drift.learn(wanted[key], result)
                ready(key)
            else:
                done += 1
                for entry, tone in result or []:
                    if entry:
                        record.append(entry)
                        if tone:
                            tones[entry["building"]] = larger(tones.get(entry["building"]), tone)
                told(done / len(order), record, tones)
    crew.leave()
    return record, tones


def helpers():
    from finder import Finder
    from relief import Depth

    return {"label": Finder().label, "near": Depth().near, "fill": Eraser().fill}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("east", type=float)
    parser.add_argument("north", type=float)
    parser.add_argument("--radius", type=float, default=1130)
    parser.add_argument("--folder", default="walls")
    args = parser.parse_args()
    began = time.time()
    lap = lambda what: print(f"{time.time() - began:5.1f}s {what}", flush=True)
    middle = np.array([args.east, args.north])
    walls, photos = survey(args.name, args.east, args.north, args.radius)
    lap(f"{len(photos)} photos")
    everyone = walls.near(*middle, args.radius)
    near = [bool(np.hypot(*(np.add(wall["start"], wall["end"]) / 2 - middle)) < NEAR) for wall in everyone]
    ids = [building["id"] for building in walls.town["buildings"]]
    places = {name: number for number, name in enumerate(ids)}
    outlines = {(places[name], edge): shape["outline"] for (name, edge), shape in walls.shapes_by_wall.items() if name in places and shape.get("outline")}
    jobs, measured = planned(Album(photos, walls.index), everyone, near, outlines)
    lap(f"{len(everyone)} walls, {len(jobs)} seen in photos")
    target = ROOT / "towns" / args.name / args.folder
    target.mkdir(exist_ok=True)
    saved = 0

    def told(share, record, tones):
        nonlocal saved
        if len(record) - saved >= OFTEN:
            saved = len(record)
            replace(target / "walls.json", sorted(record, key=lambda entry: entry["length"]))
            lap(f"{share:.0%} {saved} walls")

    record, tones = swept(jobs, outlines, measured, middle, target, ROOT / "raw" / args.name / "seen", helpers(), told)
    replace(target / "walls.json", sorted(record, key=lambda entry: entry["length"]))
    replace(target / "tones.json", tones)
    lap(f"{len(record)} walls have a picture")


if __name__ == "__main__":
    main()
