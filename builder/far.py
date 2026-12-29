import json
import math
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.errors import RasterioIOError
from rasterio.transform import from_bounds
from rasterio.vrt import WarpedVRT
from scipy import ndimage

from area import Area
from endpoints import AERIAL_SEARCH, ELEVATION_FILES, SATELLITE, SATELLITE_TOKEN
from zoom import zoomed

SPANS = {"near": 16000, "wide": 80000}
SIDE = 1000
CLOUDY = 8
SUMMER = ("06", "07", "08", "09")
MOST = 10
EMPTY = -9999
QUICK = {"GDAL_DISABLE_READDIR_ON_OPEN": "EMPTY_DIR", "GDAL_HTTP_MAX_RETRY": 3, "GDAL_HTTP_RETRY_DELAY": 1}


def squares(area):
    west, south, east, north = area.degrees
    return [
        f"n{top:02d}w{-left:03d}"
        for top in range(math.floor(south) + 1, math.floor(north) + 2)
        for left in range(math.floor(west), math.floor(east) + 1)
    ]


def warped(link, area, side, blank):
    transform = from_bounds(*area.meters, side, side)
    with rasterio.Env(**QUICK), zoomed(link, area.size / side) as source:
        with WarpedVRT(source, crs=area.epsg, transform=transform, width=side, height=side, resampling=Resampling.bilinear, nodata=blank) as view:
            return view.read()


def filled(ground):
    missing = np.isnan(ground)
    if missing.all():
        raise RuntimeError("no land here")
    if not missing.any():
        return ground
    rows, columns = ndimage.distance_transform_edt(missing, return_distances=False, return_indices=True)
    return ground[rows, columns]


def land(area, pool):
    def read(square):
        try:
            return warped(ELEVATION_FILES.format(square=square), area, SIDE, EMPTY)[0]
        except RasterioIOError:
            return None

    ground = np.full((SIDE, SIDE), np.nan, "f4")
    for piece in pool.map(read, squares(area)):
        if piece is not None:
            ground = np.where(np.isnan(ground) & (piece > EMPTY / 2), piece, ground)
    return filled(ground)


def ask(request):
    with urllib.request.urlopen(request, timeout=60) as reply:
        return json.loads(reply.read())


def clearest(scenes):
    kept = {}
    for scene in sorted(scenes, key=lambda scene: scene["properties"]["eo:cloud_cover"]):
        if scene["properties"]["datetime"][5:7] in SUMMER:
            kept.setdefault(scene["properties"]["s2:mgrs_tile"], []).append(scene)
    ranked = [group[turn] for turn in range(2) for group in kept.values() if len(group) > turn]
    return [scene["assets"]["visual"]["href"] for scene in ranked[:MOST]]


def scenes(area):
    search = {
        "collections": [SATELLITE],
        "bbox": area.degrees,
        "limit": 250,
        "query": {"eo:cloud_cover": {"lt": CLOUDY}},
        "sortby": [{"field": "datetime", "direction": "desc"}],
    }
    headers = {"content-type": "application/json"}
    return clearest(ask(urllib.request.Request(AERIAL_SEARCH, json.dumps(search).encode(), headers))["features"])


def colors(area, links, token, pool):
    side = SIDE * 2
    found = np.zeros((3, side, side), "uint8")
    for piece in pool.map(lambda link: warped(f"{link}?{token}", area, side, 0), links):
        found = np.where(found.max(axis=0) == 0, piece, found)
    return found


def pull_far(area, folder):
    areas = {name: Area(area.lon, area.lat, span) for name, span in SPANS.items()}
    token = ask(SATELLITE_TOKEN)["token"]
    links = scenes(areas["wide"])
    with ThreadPoolExecutor(8) as outer, ThreadPoolExecutor(8) as inner:
        ground = {name: outer.submit(land, spot, inner) for name, spot in areas.items()}
        seen = {name: outer.submit(colors, spot, links, token, inner) for name, spot in areas.items()}
        layers = {f"{name}_ground": job.result() for name, job in ground.items()}
        layers |= {f"{name}_color": job.result() for name, job in seen.items()}
    np.savez(folder / "far.npz", **layers)
    missing = (layers["wide_color"].max(axis=0) == 0).mean()
    return f"{len(links)} satellite photos, {missing:.1%} without color"
