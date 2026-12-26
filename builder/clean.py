import json
import os
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

from photos import DARK, DENSITY, SKIPPED, WHOLE, lead

ROOT = Path(__file__).parent.parent
FINDER = "nvidia/segformer-b2-finetuned-cityscapes-1024-1024"
ERASER = ROOT / ".venv" / "models" / "lama" / "big-lama.pt"
MOVING = (11, 12, 13, 14, 15, 16, 17, 18)
SOLID = (2, 3)
SKY = 10
GREEN = 8
SHOWN = 0.4
PLENTY = 0.7
TONED = 0.05
TONES = "tones.json"
THIN = 4
BINS = 16
SHADE = 25
ALIKE = 28
SPREAD = 2
GLARE = 246
MOSTLY = 0.6
FEWEST = 60
PATCH = 16
ODD = 0.3
CRISP = 0.25
COARSE = 4
SOFT = 0.305
LEAFY = 0.5
BLOCKED = 0.3
BUILDING = 2
STEADY = 5
LEANING = 45
STRONG = 75
LEVEL = 0.16
BARE = 0.1
PLAINLY = 0.3
LOWEST = 200
CLEAR = 0.004
MOST = 0.3
JOIN = 6
GROW = 9
BLOCK = 8
HALF = 128


def wall_tone(picture, solid):
    pixels = np.asarray(picture, "f4")[::THIN, ::THIN][solid[::THIN, ::THIN]]
    if len(pixels) < FEWEST:
        return None
    glare = pixels.min(axis=1) >= GLARE
    if glare.mean() < MOSTLY:
        pixels = pixels[~glare]
    light = pixels.mean(axis=1)
    pixels = pixels[light >= np.percentile(light, SHADE)]
    width = 256 // BINS
    counts = np.zeros((BINS,) * 3)
    np.add.at(counts, tuple((pixels // width).astype(int).T), 1)
    smooth = ndimage.gaussian_filter(counts, SPREAD)
    common = np.array(np.unravel_index(smooth.argmax(), smooth.shape)) * width + width / 2
    near = pixels[np.abs(pixels - common).max(axis=1) < ALIKE]
    return "#%02x%02x%02x" % tuple(int(v) for v in np.median(near if len(near) else pixels, axis=0))


def odd_shares(pictures):
    if len(pictures) < 3:
        return [0.0] * len(pictures)
    size = (max(1, pictures[0].width // PATCH), max(1, pictures[0].height // PATCH))
    small = np.stack([np.asarray(picture.resize(size, Image.BOX), "f4") for picture in pictures])
    small /= np.maximum(np.median(small.mean(axis=3), axis=(1, 2)), 1)[:, None, None, None]
    apart = np.abs(small - np.median(small, axis=0)).mean(axis=3)
    return [float(share) for share in (apart > ODD).mean(axis=(1, 2))]


def crispness(picture):
    gray = np.asarray(picture.convert("L"), "f4")
    return float(np.abs(np.diff(gray, axis=1)).mean())


def sharpness(picture, shown):
    if shown.sum() < FEWEST:
        return 0.0
    gray = picture.convert("L")
    fine = np.abs(np.diff(np.asarray(gray, "f4"), axis=1))[shown[:, 1:]]
    small = gray.resize((max(2, gray.width // COARSE), max(1, gray.height // COARSE)), Image.BOX)
    broad = np.abs(np.diff(np.asarray(small, "f4"), axis=1)).mean()
    return float(fine.mean() / max(broad, 0.5)) if len(fine) else 0.0


def usable(sharp, leafy, blocked):
    return sharp >= SOFT and leafy <= LEAFY and blocked <= BLOCKED


def level_share(picture, shown):
    gray = ndimage.gaussian_filter(np.asarray(picture.convert("L"), "f4"), 1.5)
    across, down = ndimage.sobel(gray, 1), ndimage.sobel(gray, 0)
    inner = ndimage.binary_erosion(shown, iterations=THIN)
    if inner.sum() < FEWEST:
        return 0.0
    strength = np.hypot(across, down)
    lean = np.abs((np.degrees(np.arctan2(-across, down)) + 90) % 180 - 90)
    lines = inner & (lean < LEANING) & (strength > np.percentile(strength[inner], STRONG))
    return float(strength[lines & (lean < STEADY)].sum() / max(strength[lines].sum(), 1e-6))


def faces(level, built, fit):
    return fit is not None or (level >= LEVEL and (built >= BARE or level >= PLAINLY))


def open_sky(clear, sky):
    padded = np.pad(sky | clear, JOIN, mode="edge")
    bridged = ndimage.binary_closing(padded, iterations=JOIN)[JOIN:-JOIN, JOIN:-JOIN]
    regions, _ = ndimage.label(bridged)
    outer = np.concatenate([regions[clear], regions[0], regions[:, 0], regions[:, -1]])
    return clear | np.isin(regions, np.unique(outer[outer > 0]))


def treetops(clear, green, rows):
    above = np.logical_and.accumulate(clear | green, axis=0)
    above[rows:] = False
    return above


def hollow(clear):
    return bool((~clear).mean() < SHOWN)


def discard(files):
    for file in files:
        file.unlink(missing_ok=True)
    files[0].with_suffix("").with_suffix(".depth.png").unlink(missing_ok=True)


class Cleaner:
    def __init__(self):
        os.environ.setdefault("HF_HOME", str(ROOT / ".venv" / "models"))
        import torch
        import torch.jit._serialization as scripted
        from transformers import AutoImageProcessor, SegformerForSemanticSegmentation

        self.torch = torch
        self.device = "mps" if torch.backends.mps.is_available() else "cpu"
        self.ready = AutoImageProcessor.from_pretrained(FINDER)
        self.finder = SegformerForSemanticSegmentation.from_pretrained(FINDER).to(self.device).eval()
        self.number = torch.float16 if self.device == "mps" else torch.float32
        self.finder.to(self.number)
        self.eraser = scripted.load(str(ERASER), map_location="cpu").to(self.device).eval()

    def read(self, picture, margin, fit):
        torch = self.torch
        given = self.ready(images=picture, return_tensors="pt")["pixel_values"].to(self.device, self.number)
        with torch.no_grad():
            scores = self.finder(pixel_values=given).logits.float()
        size = (picture.height, picture.width)
        kinds = torch.nn.functional.interpolate(scores, size=size, mode="bilinear").argmax(1)[0].cpu().numpy()
        seen = (np.asarray(picture, "f4").sum(axis=2) > DARK) & (kinds != SKY)
        solid = np.isin(kinds, SOLID) & seen
        mask = np.isin(kinds, MOVING)
        mask[: max(0, picture.height - LOWEST)] = False
        whole = max(seen.sum(), 1)
        leafy = ((kinds == GREEN) & seen).sum() / whole
        moving = (np.isin(kinds, MOVING) & seen).sum() / whole
        sharp = sharpness(picture, seen)
        below = min(round(margin * DENSITY), picture.height // 2)
        wall = picture.crop((0, below, picture.width, picture.height))
        built = ((kinds == BUILDING) & seen)[below:].mean()
        good = usable(sharp, leafy, moving) and faces(level_share(wall, seen[below:]), built, fit)
        return solid.sum() / whole, solid, mask, kinds == SKY, kinds == GREEN, good

    def erase(self, picture, mask):
        torch = self.torch
        mask = ndimage.binary_dilation(ndimage.binary_closing(mask, iterations=JOIN), iterations=GROW)
        tall = -picture.height % BLOCK
        wide = -picture.width % BLOCK
        colors = np.pad(np.asarray(picture, "f4") / 255, ((0, tall), (0, wide), (0, 0)), mode="reflect")
        hidden = np.pad(mask, ((0, tall), (0, wide))).astype("f4")
        with torch.no_grad():
            filled = self.eraser(
                torch.from_numpy(colors).permute(2, 0, 1)[None].to(self.device),
                torch.from_numpy(hidden)[None, None].to(self.device),
            )
        filled = filled[0].permute(1, 2, 0).cpu().numpy()[: picture.height, : picture.width]
        return Image.fromarray((filled * 255).clip(0, 255).astype("uint8"))


def prepare(target, building, edge, views):
    files = [target / f"{building}-{edge}-{entry['view']}.webp" for entry in views]
    full = [Image.open(file).convert("RGBA") for file in files]
    pictures = [picture.convert("RGB") for picture in full]
    covered = [(np.asarray(picture, "f4").sum(axis=2) > DARK).mean() for picture in pictures]
    whole = [number for number, share in enumerate(covered) if share >= WHOLE * max(covered)]
    odd = odd_shares(pictures)
    crisp = [crispness(picture) for picture in pictures]
    sharpest = max(max(crisp), 1e-6)
    worth = {number: CRISP * crisp[number] / sharpest - odd[number] - 2 * (1 - views[number].get("open", 1)) for number in whole}
    return files, full, pictures, whole, worth


def main():
    started = time.time()
    target = ROOT / "towns" / sys.argv[1] / "walls"
    record = json.loads((target / "walls.json").read_text())
    groups = {}
    for entry in record:
        if not entry.get("clean"):
            groups.setdefault((entry["building"], entry["edge"]), []).append(entry)
    cleaner = Cleaner()
    swapped = erased = left = 0
    dropped = set()
    tones = json.loads((target / TONES).read_text()) if (target / TONES).exists() else {}
    for (building, edge), views in groups.items():
        views.sort(key=lambda entry: entry["view"])
        files, full, pictures, whole, worth = prepare(target, building, edge, views)
        for entry in views:
            entry["clean"] = True
            entry.pop("relief", None)
        shown, masks, skies, greens, fit = {}, {}, {}, {}, []
        for number in sorted(whole, key=worth.get, reverse=True):
            share, solid, mask, sky, green, good = cleaner.read(pictures[number], views[number]["margin"], views[number].get("fit"))
            if good and share >= SHOWN:
                fit.append(number)
            shown[number], masks[number], skies[number], greens[number] = share, mask, sky, green
            tone = wall_tone(pictures[number], solid) if share >= TONED else None
            if tone and solid.sum() > tones.get(str(building), {}).get("size", 0):
                tones[str(building)] = {"color": tone, "size": int(solid.sum())}
            if good and share >= PLENTY and mask.mean() < CLEAR:
                break
        if not fit:
            dropped.add((building, edge))
            discard(files)
            continue
        best = max(fit, key=lambda number: worth[number] + shown[number] - masks[number].mean())
        swapped += best != 0
        lead(target, views, best)
        share = masks[best].mean()
        left += share > MOST
        wiped = CLEAR <= share <= MOST
        erased += wiped
        colors = cleaner.erase(pictures[best], masks[best]) if wiped else pictures[best]
        clear = open_sky(np.asarray(full[best].getchannel("A")) < HALF, skies[best])
        clear |= treetops(clear, greens[best], round(views[best]["margin"] * DENSITY))
        if hollow(clear):
            dropped.add((building, edge))
            discard(files)
            continue
        colors.putalpha(Image.fromarray(np.where(clear, 0, 255).astype("uint8")))
        colors.save(files[0], quality=84)
    record = [entry for entry in record if (entry["building"], entry["edge"]) not in dropped]
    (target / "walls.json").write_text(json.dumps(record))
    (target / TONES).write_text(json.dumps(tones))
    passed = json.loads((target / SKIPPED).read_text()) if (target / SKIPPED).exists() else []
    (target / SKIPPED).write_text(json.dumps(passed + sorted(dropped)))
    print(
        f"{len(groups)} walls checked, {len(dropped)} had no photo that shows the building, "
        f"{swapped} switched to a better photo, {erased} had cars or people erased, "
        f"{left} left blocked, {time.time() - started:.0f}s"
    )

if __name__ == "__main__":
    main()
