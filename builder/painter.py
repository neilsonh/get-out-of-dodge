import os
import traceback
from collections import OrderedDict
from pathlib import Path

import numpy as np
from PIL import Image

from album import detail
from align import Roofline, agreed
from balance import balanced, correction, road_color
from clean import BURNT, MOVING, daytime, glimpsed, grayed, larger, prepared, tidied, wall_below
from facade import crowned, finish
from finder import BROAD, BUILDING, GREEN, SKY, TALL
from photos import DENSITY, MARGIN, disagrees, guesswork, link
from seen import NOTHING, Seen, camera_of
from sharpen import opened, sharper
from shelf import Shelf, lost
from skyline import land_of, skyline
from walls import FARTHEST

UNREAD = 0.05
HOUSE, PLAIN, FRONTAL, PARKED = 0.45, 0.5, 0.32, 0.35
STRAIGHT, CLEAR, LEAFY = 0.8, 40, 0.3
FACING, LONG = 0.57, 8
LOW, SEEN = 0.45, 0.3
BAY = 2
USUAL, BLOWN = 66, 0.8
LIFT, FEWEST = 0.6, 50
SURE, OVER = 0.6, 1.0
KEPT = 48
QUALITY = 84


def distant(wall, photo):
    return float(np.hypot(*(np.add(wall["start"], wall["end"]) / 2 - (photo["east"], photo["north"])))) > FARTHEST


def faint(tone):
    return tone and {**tone, "size": 1}


def covered(alpha):
    low = alpha[int(alpha.shape[0] * LOW) :] > 127
    seen = np.flatnonzero(low.mean(axis=0) > SEEN)
    if not len(seen):
        return [0.0, 0.0]
    return [round(int(seen[0]) / DENSITY, 2), round((int(seen[-1]) + 1) / DENSITY, 2)]


def reached(alpha, span):
    sides = (np.linspace(*span, max(1, round((span[1] - span[0]) / BAY)) + 1) * DENSITY).astype(int)
    found = []
    for left, right in zip(sides, sides[1:]):
        rows = np.flatnonzero((alpha[:, left : max(right, left + 1)] > 127).mean(axis=1) > SEEN)
        found.append(round((len(alpha) - int(rows[0])) / DENSITY, 1) if len(rows) else 0.0)
    return found


def evened(pixels):
    seen = pixels[::3, ::3].reshape(-1, 4)
    seen = seen[seen[:, 3] > 127][:, :3]
    if not len(seen):
        return 1.0
    light = (seen / 255.0) ** 2.2 @ (0.2126, 0.7152, 0.0722)
    middle, high = np.maximum(np.percentile(light, (50, 90)), 0.01)
    tone = 116 * np.cbrt(middle) - 16
    return round(float(min((((tone + USUAL) / 2 + 16) / (tone + 16)) ** 3, max(1, BLOWN / high))), 2)


def shade(pixels, cover, bottom):
    rows = pixels.shape[0]
    top, low = (max(0, rows - int((height - bottom) * DENSITY)) for height in (cover["top"] + LIFT, min(cover["low"], cover["top"])))
    part = pixels[top:low, int(cover["from"] * DENSITY) : int(cover["to"] * DENSITY)]
    seen = part[part[..., 3] > 127][:, :3]
    return "#%02x%02x%02x" % tuple(int(value) for value in np.median(seen, axis=0)) if len(seen) >= FEWEST else None


def saved(file, picture):
    fresh = file.with_suffix(f".{os.getpid()}")
    picture.save(fresh, "WEBP", quality=QUALITY)
    os.replace(fresh, file)


class Painter:
    def __init__(self, target, shelf, covers):
        self.target, self.shelf, self.covers = Path(target), Shelf(shelf), covers
        self.kept, self.land = OrderedDict(), None

    def tasks(self):
        return {"fetch": self.fetch, "enlarge": self.enlarge, "settle": self.settle, "hang": self.hang, "sharpen": self.sharpen}

    def file(self, wall):
        return self.target / f"{wall['building']}-{wall['edge']}-0.webp"

    def fetch(self, desk, photo, walls):
        try:
            seen = Seen(photo, self.shelf.pixels(photo))
        except OSError as problem:
            return False if lost(problem) else None
        kinds = self.shelf.read(photo)
        wanted = set().union(*(seen.facing(wall) for wall in walls)) - kinds.keys()
        if wanted:
            self.shelf.write(photo, kinds | dict(zip(wanted, desk.many("label", [(seen.crop(part),) for part in wanted]))))
        return True

    def enlarge(self, desk, photo):
        try:
            self.shelf.store(self.shelf.original(photo["id"]), photo.get("url") or link(photo["id"]))
        except TypeError:
            return False
        except OSError as problem:
            return False if lost(problem) else None
        return True

    def seen(self, photo):
        if photo["id"] in self.kept:
            self.kept.move_to_end(photo["id"])
            return self.kept[photo["id"]]
        seen = Seen(photo, self.shelf.pixels(photo))
        seen.kinds = self.shelf.read(photo)
        seen.pixels = seen.smaller[0] = balanced(seen.pixels, correction(road_color([(seen.crop(part), kinds) for part, kinds in seen.kinds.items()])))
        self.kept[photo["id"]] = seen
        if len(self.kept) > KEPT:
            self.kept.popitem(last=False)
        return seen

    def settle(self, desk, photo):
        if self.land is None:
            self.land = land_of(self.shelf.folder.parent)
        return skyline(self.land, self.seen(photo), photo)

    def corrected(self, job, moves):
        wall, seen = job["wall"], []
        photos = {photo["id"]: photo for _, photo in job["views"] + job["spare"]}
        for key, photo in photos.items() if wall["line"] else ():
            own, camera = Roofline(self.seen(photo).pixels, wall, wall["line"], self.seen(photo).built()), camera_of(photo, moves[key])
            miss = own.lean(camera)[1]
            if disagrees(miss):
                seen.append(((photo["east"], photo["north"]), own.seen(camera)))
            elif np.isfinite(miss):
                return wall
        line = agreed(seen)
        return {**wall, "line": line, "crown": line, "top": max(up for _, up in line)} if line else wall

    def view(self, desk, wall, sight, photo, move):
        seen, fit, rise = self.seen(photo), None, 0
        if wall["line"]:
            rise, miss = Roofline(seen.pixels, wall, wall["line"], seen.built()).lean(camera_of(photo, move))
            if disagrees(miss):
                return None
            fit = round(miss, 2) if np.isfinite(miss) else None
        unsure = fit is None and guesswork(wall, photo)
        margin = 0 if wall["crown"] else MARGIN
        flat, kinds = seen.flat(wall, wall["top"] + margin, DENSITY, move, rise)
        above = crowned(wall["crown"], wall["bottom"], kinds.shape, DENSITY) if wall["crown"] else None
        clear, beyond = (kinds == SKY) | (kinds == NOTHING), None
        if above is not None:
            flat[above], kinds[above], clear[above] = np.nan, SKY, True
        elif wall["line"]:
            clear |= crowned(wall["line"], wall["bottom"], kinds.shape, DENSITY)
            beyond = crowned(wall["line"], wall["bottom"], kinds.shape, DENSITY, OVER if fit is None else SURE)
            kinds[beyond] = SKY
        density, facing = detail(wall, photo)
        picture, color = finish(flat, margin, DENSITY, clear, beyond, grayed(seen.paving(wall, move), flat[kinds == BUILDING]))
        color = daytime(color)
        unread = (np.isfinite(flat[..., 0]) & (kinds == NOTHING)).mean() > UNREAD
        least = PLAIN if unsure else FRONTAL if density >= CLEAR and facing >= STRAIGHT else HOUSE
        if unread or not self.whole(kinds, above, margin, least) and (kinds == GREEN).mean() < LEAFY:
            kinds = Hand(desk).kinds(picture.convert("RGB"))
        known = not distant(wall, photo) and (facing >= FACING or wall["length"] >= LONG or fit is not None)
        whole = known and self.whole(kinds, above, margin, least)
        burnt = float((flat[kinds == BUILDING].max(axis=1, initial=0) >= BURNT).mean()) if whole else 0
        return {"picture": picture, "kinds": kinds, "whole": whole, "burnt": burnt, "facing": facing, "margin": margin, "above": above, "fit": fit, "open": sight, "length": wall["length"], "color": color, "photo": photo, "trust": photo["trust"], "move": move, "rise": rise}

    def whole(self, kinds, above, margin, least):
        body = kinds[round(margin * DENSITY) :]
        body = body if above is None else body[~above]
        return bool((body == BUILDING).mean() >= least and np.isin(body, MOVING).mean() <= PARKED)

    def hang(self, desk, jobs, shifts):
        found = []
        for job in jobs:
            try:
                found.append((job["wall"]["building"], *self.paint(desk, job, shifts)))
            except Exception:
                traceback.print_exc()
        return found

    def paint(self, desk, job, shifts):
        hand, wall = Hand(desk), self.corrected(job, shifts)
        found, tone, views, partial = None, None, [], []
        for choices in (job["views"], job["spare"]):
            seen = [view for sight, photo in choices if (view := self.view(desk, wall, sight, photo, shifts[photo["id"]]))]
            partial += [view for view in seen if not view["whole"]]
            fresh = [view for view in seen if view["whole"]]
            if not fresh:
                continue
            views = views + fresh
            found, color = tidied(hand, hand, views)
            tone = color if found and color else larger(tone, color)
            if found:
                break
        for view in partial if tone is None else []:
            tone = larger(tone, faint(glimpsed(view)) if distant(wall, view["photo"]) else glimpsed(view))
        if not found or not job["views"]:
            return None, tone
        tone = wall_below(found[1], wall["bottom"], wall.get("eave")) or tone
        return {**self.entry(wall, views[found[0]], *found[1:]), "tone": tone}, tone

    def entry(self, wall, chosen, picture, stretch):
        saved(self.file(wall), picture)
        pixels, covers = np.asarray(picture), self.covers.get((wall["building"], wall["edge"]), ())
        span = covered(pixels[..., 3])
        return {
            "building": wall["building"],
            "edge": wall["edge"],
            "view": 0,
            "length": round(wall["length"], 1),
            "tall": round(picture.height / DENSITY, 2),
            "bottom": wall["bottom"],
            "margin": chosen["margin"],
            "crown": wall["crown"],
            "fit": chosen["fit"],
            "color": chosen["color"],
            "photo": chosen["photo"]["id"],
            "credit": chosen["photo"]["credit"],
            "move": [round(float(step), 2) for step in chosen["move"]],
            "rise": round(chosen["rise"], 2),
            "stretch": round(stretch, 3),
            "span": span,
            "reach": reached(pixels[..., 3], span),
            "gain": evened(pixels),
            "shades": [shade(pixels, cover, wall["bottom"]) for cover in covers],
        }

    def sharpen(self, desk, photo, pairs):
        file = self.shelf.original(photo["id"])
        pixels = opened(file)
        file.unlink()
        for wall, entry in pairs:
            with Image.open(self.file(wall)) as base:
                picture, _ = sharper(base, photo, pixels, wall, entry)
            saved(self.file(wall), picture)
        return True


class Hand:
    def __init__(self, desk):
        self.desk, self.finder = desk, self

    def kinds(self, picture):
        labels = self.desk.ask("label", np.asarray(picture.resize((BROAD, TALL), Image.BILINEAR)))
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


def minds():
    from clean import Eraser
    from finder import Finder
    from nearness import Depth

    finder, depth, eraser = Finder(), Depth(), Eraser()
    return {
        "label": finder.read,
        "near": depth.near,
        "fill": eraser.fill,
    }
