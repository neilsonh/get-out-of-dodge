import argparse
import io
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image
from pyproj import Transformer

from align import CLOSE, Roofline, together
from camera import Camera, flatten, offset, upright
from endpoints import PHOTOS
from facade import finish
from walls import Walls, score

ROOT = Path(__file__).parent.parent
FIELDS = (
    "id,computed_geometry,geometry,computed_compass_angle,compass_angle,"
    "computed_rotation,camera_type,camera_parameters,captured_at,quality_score,"
    "width,height,sequence,creator,thumb_original_url,thumb_2048_url"
)
ATTEMPTS = 4
FULL = 500
DEEPEST = 1
CAMERA_HEIGHT = 2.2
DENSITY = 40
MARGIN = 1.5
VIEWS = 5
PER_TRIP = 2
LIKELY = 40
FAR_VIEWS = 3
TILE = 90
SIGHT = 30
NEARBY = 32
SLIDE = 160
SKIPPED = "skipped.json"
DARK = 24
WHOLE = 0.92
YEAR = 365.25 * 86400


def read_token():
    file = ROOT / ".env"
    lines = file.read_text().splitlines() if file.exists() else []
    for line in lines:
        name, _, value = line.partition("=")
        if name.strip() == "MAPILLARY_TOKEN" and value.strip():
            return value.strip().strip("'\"")
    sys.exit("MAPILLARY_TOKEN is missing from .env")


def fetch(url, token=None):
    headers = {"Authorization": f"OAuth {token}"} if token else {}
    for attempt in range(ATTEMPTS):
        try:
            request = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(request, timeout=60) as reply:
                return reply.read()
        except urllib.error.HTTPError as error:
            if token and error.code in (400, 401, 403):
                sys.exit(f"Mapillary refused ({error.code}): {error.read()[:300]}")
            problem = error
        except OSError as error:
            problem = error
        time.sleep(2**attempt)
    raise problem


def list_photos(bounds, token, depth=0):
    query = urllib.parse.urlencode(
        {"fields": FIELDS, "bbox": ",".join(f"{v:.6f}" for v in bounds), "limit": FULL}
    )
    try:
        found = json.loads(fetch(f"{PHOTOS}?{query}", token))["data"]
    except urllib.error.HTTPError as problem:
        if problem.code < 500:
            raise
        if depth >= DEEPEST:
            print(f"skipped a map square the photo service would not list ({problem.code})")
            return []
        found = None
    if found is not None and (len(found) < FULL or depth >= DEEPEST):
        return found
    west, south, east, north = bounds
    across, up = (west + east) / 2, (south + north) / 2
    quarters = [(west, south, across, up), (across, south, east, up), (west, up, across, north), (across, up, east, north)]
    return [item for quarter in quarters for item in list_photos(quarter, token, depth + 1)]


def describe(raw, project, walls):
    spot = raw.get("computed_geometry") or raw["geometry"]
    east, north = project(*spot["coordinates"])
    kind = raw.get("camera_type") or "perspective"
    rotation = raw.get("computed_rotation")
    solved = bool(raw.get("computed_geometry") and rotation and upright(rotation) is not None)
    return {
        "id": raw["id"],
        "east": east,
        "north": north,
        "up": walls.height_at(east, north) + CAMERA_HEIGHT,
        "kind": kind,
        "around": kind in ("spherical", "equirectangular"),
        "lens": raw.get("camera_parameters"),
        "compass": raw.get("computed_compass_angle") or raw.get("compass_angle") or 0,
        "rotation": rotation if solved else None,
        "age": (time.time() - raw["captured_at"] / 1000) / YEAR,
        "quality": raw.get("quality_score") or 0.5,
        "credit": (raw.get("creator") or {}).get("username"),
        "url": raw.get("thumb_original_url"),
        "small": raw.get("thumb_2048_url") or raw.get("thumb_original_url"),
        "trip": raw.get("sequence"),
    }


def choose(wall, photos, walls, most=1):
    ranked = sorted(((score(wall, p), p) for p in photos), key=lambda pair: -pair[0])
    likely = [(value, p) for value, p in ranked if value > 0 and p["url"]][:LIKELY]
    ranked = [(value * walls.open_share(wall, p["east"], p["north"]) ** 2, p) for value, p in likely]
    ranked.sort(key=lambda pair: -pair[0])
    picked, trips = [], {}
    for value, photo in ranked:
        if value <= 0 or len(picked) == most:
            break
        if trips.get(photo["trip"], 0) >= PER_TRIP or not photo["url"]:
            continue
        if walls.clear(wall, photo["east"], photo["north"]):
            picked.append(photo)
            trips[photo["trip"]] = trips.get(photo["trip"], 0) + 1
    return picked


def lead(target, views, best):
    if best == 0:
        return
    first, chosen = views[0], views[best]
    files = [target / f"{entry['building']}-{entry['edge']}-{entry['view']}.webp" for entry in (first, chosen)]
    data = [file.read_bytes() for file in files]
    files[0].write_bytes(data[1])
    files[1].write_bytes(data[0])
    for key in ("fit", "open", "color", "photo", "credit"):
        first[key], chosen[key] = chosen[key], first[key]


def agreed(target, record):
    groups = {}
    for entry in record:
        groups.setdefault((entry["building"], entry["edge"]), []).append(entry)
    for (building, edge), views in groups.items():
        views.sort(key=lambda entry: entry["view"])
        for order, entry in enumerate(views):
            if entry["view"] != order:
                (target / f"{building}-{edge}-{entry['view']}.webp").rename(target / f"{building}-{edge}-{order}.webp")
                entry["view"] = order
        if len(views) < 3:
            continue
        files = [target / f"{building}-{edge}-{entry['view']}.webp" for entry in views]
        flats = [np.asarray(Image.open(file).convert("RGB"), "f4") for file in files]
        apart = np.zeros((len(flats), len(flats)))
        for i in range(len(flats)):
            for j in range(i + 1, len(flats)):
                apart[i, j] = apart[j, i] = np.hypot(*offset(flats[i], flats[j], SLIDE))
        covered = np.array([(flat.sum(axis=2) > DARK).mean() for flat in flats])
        typical = np.nanmedian(np.where(np.eye(len(flats)), np.nan, apart), axis=1)
        best = int(np.argmin(np.where(covered >= WHOLE * covered.max(), typical, np.inf)))
        lead(target, views, best)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("east", type=float)
    parser.add_argument("north", type=float)
    parser.add_argument("--radius", type=float, default=60)
    parser.add_argument("--sharp", type=float, default=150)
    parser.add_argument("--list", action="store_true")
    parser.add_argument("--folder", default="walls")
    parser.add_argument("--keep", action="store_true")
    args = parser.parse_args()
    token = read_token()
    town = ROOT / "towns" / args.name
    file = town / "shapes.json"
    walls = Walls(town, json.loads(file.read_text()) if file.exists() else ())
    with rasterio.open(ROOT / "raw" / args.name / "elevation.tif") as source:
        crs, box = source.crs, source.bounds
    center = (box.left + box.right) / 2, (box.bottom + box.top) / 2
    to_town = Transformer.from_crs(4326, crs, always_xy=True)
    to_world = Transformer.from_crs(crs, 4326, always_xy=True)

    def project(lon, lat):
        x, y = to_town.transform(lon, lat)
        return x - center[0], y - center[1]

    reach = args.radius + 30
    count = int(np.ceil(2 * reach / TILE))
    step = 2 * reach / count
    middles = np.array([np.add(wall["start"], wall["end"]) / 2 for wall in walls.near(args.east, args.north, args.radius)]).reshape(-1, 2)
    squares = [
        (args.east - reach + i * step, args.north - reach + j * step)
        for i in range(count)
        for j in range(count)
    ]
    tiles = [
        to_world.transform_bounds(center[0] + west, center[1] + south, center[0] + west + step, center[1] + south + step)
        for west, south in squares
        if (
            (middles[:, 0] > west - SIGHT)
            & (middles[:, 0] < west + step + SIGHT)
            & (middles[:, 1] > south - SIGHT)
            & (middles[:, 1] < south + step + SIGHT)
        ).any()
    ]
    print(f"{len(tiles)} of {len(squares)} map squares have a street wall", flush=True)
    with ThreadPoolExecutor(3) as pool:
        found = pool.map(lambda tile: list_photos(tile, token), tiles)
        raw = {item["id"]: item for batch in found for item in batch}
    photos = [describe(item, project, walls) for item in raw.values()]
    print(f"{len(photos)} photos, {sum(p['around'] for p in photos)} are 360")
    target = ROOT / "towns" / args.name / args.folder
    kept = json.loads((target / "walls.json").read_text()) if args.keep and (target / "walls.json").exists() else []
    passed = json.loads((target / SKIPPED).read_text()) if args.keep and (target / SKIPPED).exists() else []
    done = {(entry["building"], entry["edge"]) for entry in kept} | {tuple(wall) for wall in passed}
    picks = {}
    cells = {}
    for photo in photos:
        cells.setdefault((photo["east"] // NEARBY, photo["north"] // NEARBY), []).append(photo)
    sharp = set()
    for wall in walls.near(args.east, args.north, args.radius):
        if (wall["building"], wall["edge"]) in done:
            continue
        middle = np.add(wall["start"], wall["end"]) / 2
        column, row = middle // NEARBY
        close = [
            photo
            for i in (-1, 0, 1)
            for j in (-1, 0, 1)
            for photo in cells.get((column + i, row + j), [])
        ]
        center_wall = np.hypot(*(middle - (args.east, args.north))) < args.sharp
        for view, photo in enumerate(choose(wall, close, walls, VIEWS if center_wall else FAR_VIEWS)):
            picks.setdefault(photo["id"], (photo, []))[1].append((view, wall))
            if center_wall:
                sharp.add(photo["id"])
    total = sum(len(group) for _, group in picks.values())
    print(f"{total} wall views, using {len(picks)} different photos", flush=True)
    if args.list:
        return
    target.mkdir(exist_ok=True)
    if not args.keep:
        for old in list(target.glob("*.webp")) + list(target.glob("*.png")) + list(target.glob("*.json")):
            old.unlink()

    def paint(pick):
        photo, group = pick
        try:
            data = fetch(photo["url"] if photo["id"] in sharp else photo["small"])
        except OSError:
            return []
        image = Image.open(io.BytesIO(data)).convert("RGB")
        pixels = np.asarray(image)
        def camera_at(move):
            spot = (photo["east"] + move[0], photo["north"] + move[1], photo["up"])
            return Camera(spot, photo["kind"], photo["lens"], photo["compass"], photo["rotation"])

        def outline(wall):
            shape = walls.shapes_by_wall.get((walls.town["buildings"][wall["building"]]["id"], wall["edge"]))
            return shape and shape["outline"]

        picked = {(wall["building"], wall["edge"]) for _, wall in group}
        seen = [wall for _, wall in group] + [
            wall
            for wall in walls.near(photo["east"], photo["north"], NEARBY)
            if (wall["building"], wall["edge"]) not in picked
            and score(wall, photo) > 0
            and walls.clear(wall, photo["east"], photo["north"])
        ]
        lines = [Roofline(pixels, wall, outline(wall)) for wall in seen if outline(wall)]
        shared = together(lines, camera_at) if lines else None
        result = []
        for view, wall in group:
            camera, fit = camera_at((0, 0)), None
            if outline(wall):
                line = Roofline(pixels, wall, outline(wall))
                move, miss = shared, line.miss(camera_at(shared))
                if miss > CLOSE:
                    continue
                camera, fit = camera_at(move), round(miss, 2)
            flat = flatten(
                pixels,
                camera,
                wall["start"],
                wall["end"],
                wall["bottom"],
                wall["top"] + MARGIN,
                DENSITY,
            )
            front, color = finish(flat, MARGIN, DENSITY)
            front.save(target / f"{wall['building']}-{wall['edge']}-{view}.webp", quality=84)
            result.append(
                {
                    "building": wall["building"],
                    "edge": wall["edge"],
                    "view": view,
                    "length": round(wall["length"], 1),
                    "margin": MARGIN,
                    "bottom": wall["bottom"],
                    "fit": fit,
                    "open": round(walls.open_share(wall, photo["east"], photo["north"]), 2),
                    "color": color,
                    "photo": photo["id"],
                    "credit": photo["credit"],
                }
            )
        return result

    with ThreadPoolExecutor(16) as pool:
        record = [entry for batch in pool.map(paint, picks.values()) for entry in batch]
    agreed(target, record)
    print(f"saved {len(record)} wall views")
    record = sorted(kept + record, key=lambda entry: entry["length"])
    (target / "walls.json").write_text(json.dumps(record))


if __name__ == "__main__":
    main()
