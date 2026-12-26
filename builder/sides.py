import argparse
import io
import json
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

from camera import Camera, flatten, offset
from clean import CLEAR, HALF, SOLID, Cleaner, open_sky
from facade import even_light, finish
from finder import GREEN
from photos import DENSITY, FRAMED, MARGIN, fetch, framed, read_token, survey
from placing import DENSITY as ROUGHLY
from placing import PAD, around, look, nudge, read
from walls import score

ROOT = Path(__file__).parent.parent
LONGEST = 45
SHORTEST = 8
SQUARE = 0.5
AWAY = (1.5, 14)
BEFORE = (-4, 18)
SPOTS = 40
CRISP = 18
LEAST = 4
LOOKS = 10
TRIES = 8
EDGE = 0.4
BUILT = 0.7
LEAFY = 0.15
APART = 2.5
AGREE = 0.5
CHECKED = 20
REACH = 60
WIDTH = 0.8
PAST = 3
MOSTLY = 0.45
ALIKE = 9
DARKEST = 45
FINE = 3
TONES = "sides.json"


def camera_of(photo, move=(0, 0)):
    spot = photo["east"] + move[0], photo["north"] + move[1], photo["up"]
    return Camera(spot, photo["kind"], photo["lens"], photo["compass"], photo["rotation"])


def corners(wall, near, count):
    for far, step in ((False, -1), (True, 1)):
        edges = [(wall["edge"] + step * far_along) % count for far_along in (1, 2)]
        front = next((near[wall["building"], edge] for edge in edges if edge != wall["edge"] and (wall["building"], edge) in near), None)
        if front and abs(np.dot(front["out"], wall["out"])) < SQUARE:
            yield far, front


def position(wall, photo, far):
    start = np.asarray(wall["start"])
    along = np.subtract(wall["end"], start) / wall["length"]
    spot = np.array([photo["east"], photo["north"]]) - start
    past = float(spot @ along)
    return (past - wall["length"] if far else -past), float(spot @ np.asarray(wall["out"]))


def in_frame(wall, photo, spots):
    ground = np.asarray(wall["start"]) + spots[:, None] * np.subtract(wall["end"], wall["start"])
    width, height = photo["size"]
    inside = np.ones(len(spots), bool)
    for up in (wall["bottom"] + 1, wall["top"]):
        x, y = camera_of(photo).pixels(np.column_stack([ground, np.full(len(spots), up)]), width, height)
        inside &= np.isfinite(x) & np.isfinite(y) & (y >= 0) & (y < height) & (photo["around"] | ((x >= 0) & (x < width)))
    return inside


def stretch(wall, photo, walls, far):
    past, away = position(wall, photo, far)
    if not (AWAY[0] < away < AWAY[1] and BEFORE[0] < past < BEFORE[1] and photo["url"]):
        return 0.0
    steps = (np.arange(SPOTS) + 0.5) / SPOTS
    spots = 1 - steps if far else steps
    scale = photo["size"][0] / (2 * np.pi) if photo["around"] else photo["size"][0] * WIDTH
    fine = scale * away / ((steps * wall["length"] + past) ** 2 + away**2) >= CRISP
    fine &= in_frame(wall, photo, spots)
    fine &= [walls.open_at(wall, photo["east"], photo["north"], spot) for spot in spots]
    return 1.0 if fine.all() else float(np.argmin(fine)) / SPOTS


def seen_edge(finder, pixels, camera, wall, far, share):
    picture, empty, top = around(pixels, camera, wall)
    kinds = finder.kinds(Image.fromarray(picture))
    strength, _ = read(picture, empty, kinds, top)
    corner = int((PAD + (wall["length"] if far else 0)) * ROUGHLY)
    reach = round(0.8 * ROUGHLY)
    count = int(share * wall["length"] * ROUGHLY)
    part = slice(corner - count, corner) if far else slice(corner, corner + count)
    face = kinds[int((top - wall["top"]) * ROUGHLY) + 4 : -6, part]
    edge = float(strength[max(0, corner - reach) : corner + reach + 1].max())
    return edge >= EDGE and np.isin(face, SOLID).mean() >= BUILT and (face == GREEN).mean() < LEAFY


def ending(flat, far, count):
    return flat[:, -count:] if far else flat[:, :count]


def agree(views, wall, far):
    gaps = []
    for number, (share, photo, flat) in enumerate(views):
        for other, second, beside in views[number + 1 :]:
            if np.hypot(photo["east"] - second["east"], photo["north"] - second["north"]) < APART:
                continue
            count = int(min(share, other) * wall["length"] * CHECKED)
            gaps.append(np.hypot(*offset(ending(flat, far, count), ending(beside, far, count), REACH)) / CHECKED)
    return bool(gaps) and float(np.median(gaps)) <= AGREE


def tone(finder, flat, wall, far, share):
    side = ending(flat, far, int(share * flat.shape[1]))[round((MARGIN + 0.3) * CHECKED) : -round(0.6 * CHECKED)]
    past = PAST * CHECKED
    side = side[:, :-past] if far else side[:, past:]
    if min(side.shape[:2]) < PAST * CHECKED / 2:
        return None
    face = ndimage.binary_erosion(np.isin(finder.kinds(Image.fromarray(side.astype("uint8"))), SOLID), iterations=FINE)
    if face.mean() < MOSTLY or np.median(side[face]) < DARKEST:
        return None
    light = side.mean(axis=2)
    grain = np.median(np.abs(light - ndimage.gaussian_filter(light, FINE))[face]) / np.median(light[face])
    lit = even_light(np.where(face[..., None], side, np.nan))
    return np.median(side[face], axis=0), np.median(lit[face], axis=0), float(grain)


def outdoors(color):
    red, green, blue = color
    return bool((green > red * 0.88 and green > blue * 1.3) or blue > red * 1.25)


def shared_tone(found):
    spots = [spot for spot, _ in found]
    apart = max((np.hypot(*np.subtract(a, b)) for a in spots for b in spots), default=0)
    if apart < APART:
        return None
    seen = np.array([color for _, (color, _, _) in found])
    if np.abs(seen - np.median(seen, axis=0)).mean() > ALIKE:
        return None
    color = np.median([lit for _, (_, lit, _) in found], axis=0)
    if outdoors(color):
        return None
    return "#%02x%02x%02x" % tuple(int(value) for value in color), round(float(np.median([grain for _, (_, _, grain) in found])), 3)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("east", type=float)
    parser.add_argument("north", type=float)
    parser.add_argument("--radius", type=float, default=150)
    args = parser.parse_args()
    started = time.time()
    target = ROOT / "towns" / args.name / "walls"
    record = [entry for entry in json.loads((target / "walls.json").read_text()) if not entry.get("side")]
    have = {(entry["building"], entry["edge"]) for entry in record}
    walls, photos = survey(args.name, args.east, args.north, args.radius, read_token())
    spots = np.array([[photo["east"], photo["north"]] for photo in photos]).reshape(-1, 2)
    near = {(wall["building"], wall["edge"]): wall for wall in walls.near(args.east, args.north, args.radius)}
    cleaner = Cleaner()
    finder = cleaner.finder
    held, moves = {}, {}

    def pixels(photo, size="small"):
        key = photo["id"], size
        if key not in held:
            try:
                held[key] = np.asarray(Image.open(io.BytesIO(fetch(photo[size]))).convert("RGB"))
            except OSError:
                held[key] = None
        return held[key]

    def gather(wanted):
        with ThreadPoolExecutor(16) as pool:
            list(pool.map(pixels, {photo["id"]: photo for photo in wanted}.values()))

    def facing(front):
        middle = np.add(front["start"], front["end"]) / 2
        close = [photos[i] for i in np.flatnonzero(np.hypot(*(spots - middle).T) < LONGEST)]
        good = [p for p in close if score(front, p) > 0 and framed(front, p) >= FRAMED and walls.clear(front, p["east"], p["north"])]
        return sorted(good, key=lambda photo: -score(front, photo))[:LOOKS]

    def lined(front):
        key = front["building"], front["edge"]
        if key not in moves:
            good = fronts[key][1]
            move = nudge([look(finder, pixels(p), camera_of(p), front) for p in good if pixels(p) is not None])
            moves[key] = None if move is None else np.asarray(front["out"]) * move[0] + np.subtract(front["end"], front["start"]) / front["length"] * move[1]
        return moves[key]

    options, fronts = {}, {}
    for key, wall in near.items():
        if key in have or wall["length"] < SHORTEST or not len(spots):
            continue
        for far, front in corners(wall, near, len(walls.town["buildings"][wall["building"]]["points"])):
            corner = np.asarray(wall["end"] if far else wall["start"])
            close = [photos[i] for i in np.flatnonzero(np.hypot(*(spots - corner).T) < np.hypot(AWAY[1], BEFORE[1]))]
            good = [(share, photo) for photo in close if (share := stretch(wall, photo, walls, far)) * wall["length"] >= LEAST]
            if good:
                options.setdefault(key, []).append((far, front, sorted(good, key=lambda option: -option[0])[:TRIES]))
                fronts.setdefault((front["building"], front["edge"]), (front, facing(front)))
    gather([photo for _, good in fronts.values() for photo in good])
    gather([photo for ends in options.values() for _, _, good in ends for _, photo in good])

    added, tones = [], []
    for key, ends in options.items():
        wall, best = near[key], None
        shades = []
        for far, front, good in ends:
            move = lined(front)
            found = []
            for share, photo in good:
                if pixels(photo) is not None:
                    flat = flatten(pixels(photo), camera_of(photo, (0, 0) if move is None else move), wall["start"], wall["end"], wall["bottom"], wall["top"] + MARGIN, CHECKED)
                    if shade := tone(finder, np.nan_to_num(flat), wall, far, share):
                        found.append(((photo["east"], photo["north"]), shade))
            if shade := shared_tone(found):
                shades.append((len(found), shade, far))
            if move is None:
                continue
            views = []
            for share, photo in good:
                small = pixels(photo)
                if small is None or not seen_edge(finder, small, camera_of(photo, lined(front)), wall, far, share):
                    continue
                flat = flatten(small, camera_of(photo, lined(front)), wall["start"], wall["end"], wall["bottom"], wall["top"] + MARGIN, CHECKED)
                views.append((share, photo, np.nan_to_num(flat)))
            if agree(views, wall, far) and (best is None or views[0][0] > best[0]):
                best = views[0][0], views[0][1], far, lined(front)
        if not best or pixels(best[1], "url") is None:
            if shades:
                color, grain = max(shades)[1]
                tones.append({"building": key[0], "edge": key[1], "color": color, "grain": grain})
            continue
        share, photo, far, move = best
        beyond = next((shade for _, shade, end in shades if end != far), None)
        flat = flatten(pixels(photo, "url"), camera_of(photo, move), wall["start"], wall["end"], wall["bottom"], wall["top"] + MARGIN, DENSITY)
        count = int(share * flat.shape[1])
        first = flat.shape[1] - count if far else 0
        front, color = finish(flat[:, first : first + count], MARGIN, DENSITY)
        picture = front.convert("RGB")
        _, _, mask, sky, *_ = cleaner.read(picture, MARGIN, None)
        if mask.mean() >= CLEAR:
            picture = cleaner.erase(picture, mask)
        clear = open_sky(np.asarray(front.getchannel("A")) < HALF, sky)
        picture.putalpha(Image.fromarray(np.where(clear, 0, 255).astype("uint8")))
        whole = Image.new("RGBA", flat.shape[1::-1])
        whole.paste(picture, (first, 0))
        whole.save(target / f"{key[0]}-{key[1]}-0.webp", quality=84)
        length = wall["length"]
        added.append(
            {
                "building": key[0],
                "edge": key[1],
                "view": 0,
                "length": round(length, 1),
                "margin": MARGIN,
                "bottom": wall["bottom"],
                "fit": None,
                "color": beyond[0] if beyond else color,
                "grain": beyond[1] if beyond else 0,
                "photo": photo["id"],
                "credit": photo["credit"],
                "clean": True,
                "relief": True,
                "side": True,
                "span": [round(first / DENSITY, 2), round((first + count) / DENSITY, 2)],
            }
        )
    record = sorted(record + added, key=lambda entry: entry["length"])
    (target / "walls.json").write_text(json.dumps(record))
    (target / TONES).write_text(json.dumps(tones))
    print(f"{len(added)} side walls from their ends, {len(tones)} more colored from them, {time.time() - started:.0f}s")


if __name__ == "__main__":
    main()
