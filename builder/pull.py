import argparse
import json
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from pathlib import Path

import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.errors import RasterioIOError
from rasterio.transform import from_bounds
from rasterio.vrt import WarpedVRT
from rasterio.windows import Window

from area import Area
from endpoints import (
    AERIAL_SEARCH,
    AERIAL_TOKEN,
    ELEVATION,
    ELEVATION_FILES,
)
from far import pull_far, squares
from overture import connect, files
from settled import COARSE, settled
from zoom import CRISP, zoomed

ATTEMPTS = 5
PIECES = 5
YEARS_BACK = 3
QUICK = {"GDAL_DISABLE_READDIR_ON_OPEN": "EMPTY_DIR", "CPL_VSIL_CURL_CHUNK_SIZE": 524288, "GDAL_HTTP_MAX_RETRY": 3, "GDAL_HTTP_RETRY_DELAY": 1}
LAYERS = "building", "building_part", "segment", "place", "water", "land_use", "infrastructure"
FRINGE = 4000


def pull_layer(area, layer, folder, saved=None):
    west, south, east, north = area.degrees
    target = folder / f"{saved or layer}.parquet"
    db = connect()
    db.execute(
        f"""COPY (
            SELECT * FROM read_parquet({files(db, layer, area.degrees)})
            WHERE bbox.xmin <= {east} AND bbox.xmax >= {west}
              AND bbox.ymin <= {north} AND bbox.ymax >= {south}
        ) TO '{target}' (FORMAT parquet, GEOPARQUET_VERSION 'V2')"""
    )
    return db.execute(f"SELECT count(*) FROM '{target}'").fetchone()[0]


def fetch(request, attempts=ATTEMPTS, patience=60):
    for attempt in range(attempts):
        try:
            with urllib.request.urlopen(request, timeout=patience) as reply:
                return reply.read()
        except OSError as error:
            problem = error
        time.sleep(2**attempt)
    raise problem


def pull_coarse_elevation(area, folder):
    transform = from_bounds(*area.meters, area.size, area.size)
    ground = np.full((area.size, area.size), np.nan, "f4")
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"):
        for square in squares(area):
            try:
                with rasterio.open(ELEVATION_FILES.format(square=square)) as source:
                    with WarpedVRT(source, crs=area.epsg, transform=transform, width=area.size, height=area.size, resampling=Resampling.bilinear, nodata=-9999) as view:
                        piece = view.read(1)
            except RasterioIOError:
                continue
            ground = np.where(np.isnan(ground) & (piece > -9000), piece, ground)
    if np.isnan(ground).all():
        raise RuntimeError("no elevation here")
    if np.isnan(ground).any():
        ground = np.where(np.isnan(ground), np.nanmin(ground), ground)
    with rasterio.open(folder / "elevation.tif", "w", driver="GTiff", width=area.size, height=area.size, count=1, dtype="float32", crs=area.epsg, transform=transform) as target:
        target.write(ground, 1)
    return f"{area.size}x{area.size}, coarse"


def pull_elevation(area, folder):
    try:
        return pull_fine_elevation(area, folder)
    except (OSError, RuntimeError):
        return pull_coarse_elevation(area, folder)


def pull_fine_elevation(area, folder):
    query = urllib.parse.urlencode(
        {
            "bbox": ",".join(map(str, area.meters)),
            "bboxSR": area.epsg,
            "imageSR": area.epsg,
            "size": f"{area.size},{area.size}",
            "format": "tiff",
            "pixelType": "F32",
            "interpolation": "RSP_BilinearInterpolation",
            "f": "image",
        }
    )
    data = fetch(f"{ELEVATION}?{query}", 2, 25)
    if data[:2] not in (b"II", b"MM"):
        raise RuntimeError(data[:300])
    (folder / "elevation.tif").write_bytes(data)
    return f"{area.size}x{area.size}"


def photos_by_year(area):
    search = {
        "collections": ["naip"],
        "bbox": area.degrees,
        "limit": 100,
        "sortby": [{"field": "datetime", "direction": "desc"}],
    }
    request = urllib.request.Request(
        AERIAL_SEARCH,
        json.dumps(search).encode(),
        {"content-type": "application/json"},
    )
    photos = json.loads(fetch(request))["features"]
    if not photos:
        raise RuntimeError("no aerial photos here")
    years = {}
    for photo in photos:
        years.setdefault(photo["properties"]["datetime"][:4], []).append(photo["assets"]["image"]["href"])
    return [years[year] for year in sorted(years, reverse=True)]


def photographed(area, links, token, side, rows=None, columns=None, pieces=PIECES, share=CRISP):
    transform = from_bounds(*area.meters, side, side)
    rows, columns = rows or slice(0, side), columns or slice(0, side)
    pixels = np.zeros((4, rows.stop - rows.start, columns.stop - columns.start), "uint8")
    step = side // pieces
    windows = [
        Window(column, row, min(step, columns.stop - column), min(step, rows.stop - row))
        for row in range(rows.start, rows.stop, step)
        for column in range(columns.start, columns.stop, step)
    ]

    def read(link, window):
        with rasterio.Env(**QUICK), zoomed(f"{link}?{token}", area.size / side, share) as photo:
            with WarpedVRT(photo, crs=area.epsg, transform=transform, width=side, height=side, resampling=Resampling.bilinear, nodata=0) as view:
                return view.read(window=window)

    def fill(window):
        top, left = window.row_off - rows.start, window.col_off - columns.start
        spot = pixels[:, top : top + window.height, left : left + window.width]
        for link in links:
            empty = spot.max(axis=0) == 0
            if not empty.any():
                return
            spot[:, empty] = read(link, window)[:, empty]

    with ThreadPoolExecutor(8) as pool:
        list(pool.map(fill, windows))
    return pixels


def shrunk(pixels):
    bands, high, wide = pixels.shape
    return pixels.reshape(bands, high // COARSE, COARSE, wide // COARSE, COARSE).mean((2, 4)).astype("uint8")


def earlier(area, years, token, side, pool):
    asked = []

    def glance(turn):
        if not asked:
            asked.extend(pool.submit(photographed, area, links, token, side // COARSE, pieces=1, share=1) for links in years)
        return asked[turn].result()

    return [(partial(glance, turn), partial(photographed, area, links, token, side)) for turn, links in enumerate(years)]


def pull_aerial(area, folder):
    token = json.loads(fetch(AERIAL_TOKEN))["token"]
    side = area.size * 2
    newest, *older = photos_by_year(area)
    pixels = photographed(area, newest, token, side)

    note = ""
    try:
        with ThreadPoolExecutor(YEARS_BACK) as pool:
            pixels, mended = settled(pixels, earlier(area, older[:YEARS_BACK], token, side, pool), shrunk)
        note = f", {mended} square metres of digging replaced"
    except (OSError, RasterioIOError) as problem:
        note = f", older photos unread: {type(problem).__name__}"
    with rasterio.open(
        folder / "aerial.tif",
        "w",
        driver="GTiff",
        width=side,
        height=side,
        count=4,
        dtype="uint8",
        crs=area.epsg,
        transform=from_bounds(*area.meters, side, side),
    ) as target:
        target.write(pixels)
    missing = (pixels.max(axis=0) == 0).mean()
    return f"{side}x{side}, {missing:.1%} missing, from {newest[0].split('/')[-1]}{note}"


def pull_outskirts(area, folder):
    return pull_layer(Area(area.lon, area.lat, FRINGE), "building", folder, "outskirts")


IMAGES = {"elevation": pull_elevation, "aerial": pull_aerial, "far": pull_far, "outskirts": pull_outskirts}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("lon", type=float)
    parser.add_argument("lat", type=float)
    parser.add_argument("--size", type=int, default=1600)
    parser.add_argument("--only", choices=[*LAYERS, *IMAGES])
    args = parser.parse_args()
    area = Area(args.lon, args.lat, args.size)
    folder = Path(__file__).parent.parent / "raw" / args.name
    folder.mkdir(parents=True, exist_ok=True)
    if args.only:
        start = time.time()
        if args.only in IMAGES:
            result = IMAGES[args.only](area, folder)
        else:
            result = pull_layer(area, args.only, folder)
        print(f"{args.only}: {result} in {time.time() - start:.0f}s", flush=True)
        return
    jobs = [
        subprocess.Popen([sys.executable, __file__, *sys.argv[1:], "--only", part])
        for part in [*LAYERS, *IMAGES]
    ]
    if any([job.wait() for job in jobs]):
        sys.exit("some layers failed")


if __name__ == "__main__":
    main()
