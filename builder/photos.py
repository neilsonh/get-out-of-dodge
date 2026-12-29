import argparse
import json
import math
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import rasterio
import shapely
from pyproj import Transformer
from scipy.spatial.transform import Rotation
from shapely import wkb

from align import CLOSE
from area import Area
from camera import upright
from endpoints import PHOTO, PHOTOS
from home import KEY, ROOT, quoted
from overture import local
from walls import Walls

FIELDS = (
    "id,computed_geometry,geometry,computed_compass_angle,compass_angle,"
    "computed_rotation,camera_type,camera_parameters,captured_at,quality_score,"
    "width,height,sequence,creator,thumb_original_url,thumb_2048_url"
)
ATTEMPTS = 4
FULL, NEARLY = 2000, 0.9
CROWDED = 5000
DEEPEST = 2
HANDS, LISTING = 12, 60
CAMERA_HEIGHT = 2.2
DENSITY = 20
MARGIN = 1.5
TRUSTED = 24
SMALLEST = 0.4
CLEAN, HOPELESS, ALONE = 0.65, 0.3, 0.5
UNMOVED = 5e-7
TILE = 180
SIGHT = 60
REACH = 1130
LISTED = "photos.json"
FRESH = 21 * 86400
YEAR = 365.25 * 86400
SATELLITE, SURVEY, EPOCH = 7912, 6319, 2020


def read_token():
    lines = KEY.read_text().splitlines() if KEY.exists() else []
    for line in lines:
        name, _, value = line.partition("=")
        if name.strip() == "MAPILLARY_TOKEN" and value.strip():
            return value.strip().strip("'\"")
    sys.exit("MAPILLARY_TOKEN is missing from .env")


def fetch(url, token=None, patient=True):
    headers = {"Authorization": f"OAuth {token}"} if token else {}
    for attempt in range(ATTEMPTS):
        try:
            request = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(request, timeout=60) as reply:
                return reply.read()
        except urllib.error.HTTPError as error:
            if error.code != 429 and (error.code < 500 or not patient):
                raise
            problem = error
        except OSError as error:
            if not patient:
                raise
            problem = error
        time.sleep(2**attempt)
    raise problem


def ask_square(service, wanted, bounds, token, last):
    query = urllib.parse.urlencode({**wanted, "bbox": ",".join(f"{v:.6f}" for v in bounds), "limit": FULL})
    try:
        return json.loads(fetch(f"{service}?{query}", token, last))["data"]
    except urllib.error.HTTPError as problem:
        if problem.code < 500:
            sys.exit(f"Mapillary refused ({problem.code}): {problem.read()[:300]}")
        if last:
            print(f"skipped a map square the photo service would not list ({problem.code})")
            return []
    except OSError:
        if last:
            raise
    return None


def quarters(bounds):
    west, south, east, north = bounds
    across, up = (west + east) / 2, (south + north) / 2
    return [(west, south, across, up), (across, south, east, up), (west, up, across, north), (across, up, east, north)]


def list_squares(service, wanted, squares, token, seconds=np.inf):
    until, found = time.monotonic() + seconds, []

    def look(bounds, depth, needed):
        if not needed and time.monotonic() > until:
            return None
        return ask_square(service, wanted, bounds, token, depth >= DEEPEST)

    with ThreadPoolExecutor(HANDS) as pool:
        asked = [(bounds, True) for bounds in squares]
        for depth in range(DEEPEST + 1):
            answers = list(pool.map(lambda ask: look(ask[0], depth, ask[1]), asked))
            found += [item for answer in answers for item in answer or ()]
            crowded = [(bounds, answer is None and needed) for (bounds, needed), answer in zip(asked, answers) if answer is None or len(answer) >= FULL * NEARLY]
            asked = [(quarter, needed) for bounds, needed in crowded for quarter in quarters(bounds)]
    return found


def lean_of(crs, lon, lat):
    east, north = Transformer.from_crs(4326, crs, always_xy=True).transform([lon, lon], [lat, lat + 0.001])
    return math.degrees(math.atan2(east[1] - east[0], north[1] - north[0]))


def projection(crs, center):
    to_town = Transformer.from_crs(4326, crs, always_xy=True)
    to_survey = Transformer.from_crs(SATELLITE, SURVEY, always_xy=True)

    def project(lon, lat):
        x, y = to_town.transform(*to_survey.transform(lon, lat, 0, EPOCH)[:2])
        return x - center[0], y - center[1]

    return project


def turned(rotation, lean):
    return (Rotation.from_rotvec(rotation) * Rotation.from_euler("z", lean, degrees=True)).as_rotvec().tolist()


def trusted(raw, around):
    said, solved, quality = raw.get("geometry"), raw.get("computed_geometry"), raw.get("quality_score")
    share = 1.0 if quality is None else float(np.clip((quality - HOPELESS) / (CLEAN - HOPELESS), 0, 1))
    alone = not solved or bool(said) and np.abs(np.subtract(said["coordinates"], solved["coordinates"])).max() < UNMOVED
    return share * ALONE if alone and not around else share


def describe(raw, project, walls, lean=0):
    spot = raw.get("computed_geometry") or raw["geometry"]
    east, north = project(*spot["coordinates"])
    kind = raw.get("camera_type") or "perspective"
    around = kind in ("spherical", "equirectangular")
    rotation = raw.get("computed_rotation")
    solved = bool(raw.get("computed_geometry") and rotation and upright(rotation) is not None)
    return {
        "id": raw["id"],
        "east": east,
        "north": north,
        "up": walls.height_at(east, north) + CAMERA_HEIGHT,
        "kind": kind,
        "around": around,
        "lens": raw.get("camera_parameters"),
        "compass": (raw.get("computed_compass_angle") or raw.get("compass_angle") or 0) + lean,
        "rotation": turned(rotation, lean) if solved else None,
        "age": (time.time() - (raw.get("captured_at") or 0) / 1000) / YEAR,
        "quality": raw.get("quality_score") or 0.5,
        "trust": trusted(raw, around),
        "credit": (raw.get("creator") or {}).get("username"),
        "url": raw.get("thumb_original_url"),
        "small": raw.get("thumb_2048_url") or raw.get("thumb_original_url"),
        "trip": raw.get("sequence"),
        "size": (raw.get("width") or 4, raw.get("height") or 3),
    }


def disagrees(miss):
    return CLOSE < miss < np.inf


def guesswork(wall, photo):
    away = float(np.hypot(*np.subtract((photo["east"], photo["north"]), np.add(wall["start"], wall["end"]) / 2)))
    return away > TRUSTED and wall["length"] < away * SMALLEST


def link(key):
    found = json.loads(fetch(f"{PHOTO.format(photo=key)}?fields=thumb_original_url", read_token()))
    return found.get("thumb_original_url")


def placed(name, size):
    ground = ROOT / "raw" / name / "elevation.tif"
    if ground.exists():
        with rasterio.open(ground) as source:
            box = source.bounds
            return source.crs, ((box.left + box.right) / 2, (box.bottom + box.top) / 2)
    place = json.loads((ROOT / "towns" / name / "place.json").read_text())
    area = Area(place["lon"], place["lat"], size)
    return area.epsg, area.center


def listed(name, crs, center, middles):
    file = ROOT / "raw" / name / LISTED
    if file.exists() and time.time() - file.stat().st_mtime < FRESH:
        return json.loads(file.read_text())["photos"]
    to_world = Transformer.from_crs(crs, 4326, always_xy=True)
    reach = REACH + SIGHT
    count = int(np.ceil(2 * reach / TILE))
    step = 2 * reach / count
    corners = -reach + step * np.arange(count)
    squares = [(west, south) for west in corners for south in corners if (np.abs(middles - (west + step / 2, south + step / 2)) < step / 2 + SIGHT).all(axis=1).any()]
    squares.sort(key=lambda square: math.hypot(square[0] + step / 2, square[1] + step / 2))
    tiles = [to_world.transform_bounds(center[0] + west, center[1] + south, center[0] + west + step, center[1] + south + step) for west, south in squares]
    raw = {item["id"]: item for item in list_squares(PHOTOS, {"fields": FIELDS}, tiles, read_token(), LISTING)}
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(json.dumps({"photos": raw}))
    return raw


def around(items, to_world, spot, reach):
    west, south, east, north = to_world.transform_bounds(spot[0] - reach, spot[1] - reach, spot[0] + reach, spot[1] + reach)
    spots = [(item.get("computed_geometry") or item["geometry"])["coordinates"] for item in items]
    return [item for item, (lon, lat) in zip(items, spots) if west <= lon <= east and south <= lat <= north]


def surveyed(name, reach=np.inf):
    town = ROOT / "towns" / name
    file = town / "shapes.json"
    walls = Walls(town, json.loads(file.read_text()) if file.exists() else ())
    crs, center = placed(name, walls.town["size"])
    project = projection(crs, center)
    to_world = Transformer.from_crs(crs, 4326, always_xy=True)
    lean = lean_of(crs, *to_world.transform(*center))
    middles = np.array([np.add(wall["start"], wall["end"]) / 2 for wall in walls.near(0, 0, REACH)]).reshape(-1, 2)
    items = [item for item in listed(name, crs, center, middles).values() if item.get("computed_geometry") or item.get("geometry")]
    crowded = len(items) > CROWDED and reach < REACH
    if crowded:
        x, z = walls.town.get("start", (0, 0))
        items = around(items, to_world, (center[0] + x, center[1] - z), reach)
    return walls, [describe(item, project, walls, lean) for item in items], crowded


def survey(name):
    return surveyed(name)[:2]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("lon", type=float)
    parser.add_argument("lat", type=float)
    parser.add_argument("--size", type=int, default=1600)
    args = parser.parse_args()
    area = Area(args.lon, args.lat, args.size)
    db = local()
    rows = db.execute(f"SELECT ST_AsWKB(geometry) FROM {quoted(ROOT / 'raw' / args.name / 'building.parquet')}").fetchall()
    spots = shapely.get_coordinates(shapely.centroid([wkb.loads(bytes(row[0])) for row in rows]))
    to_town = Transformer.from_crs(4326, area.epsg, always_xy=True)
    middles = np.column_stack(to_town.transform(*spots.T)) - area.center if len(spots) else np.empty((0, 2))
    found = listed(args.name, area.epsg, area.center, middles)
    print(f"{len(found)} photos")


if __name__ == "__main__":
    main()
