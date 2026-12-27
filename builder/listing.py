import math
import re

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
    kept = []
    for place, filing, _ in sorted(found, key=lambda one: (one[1], -one[2], one[0]["name"])):
        key = plain(place["name"])
        near = [(plain(other["name"]), math.dist(other["at"], place["at"])) for other in kept]
        if any(key == other and far < SAME for other, far in near):
            continue
        if filing and any(far < DOOR for _, far in near):
            continue
        kept.append(place)
    return kept
