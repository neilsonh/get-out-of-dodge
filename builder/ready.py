import importlib
import os
import platform
import time

from system import calm

CALM = 10
PARTS = {
    "builder": ("numpy", "scipy.ndimage", "PIL.Image", "shapely", "pyproj", "rasterio", "laspy", "lazrs", "duckdb", "overture"),
    "photos": ("torch", "transformers"),
}


def attempt(name, get=importlib.import_module):
    began = time.time()
    try:
        found = get(name)
        if name == "overture":
            found.opened("spatial", "httpfs").execute("SELECT ST_AsText(ST_Point(1, 2))").fetchall()
        said = "ok", ""
    except BaseException as problem:
        said = "failed", f"{type(problem).__name__}: {' '.join(str(problem).split())}"
    return f"{said[0]} {time.time() - began:.1f}s {said[1]}".strip()


def main():
    calm(CALM)
    print(f"python {platform.python_version()} {platform.system()} {platform.version()} {platform.machine()}", flush=True)
    for part, names in PARTS.items():
        for name in names:
            print(f"{part} {name} {attempt(name)}", flush=True)
        print(f"done {part}", flush=True)
    os._exit(0)


if __name__ == "__main__":
    main()
