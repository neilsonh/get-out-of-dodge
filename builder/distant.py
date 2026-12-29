import argparse
import json
import os
from contextlib import contextmanager
from pathlib import Path

import numpy as np
from PIL import Image

from landmarks import fold

ROOT = Path(__file__).parent.parent
SIDE = 4096
FINEST = 10
RIM = 2
QUALITY = 82


@contextmanager
def fresh(file):
    beside = file.with_suffix(".new")
    yield beside
    os.replace(beside, file)


def shelves(sizes, side=SIDE):
    order = sorted(range(len(sizes)), key=lambda one: -sizes[one][1])
    spots, across, down, tallest = [None] * len(sizes), 0, 0, 0
    for one in order:
        wide, tall = sizes[one][0] + 2 * RIM, sizes[one][1] + 2 * RIM
        if across + wide > side:
            across, down, tallest = 0, down + tallest, 0
        if down + tall > side or wide > side:
            return None
        spots[one] = across + RIM, down + RIM
        across, tallest = across + wide, max(tallest, tall)
    return spots


def packed(sizes, side=SIDE):
    for density in range(FINEST, 0, -1):
        small = [(max(1, round(wide * density)), max(1, round(tall * density))) for wide, tall in sizes]
        spots = shelves(small, side)
        if spots:
            return small, spots
    raise ValueError("too many walls for one sheet")


def spread(folder):
    record = [entry for entry in json.loads((folder / "walls.json").read_text()) if entry["view"] == 0]
    files = [folder / f"{entry['building']}-{entry['edge']}-0.webp" for entry in record]
    full = [(entry["length"], entry["tall"]) for entry in record]
    sizes, spots = packed(full) if full else ([], [])
    height = max((spot[1] + size[1] + RIM for spot, size in zip(spots, sizes)), default=1)
    sheet = Image.new("RGBA", (SIDE, height))
    for file, size, (x, y) in zip(files, sizes, spots):
        with Image.open(file) as picture:
            small = np.asarray(picture.convert("RGBA").resize(size, Image.BOX))
        sheet.paste(Image.fromarray(np.pad(small, ((RIM, RIM), (RIM, RIM), (0, 0)), mode="edge")), (x - RIM, y - RIM))
    with fresh(folder / "distant.webp") as file:
        sheet.save(file, "WEBP", quality=QUALITY)
    placed = [
        {"building": entry["building"], "edge": entry["edge"], "at": [x, y, *size], "tall": entry["tall"]}
        for entry, size, (x, y) in zip(record, sizes, spots)
    ]
    with fresh(folder / "distant.json") as file:
        file.write_text(json.dumps({"size": [SIDE, height], "walls": placed}))
    return f"{len(placed)} walls on one {SIDE}x{height} sheet"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("--folder", default="walls")
    args = parser.parse_args()
    town = ROOT / "towns" / args.name
    fold(town, ROOT / "raw" / args.name)
    print(spread(town / args.folder))


if __name__ == "__main__":
    main()
