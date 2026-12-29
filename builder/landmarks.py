import argparse
import io
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
import shapely
from PIL import Image
from pyproj import Transformer
from scipy import ndimage

from clean import believable, bands, lifted, voted, wall_tone
from endpoints import COMMONS
from finder import BROAD, BUILDING, SKY, TALL
from photos import placed
from shelf import read, replace

ROOT = Path(__file__).parent.parent
AGENT = {"User-Agent": "town-builder/1.0"}
CENTERS, ROUND, LISTED, ASKED = (-530, 0, 530), 400, 500, 50
NEAR = 350
WIDE = 1024
MOST, LEAST = 12, 2
FULL, OPEN, CLEAR, DAY, TINT, ABOVE = 0.12, 0.08, 0.5, 95, 3, 12
CUTS, STEADY = (0.5, 0.3, 0.15), 12
APART = 3
AGREE = 45
SURE = 10**7
OLDEST = 1995
ATTEMPTS, PAUSE, LONGEST, GAP = 5, 5, 90, 0.5
FOUND = "landmarks.json"
SMALL_WORDS = {"the", "of", "and", "a", "at", "in"}


def fetch(url):
    for attempt in range(ATTEMPTS):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=40) as reply:
                time.sleep(GAP)
                return reply.read()
        except urllib.error.HTTPError as error:
            if error.code != 429 and error.code < 500:
                raise
            problem, told = error, error.headers.get("Retry-After") or ""
            time.sleep(min(LONGEST, max(int(told) if told.isdigit() else 0, PAUSE * 2**attempt)))
        except OSError as error:
            problem = error
            time.sleep(PAUSE)
    raise problem


def asked(**query):
    return json.loads(fetch(f"{COMMONS}?{urllib.parse.urlencode({'action': 'query', 'format': 'json', **query})}")).get("query", {})


def words(text):
    return {word for word in re.findall(r"[a-z0-9]+", text.lower().replace("'", "").replace("’", "")) if word not in SMALL_WORDS}


def nearby(name, size):
    crs, center = placed(name, size)
    to_world, to_town = Transformer.from_crs(crs, 4326, always_xy=True), Transformer.from_crs(4326, crs, always_xy=True)
    spots = [to_world.transform(center[0] + east, center[1] + north) for east in CENTERS for north in CENTERS]
    found = {}
    for lon, lat in spots:
        listed = asked(list="geosearch", gsnamespace=6, gscoord=f"{lat}|{lon}", gsradius=ROUND, gslimit=LISTED)
        found |= {one["title"]: one for one in listed.get("geosearch", [])}
    result = []
    for title, one in found.items():
        east, north = to_town.transform(one["lon"], one["lat"])
        result.append((title, words(title), (east - center[0], center[1] - north)))
    return result


def matched(buildings, photos):
    named = {}
    for number, building in enumerate(buildings):
        name = words(building["name"] or "")
        if len(name) < 2:
            continue
        middle = np.mean(building["points"], axis=0)
        titles = [title for title, told, spot in photos if name <= told and np.hypot(*np.subtract(spot, middle)) < NEAR]
        if titles:
            named[number] = titles
    return named


def freestanding(buildings):
    shapes = [shapely.make_valid(shapely.Polygon(building["points"])) for building in buildings]
    tree = shapely.STRtree(shapes)
    return {number for number, shape in enumerate(shapes) if len(tree.query(shape, predicate="dwithin", distance=APART)) == 1}


def taken(details):
    years = re.findall(r"\b(1[89]\d\d|20\d\d)\b", (details.get("DateTimeOriginal") or {}).get("value", ""))
    return int(years[0]) if years else None


def links(titles):
    result = {}
    for start in range(0, len(titles), ASKED):
        pages = asked(prop="imageinfo", titles="|".join(titles[start : start + ASKED]), iiprop="url|mime|extmetadata", iiurlwidth=WIDE, iiextmetadatafilter="DateTimeOriginal").get("pages", {})
        for page in pages.values():
            for info in page.get("imageinfo", []):
                year = taken(info.get("extmetadata") or {})
                if info["mime"] == "image/jpeg" and (year is None or year >= OLDEST):
                    result[page["title"]] = info["thumburl"]
    return result


def standing(pixels, kinds, cut=CUTS[0]):
    groups, count = ndimage.label(kinds == BUILDING)
    if not count:
        return None
    big = groups == 1 + np.argmax(ndimage.sum(kinds == BUILDING, groups, range(1, count + 1)))
    sky = kinds == SKY
    if big.mean() < FULL or sky.mean() < OPEN or pixels[sky].mean() < DAY:
        return None
    if np.abs(pixels - pixels.mean(axis=2, keepdims=True)).mean() < TINT:
        return None
    columns = np.flatnonzero(big.any(axis=0))
    tops = big.argmax(axis=0)[columns]
    above = [sky[max(0, top - ABOVE) : top, column].mean() if top else 0 for top, column in zip(tops, columns)]
    if np.mean(above) < CLEAR:
        return None
    rows = np.arange(len(big))[:, None]
    ends = len(big) - 1 - big[::-1].argmax(axis=0)
    return big & (rows >= big.argmax(axis=0) + (ends - big.argmax(axis=0)) * cut)


def color_of(picture, label):
    small = np.asarray(picture.resize((BROAD, TALL), Image.BILINEAR))
    kinds = np.asarray(Image.fromarray(np.asarray(label(small), "uint8")).resize(picture.size, Image.NEAREST))
    pixels, colors = np.asarray(picture, "f4"), []
    for cut in CUTS:
        wall = standing(pixels, kinds, cut)
        colors.append(wall_tone(lifted(picture, wall), wall) if wall is not None else None)
        if not colors[-1]:
            return None
    spread = np.ptp([[int(color[at : at + 2], 16) for at in (1, 3, 5)] for color in colors], axis=0).max()
    return colors[0] if spread <= STEADY and believable({"color": colors[0]}) else None


def settled(colors):
    tones = [{"color": color, "size": 1} for color in colors]
    if len(tones) < LEAST:
        return None
    best = voted(tones)
    agree = sum(np.linalg.norm(bands(best) - bands(tone)) < AGREE for tone in tones)
    return {"color": best["color"], "size": SURE} if agree >= max(LEAST, len(tones) / 2) else None


def painted(walls):
    return {entry["building"] for entry in read(walls / "walls.json", []) if entry.get("tone")}


def furthest(numbers, buildings, start):
    return sorted(numbers, key=lambda number: -np.hypot(*np.subtract(np.mean(buildings[number]["points"], axis=0), start)))


def fold(town, raw):
    found, file = read(raw / FOUND, {}), town / "walls" / "tones.json"
    if found:
        seen = painted(town / "walls")
        replace(file, read(file, {}) | {number: tone for number, tone in found.items() if int(number) not in seen})


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    town = ROOT / "towns" / parser.parse_args().name
    data = json.loads((town / "town.json").read_text())
    buildings, alone = data["buildings"], freestanding(data["buildings"])
    named = {number: titles[:MOST] for number, titles in matched(buildings, nearby(town.name, data["size"])).items() if number in alone and len(titles) >= LEAST}
    found = links(sorted({title for titles in named.values() for title in titles}))
    if not found:
        return
    from finder import Finder

    label, tones = Finder().read, {}
    for number in furthest(named, buildings, data.get("start", (0, 0))):
        if number in painted(town / "walls"):
            continue
        colors = []
        for title in named[number]:
            if title in found:
                picture = Image.open(io.BytesIO(fetch(found[title]))).convert("RGB")
                colors.append(color_of(picture, label))
        tone = settled([color for color in colors if color])
        print(buildings[number]["name"], len(named[number]), sum(bool(color) for color in colors), tone and tone["color"], flush=True)
        if tone:
            tones[str(number)] = tone
    replace(ROOT / "raw" / town.name / FOUND, tones)


if __name__ == "__main__":
    main()
