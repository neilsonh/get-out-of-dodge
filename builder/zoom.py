from contextlib import contextmanager

import rasterio

DEGREE = 111320
CRISP = 0.67


def level(source, pixel, share=CRISP):
    own = source.res[1] * (DEGREE if source.crs.is_geographic else source.crs.linear_units_factor[1])
    fits = [number for number, times in enumerate(source.overviews(1)) if own * times <= pixel * share]
    return max(fits, default=None)


@contextmanager
def zoomed(link, pixel, share=CRISP):
    with rasterio.open(link) as source:
        chosen = level(source, pixel, share)
        if chosen is None:
            yield source
            return
    with rasterio.open(link, overview_level=chosen) as smaller:
        yield smaller
