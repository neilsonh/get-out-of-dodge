import json
import sys
from pathlib import Path

import duckdb

from endpoints import OVERTURE, OVERTURE_RELEASE

ROOT = Path(__file__).parent.parent
KEPT = ROOT / "raw" / "stores"
KINDS = ("military_surplus_store", "gun_and_ammo_store", "gun_store", "pawn_shop", "gas_station", "fueling_station")
ARMY = ("military_base", "military_site")
NAMED = ("department_store", "superstore", "sporting_goods_store", "outdoor_store", "hunting_and_fishing_store")
NAMES = r"(?i)walmart|cabela|bass pro|scheels|big 5|dick.s sporting|academy sports|gun|firearm|rifle|ammo|hunt|sportsm[ae]n"
POSTS = r"(?i)national guard|armory|air force base|\bafb\b|army|\bfort\b|naval|marine corps|barracks|arsenal"
SURPLUS = r"(?i)(army|navy|military).*surplus|surplus.*(army|navy|military)|\barmy ?(&|and|/) ?navy\b"
SURE = 0.6
MILE_NORTH = 69.0
MILE_EAST = 44.0
SAME = 0.003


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


def find(lon, lat, miles):
    source = OVERTURE.format(release=OVERTURE_RELEASE, theme="places", type="place")
    db = duckdb.connect()
    db.execute("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2'")
    east, north = miles / MILE_EAST, miles / MILE_NORTH
    rows = db.execute(
        f"""SELECT names.primary, basic_category, taxonomy.primary, bbox.xmin, bbox.ymin FROM read_parquet('{source}')
        WHERE bbox.xmin BETWEEN ? AND ? AND bbox.ymin BETWEEN ? AND ? AND confidence >= ?
          AND names.primary IS NOT NULL
          AND (taxonomy.primary IN {KINDS}
            OR (taxonomy.primary IN {NAMED} AND regexp_matches(names.primary, ?))
            OR (taxonomy.primary IN {ARMY} AND regexp_matches(names.primary, ?))
            OR regexp_matches(names.primary, ?))
        ORDER BY confidence DESC, names.primary""",
        [lon - east, lon + east, lat - north, lat + north, SURE, NAMES, POSTS, SURPLUS],
    ).fetchall()
    return apart(rows)


def main():
    lon, lat, miles = map(float, sys.argv[1:4])
    file = KEPT / f"{OVERTURE_RELEASE}_{lon:.3f}_{lat:.3f}_{miles:.0f}.json"
    if not file.exists():
        KEPT.mkdir(parents=True, exist_ok=True)
        file.write_text(json.dumps(find(lon, lat, miles)))
    print(file.read_text())


if __name__ == "__main__":
    main()
