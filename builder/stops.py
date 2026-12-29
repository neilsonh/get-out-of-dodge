import json
import math
from collections import defaultdict

import numpy as np

from home import PROGRAM
from listing import OPEN, SHUT, SURE
from overture import connect, files
from stores import HOME

COUNTRY = (-125, 24.4, -66.8, 49.5)
EATS = ("restaurant", "casual_eatery", "fast_food_restaurant", "cafe", "coffee_shop")
ARMED = ("gun_store", "gun_and_ammo_store", "pawn_shop")
DEGREE = 111320
CELL = 8000
HALF = 800
FEWEST = 8
TRIED = 60
FILE = PROGRAM / "game" / "src" / "stops.json"


def standing(name, sure, status):
    return status not in ("permanently_closed", "temporarily_closed") and sure >= (OPEN if status == "open" else SURE) and not SHUT.search(name)


def inside(spots, at):
    return (np.abs(spots - at) < HALF).all(axis=1)


def densest(spots):
    tried = spots[np.linspace(0, len(spots) - 1, min(TRIED, len(spots))).astype(int)]
    best = max(tried, key=lambda at: inside(spots, at).sum())
    middle = spots[inside(spots, best)].mean(axis=0)
    return middle if inside(spots, middle).sum() >= inside(spots, best).sum() else best


def stops(rows):
    cells = defaultdict(lambda: ([], []))
    for lon, lat, armed in rows:
        up = math.floor(lat * DEGREE / CELL)
        across = DEGREE * math.cos(math.radians((up + 0.5) * CELL / DEGREE))
        cells[up, math.floor(lon * across / CELL)][armed].append((lon * across, lat * DEGREE))
    found = []
    for (up, _), (eats, arms) in cells.items():
        if len(eats) < FEWEST:
            continue
        spots = np.array(sorted(eats))
        at = densest(spots)
        count = int(inside(spots, at).sum())
        if count >= FEWEST:
            across = DEGREE * math.cos(math.radians((up + 0.5) * CELL / DEGREE))
            guns = int(inside(np.array(arms), at).sum()) if arms else 0
            found.append((round(at[0] / across, 4), round(at[1] / DEGREE, 4), count, guns))
    return sorted(found)


def places(box):
    west, south, east, north = box
    db = connect()
    rows = db.execute(
        f"""SELECT names.primary, bbox.xmin, bbox.ymin, coalesce(taxonomy.primary IN {ARMED}, false), coalesce(confidence, 0), operating_status
        FROM read_parquet({files(db, "place", box)})
        WHERE bbox.xmin BETWEEN ? AND ? AND bbox.ymin BETWEEN ? AND ? AND names.primary IS NOT NULL AND {HOME}
          AND (basic_category IN {EATS} OR taxonomy.primary IN {ARMED})""",
        [west, east, south, north],
    ).fetchall()
    return [(lon, lat, armed) for name, lon, lat, armed, sure, status in rows if standing(name, sure, status)]


def main():
    FILE.write_text("[\n" + ",\n".join(json.dumps(one, separators=(",", ":")) for one in stops(places(COUNTRY))) + "\n]\n")


if __name__ == "__main__":
    main()
