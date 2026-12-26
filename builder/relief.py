import argparse
import json
import os
import time
from pathlib import Path

import numpy as np
from PIL import Image
from photos import DENSITY, MARGIN

ROOT = Path(__file__).parent.parent
MODEL = "depth-anything/Depth-Anything-V2-Small-hf"
SHOP = 3.65
STEP = 4
WIDE = (1.0, 5.0)
REACH = (0.3, 1.6)
TALL = 1.5
SIDE = 0.5
PROUD = 0.015
DEEPEST = 1.6
LIFT = 0.6


class Depth:
    def __init__(self):
        os.environ.setdefault("HF_HOME", str(ROOT / ".venv" / "models"))
        import torch
        from transformers import AutoImageProcessor, AutoModelForDepthEstimation

        self.torch = torch
        self.device = "mps" if torch.backends.mps.is_available() else "cpu"
        self.ready = AutoImageProcessor.from_pretrained(MODEL)
        self.model = AutoModelForDepthEstimation.from_pretrained(MODEL).to(self.device).eval()

    def near(self, picture):
        torch = self.torch
        with torch.no_grad():
            given = {key: value.to(self.device) for key, value in self.ready(images=picture, return_tensors="pt").items()}
            found = self.model(**given).predicted_depth
        size = (picture.height // STEP, picture.width // STEP)
        return torch.nn.functional.interpolate(found[None], size=size, mode="bilinear")[0, 0].cpu().numpy()


def upper(shape, bottom, rows, columns, cell, sky):
    line = np.asarray(shape["outline"], float)
    roof = np.interp((np.arange(columns) + 0.5) * cell, line[:, 0], line[:, 1]) - bottom
    high = ((rows - np.arange(rows) - 0.5) * cell)[:, None]
    return (high > SHOP) & (high < roof[None, :] - 0.4) & ~sky


def forward(near, sky, zone):
    rows, columns = near.shape
    y, x = np.mgrid[0:rows, 0:columns]
    sides = np.column_stack([x.ravel(), y.ravel(), np.ones(near.size)])
    values = near.ravel()
    keep = zone.ravel() if zone.sum() > 80 else ~sky.ravel()
    if keep.sum() < 50:
        return None
    use = keep
    for _ in range(4):
        fit, *_ = np.linalg.lstsq(sides[use], values[use], rcond=None)
        gap = values - sides @ fit
        spread = np.std(gap[use])
        use = keep & (gap < 0.4 * spread) & (gap > -2 * spread)
        if use.sum() < 30:
            break
    plane = (sides @ fit).reshape(rows, columns)
    far = float(np.median(near[sky])) if sky.mean() > 0.02 else float(np.percentile(near, 1))
    ratio = (near - far) / np.maximum(plane - far, 1e-6)
    return 1 - 1 / np.maximum(ratio, 0.2)


def bay(share, zone, cover, covers, bottom, cell):
    rows, columns = share.shape
    first, last = int(cover["from"] / cell), int(np.ceil(cover["to"] / cell))
    top = rows - int((cover["top"] - bottom) / cell)
    floor = rows - int(SHOP / cell)
    if last - first < 3 or floor - top < TALL / cell:
        return None
    plain = np.ones(columns, bool)
    for other in covers:
        if other["top"] - bottom > SHOP:
            plain[max(0, int((other["from"] - SIDE) / cell)) : int((other["to"] + SIDE) / cell)] = False
    if plain.sum() < 3:
        return None
    held = np.where(zone, share, np.nan)
    gap = []
    for row in range(max(0, top), floor):
        inside, beside = held[row, first:last], held[row, plain]
        if np.isfinite(inside).mean() < 0.5 or np.isfinite(beside).mean() < 0.3:
            break
        gap.append(np.nanmedian(inside) - np.nanmedian(beside))
    out = np.array(gap) > PROUD
    if not out.size:
        return None
    down = int(np.argmin(out)) if not out.all() else out.size
    if down * cell < TALL:
        return None
    return round(cover["top"] - down * cell, 2)


def covered(alpha):
    low = alpha[int(alpha.shape[0] * 0.45) :] > 127
    seen = np.flatnonzero(low.mean(axis=0) > 0.3)
    if not len(seen):
        return [0.0, 0.0]
    return [round(int(seen[0]) / DENSITY, 2), round((int(seen[-1]) + 1) / DENSITY, 2)]


def raised(rows, columns, sky, cell, bottom, covers):
    blocks = np.zeros((rows, columns))
    for cover in covers:
        if cover.get("bay") is None:
            continue
        top = max(0, rows - round((cover["top"] - bottom) / cell))
        low = rows - round((cover["bay"] - bottom) / cell)
        blocks[top:low, round(cover["from"] / cell) : round(cover["to"] / cell)] = min(cover["reach"], DEEPEST)
    blocks[sky] = 0
    return Image.fromarray(np.round(blocks / DEEPEST * 255).astype("uint8"))


def tint(pixels, sky, cover, bottom):
    rows = pixels.shape[0]
    top = rows - int((cover["top"] + LIFT - bottom) * DENSITY)
    low = rows - int((min(cover["low"], cover["top"]) - bottom) * DENSITY)
    part = pixels[max(0, top) : max(0, low), int(cover["from"] * DENSITY) : int(cover["to"] * DENSITY)]
    seen = ~sky[max(0, top) : max(0, low), int(cover["from"] * DENSITY) : int(cover["to"] * DENSITY)]
    if seen.sum() < 200:
        return None
    return "#%02x%02x%02x" % tuple(int(value) for value in np.median(part[seen], axis=0))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    args = parser.parse_args()
    folder = ROOT / "towns" / args.name
    town = json.loads((folder / "town.json").read_text())
    shapes = json.loads((folder / "shapes.json").read_text())
    known = {(shape["id"], shape["edge"]): shape for shape in shapes}
    record = json.loads((folder / "walls" / "walls.json").read_text())
    views = [view for view in record if view["view"] == 0 and not view.get("relief")]
    for view in views:
        view["relief"] = True
        shape = known.get((town["buildings"][view["building"]]["id"], view["edge"]))
        for cover in shape["covers"] if shape else ():
            cover.pop("bay", None)
            cover.pop("color", None)
    for view in record:
        if view["view"] == 0 and "span" not in view:
            view["span"] = covered(np.asarray(Image.open(folder / "walls" / f"{view['building']}-{view['edge']}-0.webp").convert("RGBA"))[..., 3])
    start = time.time()
    depth = Depth()
    cell = STEP / DENSITY
    read = 0
    found = 0
    for view in views:
        shape = known.get((town["buildings"][view["building"]]["id"], view["edge"]))
        if not shape or view["length"] < 3:
            continue
        picture = Image.open(folder / "walls" / f"{view['building']}-{view['edge']}-0.webp").convert("RGBA")
        if min(picture.size) < STEP:
            continue
        clear = np.asarray(picture.getchannel("A")) < 128
        sky = np.asarray(picture.getchannel("A").resize((picture.width // STEP, picture.height // STEP))) < 128
        pixels = np.asarray(picture.convert("RGB"))
        for cover in shape["covers"]:
            color = tint(pixels, clear, cover, view["bottom"])
            if color:
                cover["color"] = color
        zone = upper(shape, view["bottom"], *sky.shape, cell, sky)
        share = forward(depth.near(picture.convert("RGB")), sky, zone)
        if share is None:
            continue
        read += 1
        for cover in shape["covers"]:
            likely = (
                cover["top"] - view["bottom"] > SHOP + TALL
                and WIDE[0] <= cover["to"] - cover["from"] <= min(WIDE[1], 0.6 * view["length"])
                and REACH[0] <= cover["reach"] <= REACH[1]
            )
            low = bay(share, zone, cover, shape["covers"], view["bottom"], cell) if likely else None
            if low is not None:
                cover["bay"] = low
                found += 1
        file = folder / "walls" / f"{view['building']}-{view['edge']}-0.depth.png"
        file.unlink(missing_ok=True)
        if any(cover.get("bay") is not None for cover in shape["covers"]):
            raised(*sky.shape, sky, cell, view["bottom"], shape["covers"]).save(file)
    (folder / "shapes.json").write_text(json.dumps(shapes, separators=(",", ":")))
    (folder / "walls" / "walls.json").write_text(json.dumps(record))
    print(f"{read} walls read, {found} bay windows, {time.time() - start:.0f}s")


if __name__ == "__main__":
    main()
