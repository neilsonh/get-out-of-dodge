import hashlib
import json
import math
import os
import sys

from endpoints import OVERTURE_RELEASE
from home import ROOT
from listing import OPEN, listed
from overture import connect, files
from safely import swap

KEPT = ROOT / "raw" / "stores"
KINDS = ("military_surplus_store", "gun_and_ammo_store", "gun_store", "pawn_shop", "gas_station", "fueling_station")
ARMY = ("military_base", "military_site")
NAMED = ("department_store", "superstore", "sporting_goods_store", "outdoor_store", "hunting_and_fishing_store")
NAMES = r"(?i)walmart|^(super ?)?target\b|cabela|bass pro|scheels|big 5|dick.s sporting|academy sports|gun|firearm|rifle|ammo|hunt|sportsm[ae]n"
POSTS = r"(?i)national guard|armory|air force base|\bafb\b|army|\bfort\b|naval|marine corps|barracks|arsenal"
SURPLUS = r"(?i)(army|navy|military).*surplus|surplus.*(army|navy|military)|\barmy ?(&|and|/) ?navy\b"
MILE_NORTH = 69.0
MILE_EAST = 44.0
SAME = 0.003
DEGREE = 111320
HOME = "coalesce(addresses[1].country, 'US') = 'US'"
KEY = f"""{HOME} AND (taxonomy.primary IN {KINDS}
            OR (taxonomy.primary IN {NAMED} AND regexp_matches(names.primary, '{NAMES}'))
            OR (taxonomy.primary IN {ARMY} AND regexp_matches(names.primary, '{POSTS}'))
            OR regexp_matches(names.primary, '{SURPLUS}'))"""


def first_word(name):
    words = [word for word in name.lower().split() if word != "the"]
    return words[0] if words else name.lower()


def apart(rows):
    kept = []
    seen = set()
    for name, kind, what, lon, lat in rows:
        key = (first_word(name), round(lon / SAME), round(lat / SAME))
        if key in seen:
            continue
        seen.add(key)
        kept.append({"name": name, "kind": kind, "what": what, "lon": round(lon, 5), "lat": round(lat, 5)})
    return kept


def current(rows, lat):
    across = DEGREE * math.cos(math.radians(lat))
    places = [({"at": (x * across, y * DEGREE), "name": name, "row": (kind, what, x, y)}, sure, status) for name, kind, what, x, y, sure, status in rows]
    return [(place["name"], *place["row"]) for place in listed(places)]


def find(lon, lat, miles, everything=False):
    east, north = miles / MILE_EAST, miles / MILE_NORTH
    db = connect()
    source = files(db, "place", (lon - east, lat - north, lon + east, lat + north))
    rows = db.execute(
        f"""SELECT names.primary, basic_category, taxonomy.primary, bbox.xmin, bbox.ymin, confidence, operating_status FROM read_parquet({source})
        WHERE bbox.xmin BETWEEN ? AND ? AND bbox.ymin BETWEEN ? AND ? AND confidence >= ?
          AND names.primary IS NOT NULL AND {"true" if everything else KEY}
        ORDER BY confidence DESC, names.primary""",
        [lon - east, lon + east, lat - north, lat + north, OPEN],
    ).fetchall()
    rows = current(rows, lat)
    return [dict(zip(("name", "kind", "what", "lon", "lat"), row)) for row in rows] if everything else apart(rows)


def saved(lon, lat, miles, everything=False):
    asked = "all" if everything else hashlib.sha1(KEY.encode()).hexdigest()[:8]
    return KEPT / f"{OVERTURE_RELEASE}_{asked}_{lon:.3f}_{lat:.3f}_{miles:.0f}.json"


def main():
    lon, lat, miles = map(float, sys.argv[1:4])
    everything = "all" in sys.argv[4:]
    file = saved(lon, lat, miles, everything)
    if not file.exists():
        KEPT.mkdir(parents=True, exist_ok=True)
        fresh = file.with_suffix(f".{os.getpid()}")
        fresh.write_text(json.dumps(find(lon, lat, miles, everything)))
        swap(fresh, file)
    print(file.read_text())


if __name__ == "__main__":
    main()
