from dataclasses import dataclass

from pyproj import Transformer


@dataclass(frozen=True)
class Area:
    lon: float
    lat: float
    size: int

    @property
    def epsg(self):
        return 26900 + int((self.lon + 180) // 6) + 1

    @property
    def center(self):
        to_utm = Transformer.from_crs(4326, self.epsg, always_xy=True)
        x, y = to_utm.transform(self.lon, self.lat)
        return round(x), round(y)

    @property
    def meters(self):
        x, y = self.center
        half = self.size // 2
        return x - half, y - half, x + half, y + half

    @property
    def degrees(self):
        to_lonlat = Transformer.from_crs(self.epsg, 4326, always_xy=True)
        return to_lonlat.transform_bounds(*self.meters)
