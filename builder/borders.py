import json
import urllib.parse
import urllib.request
from pathlib import Path

import shapely
import shapely.ops

from endpoints import BORDER_PORTS
from shared import AGENT

ROOT = Path(__file__).parent.parent
ABROAD = ROOT / "towns" / "shared" / "abroad.json"
CROSSINGS = ROOT / "game" / "src" / "borders.json"
INLAND = 0.004
WORLD = shapely.box(-180, -85, 180, 85)
MEXICO = ["San Ysidro", "Calexico", "San Luis", "Lukeville", "Nogales", "Naco", "Douglas", "Columbus", "El Paso", "Del Rio", "Eagle Pass", "Laredo", "Roma", "Hidalgo"]
CANADA = ["Blaine", "Sumas", "Laurier", "Roosville", "Portal", "Pembina", "International Falls", "Grand Portage", "Sault Sainte Marie", "Port Huron", "Detroit", "Buffalo Niagara Falls", "Alexandria Bay", "Massena", "Champlain Rouses Point", "Derby Line", "Houlton", "Calais", "Madawaska"]
SHORT = {"Sault Sainte Marie": "Sault Ste. Marie", "Buffalo Niagara Falls": "Niagara Falls", "Champlain Rouses Point": "Champlain"}
BRIDGES = [("mexico", "Brownsville", -97.4975, 25.8984), ("canada", "Buffalo", -78.9029, 42.9066)]


def ports():
    asked = {
        "$select": "port_name,border,latitude,longitude",
        "$where": "measure='Personal Vehicles' and date>='2025-01-01'",
        "$group": "port_name,border,latitude,longitude",
        "$limit": "500",
    }
    request = urllib.request.Request(f"{BORDER_PORTS}?{urllib.parse.urlencode(asked)}", headers=AGENT)
    with urllib.request.urlopen(request, timeout=60) as reply:
        return json.load(reply)


def chosen(found):
    for country, names in ("mexico", MEXICO), ("canada", CANADA):
        for name in names:
            [port] = [one for one in found if one["port_name"] == name and country in one["border"].lower()]
            yield country, SHORT.get(name, name), float(port["longitude"]), float(port["latitude"])


def landed(crossings, abroad):
    inland = WORLD.difference(abroad).buffer(-INLAND)
    for country, name, lon, lat in crossings:
        spot = shapely.Point(lon, lat)
        near = spot if inland.contains(spot) else shapely.ops.nearest_points(inland, spot)[0]
        yield {"country": country, "name": name, "lon": round(near.x, 4), "lat": round(near.y, 4)}


def main():
    abroad = shapely.geometry.shape(json.loads(ABROAD.read_text())["geometry"])
    rows = landed([*chosen(ports()), *BRIDGES], abroad)
    CROSSINGS.write_text("[\n" + ",\n".join(f"  {json.dumps(row)}" for row in rows) + "\n]\n")


if __name__ == "__main__":
    main()
