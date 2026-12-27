import math
import re
from collections import defaultdict

SURE = 0.6
OPEN = 0.5
FILING = re.compile(r"[\s,]+(l\.?l\.?c|inc|incorporated|corp|corporation|ltd|pllc|l\.?l\.?p|lp)\.?$", re.I)
SHUT = re.compile(r"\b(permanently closed|closed)\W*$", re.I)
DOOR = 3
SAME = 60


def plain(name):
    return re.sub(r"[^a-z0-9]", "", name.lower())


def listed(rows):
    found = []
    for place, sure, status in rows:
        if status in ("permanently_closed", "temporarily_closed") or (sure or 0) < (OPEN if status == "open" else SURE) or SHUT.search(place["name"]):
            continue
        name = FILING.sub("", place["name"])
        found.append(({**place, "name": name}, name != place["name"], sure))
    kept, named, doors = [], defaultdict(list), defaultdict(list)
    for place, filing, _ in sorted(found, key=lambda one: (one[1], -one[2], one[0]["name"])):
        spot = place["at"]
        same = named[plain(place["name"])]
        east, north = (math.floor(side / DOOR) for side in spot)
        beside = (other for across in (-1, 0, 1) for up in (-1, 0, 1) for other in doors.get((east + across, north + up), ()))
        if any(math.dist(other, spot) < SAME for other in same) or (filing and any(math.dist(other, spot) < DOOR for other in beside)):
            continue
        kept.append(place)
        same.append(spot)
        doors[east, north].append(spot)
    return kept
