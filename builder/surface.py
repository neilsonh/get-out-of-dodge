import json
import re
import urllib.parse
import zipfile
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import rasterio
import shapely
from pyproj import Transformer
from rasterio.enums import Resampling
from rasterio.transform import from_bounds
from rasterio.vrt import WarpedVRT

from endpoints import UTAH_SURFACES, UTAH_TILES

UTAH = shapely.box(-114.06, 36.99, -109.04, 42.01)
FINE = 0.5
RASTERS = ".tif", ".img"
FILLED = 0.9
DEEPEST, TALLEST = -5, 600


def asked(service, shape, kind, fields, where="1=1"):
    query = {"f": "json", "where": where, "geometry": shape, "geometryType": kind, "spatialRel": "esriSpatialRelIntersects", "inSR": 4326, "outFields": fields, "returnGeometry": "false"}
    return f"{service}/query?{urllib.parse.urlencode(query)}"


def rows(reply):
    return [found["attributes"] for found in json.loads(reply).get("features", [])]


def year(text):
    years = re.findall(r"(?:19|20)\d\d", text or "")
    return max(map(int, years), default=0)


def newest(surveys):
    fine = [
        one
        for one in surveys
        if "DSM" in (one["Product"] or "") and float(re.match(r"[\d.]+", one["Resolution"] or "9")[0]) <= FINE and (one["FTP_Path"] or "").startswith("http")
    ]
    return sorted(fine, key=lambda one: -year(one["Year_Collected"]))


def raster_in(archive):
    with zipfile.ZipFile(archive) as packed:
        inside = next(name for name in packed.namelist() if name.lower().endswith(RASTERS))
    return f"/vsizip/{archive}/{inside}"


def laid(sources, bounds, crs, side):
    surface = np.full((side, side), np.nan, "f4")
    grid = {"crs": crs, "transform": from_bounds(*bounds, side, side), "width": side, "height": side, "resampling": Resampling.nearest, "nodata": np.nan, "dtype": "float32"}
    for path in sources:
        with rasterio.open(path) as source, WarpedVRT(source, src_nodata=source.nodata, **grid) as view:
            piece = view.read(1)
        surface = np.where(np.isfinite(surface), surface, piece)
    return surface


def above(surface, ground):
    repeat = surface.shape[0] // ground.shape[0]
    height = surface - ground.repeat(repeat, 0).repeat(repeat, 1)
    height[(height < DEEPEST) | (height > TALLEST)] = np.nan
    return height


def utah(folder, store, fetch, side):
    with rasterio.open(folder / "elevation.tif") as source:
        ground, bounds, crs = source.read(1), source.bounds, source.crs
    west, south, east, north = Transformer.from_crs(crs, 4326, always_xy=True).transform_bounds(*bounds)
    middle = (west + east) / 2, (south + north) / 2
    if not UTAH.contains(shapely.Point(middle)):
        return
    surveys = rows(fetch(asked(UTAH_SURFACES, f"{middle[0]},{middle[1]}", "esriGeometryPoint", "Product,Resolution,Year_Collected,Tile_Index,FTP_Path,Project_Name")))
    for survey in newest(surveys):
        where = f"TILE_INDEX='{survey['Tile_Index']}'"
        tiles = rows(fetch(asked(UTAH_TILES, f"{west},{south},{east},{north}", "esriGeometryEnvelope", "TILE,PATH,EXT", where)))

        def save(tile):
            kept = store / f"{tile['TILE']}{tile['EXT']}"
            kept.write_bytes(fetch(f"{tile['PATH']}{tile['TILE']}{tile['EXT']}"))
            return raster_in(kept)

        with ThreadPoolExecutor(3) as pool:
            sources = list(pool.map(save, tiles))
        height = above(laid(sources, bounds, crs, side), ground)
        if np.isfinite(height).mean() >= FILLED:
            yield survey["Project_Name"], height, bounds, crs
