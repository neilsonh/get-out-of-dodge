import json
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

from camera import offset, shift
from facade import squared
from finder import BUILDING, GREEN, SKY, Finder
from relief import Depth
from photos import DARK, DENSITY, SKIPPED, WHOLE, lead

ROOT = Path(__file__).parent.parent
ERASER = ROOT / ".venv" / "models" / "lama" / "big-lama.pt"
MOVING = (11, 12, 13, 14, 15, 16, 17, 18)
SOLID = (2, 3)
POSTS = (5, 6, 7)
RIM = 14
ALIKENESS = 30
SOFTEN = 5
ENTIRE = 0.95
SHOWN = 0.4
PLENTY = 0.7
TONED = 0.05
TONES = "tones.json"
THIN = 4
BINS = 16
SHADE = 25
ALIKE = 28
SPREAD = 2
GLARE = 225
WHITE = 0.8
MOSTLY = 0.6
SHOPFRONT = 3.9
ABOVE = 0.2
SHADOW = 60
LIGHT = 0.25
READABLE = 2000
PAVEMENT = 1500
USABLE = (25, 235)
BLUE = (1.08, 1.8)
SUNNIER = 1.5
STRENGTH = 0.7
DEEPEST = 60
FRAMED = 0.7
CONVINCING = 0.9
FINE = 0.5
BESIDE = 28
FEWEST = 60
PATCH = 16
ODD = 0.3
CRISP = 0.25
COARSE = 4
SOFT = 0.305
LEAFY = 0.5
BLOCKED = 0.3
GROUND = (0, 1)
PAVED = 0.35
DIM = 75
LIT = 85
MOST_LIFT = 0.5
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
CELL = 8
WIDEST = 32
TALLEST = 4
TOUCHING = 16
ALONE = 4
AHEAD = 0.15
GAP = 0.03
SAME = 0.45
BLEND = 24
REACH = 120
FOOT = 100
LONG = 20
FLAT = 0.6
STEEP = 2.0
SMALLER = 4
LEAST = 0.2
BLOCK = 8
HALF = 128


def skyish(pixels):
    red, green, blue = np.asarray(pixels, "f4").T
    return (blue >= 150) & (blue - red >= 45) & (blue >= green) & (green - red >= 0.3 * (blue - red))


def wall_tone(picture, solid):
    pixels = np.asarray(picture, "f4")[::THIN, ::THIN][solid[::THIN, ::THIN]]
    pixels = pixels[~skyish(pixels)]
    if len(pixels) < FEWEST:
        return None
    glare = pixels.min(axis=1) >= GLARE
    if glare.mean() < WHITE:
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


def balanced(picture, kinds, shown):
    pixels = np.asarray(picture, "f4")
    light = pixels.mean(axis=2)
    fair = shown & (light > USABLE[0]) & (light < USABLE[1])
    ground, wall = fair & np.isin(kinds, GROUND), fair & np.isin(kinds, SOLID)
    if ground.sum() < PAVEMENT or wall.sum() < READABLE:
        return picture
    red, _, blue = np.median(pixels[ground], axis=0)
    cast = blue / max(red, 1)
    if not BLUE[0] <= cast <= BLUE[1] or np.median(light[wall]) > SUNNIER * np.median(light[ground]):
        return picture
    shift = cast ** (STRENGTH / 2)
    return Image.fromarray((pixels * (shift, 1, 1 / shift)).clip(0, 255).astype("uint8"))


def around(spots, reach):
    for number, box in enumerate(ndimage.find_objects(spots), 1):
        window = tuple(slice(max(0, side.start - reach), side.stop + reach) for side in box)
        yield window, spots[window] == number


def trimmed(cleaner, picture, kinds, shown):
    solid = np.isin(kinds, SOLID) & shown
    green = ndimage.binary_closing((kinds == GREEN) & shown, iterations=JOIN) & shown
    deep = ndimage.distance_transform_edt(green)
    small = np.zeros_like(green)
    for window, spot in around(ndimage.label(green)[0], RIM + 2):
        rim = ndimage.binary_dilation(spot, iterations=RIM) & ~green[window]
        if spot.sum() >= FEWEST and deep[window][spot].max() <= DEEPEST and rim.any() and solid[window][rim].mean() >= FRAMED:
            small[window] |= spot
    if not small.any():
        return picture
    bare = cleaner.erase(picture, small)
    wall = np.isin(cleaner.finder.kinds(bare), SOLID)
    before, after = (ndimage.gaussian_gradient_magnitude(np.asarray(one.convert("L"), "f4"), 1) for one in (picture, bare))
    kept = np.zeros_like(green)
    for window, spot in around(ndimage.label(small)[0], BESIDE + 2):
        rim = ndimage.binary_dilation(spot, iterations=BESIDE) & ~ndimage.binary_dilation(spot, iterations=GROW) & solid[window]
        if rim.sum() >= FEWEST and wall[window][spot].mean() >= CONVINCING and after[window][spot].mean() >= FINE * before[window][rim].mean():
            kept[window] |= spot
    if not kept.any():
        return picture
    share = ndimage.gaussian_filter(ndimage.binary_dilation(kept, iterations=GROW + 2).astype("f4"), 2)[..., None]
    return Image.fromarray((np.asarray(picture, "f4") * (1 - share) + np.asarray(bare, "f4") * share).clip(0, 255).astype("uint8"))


def upper_wall(picture, solid):
    above = solid.copy()
    above[-round(SHOPFRONT * DENSITY) :] = False
    if above.sum() >= max(READABLE, ABOVE * solid.sum()):
        solid = above
    bright = solid & (np.asarray(picture, "f4").mean(axis=2) >= SHADOW)
    return bright if bright.sum() >= LIGHT * solid.sum() else solid


def finished_tones(target, record, finder):
    found = {}
    for entry in record:
        if entry["view"] != 0:
            continue
        whole = Image.open(target / f"{entry['building']}-{entry['edge']}-0.webp").convert("RGBA")
        picture = whole.convert("RGB")
        solid = upper_wall(picture, np.isin(finder.kinds(picture), SOLID) & (np.asarray(whole.getchannel("A")) >= HALF))
        size = int(solid.sum())
        tone = wall_tone(picture, solid) if size >= READABLE else None
        if tone and size > found.get(str(entry["building"]), {}).get("size", 0):
            found[str(entry["building"])] = {"color": tone, "size": size}
    return found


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


def lifted(picture, solid):
    pixels = np.asarray(picture, "f4")
    light = pixels.mean(axis=2)
    if solid.sum() < FEWEST:
        return picture
    middle = max(float(np.median(light[solid])), 1)
    if middle >= DIM:
        return picture
    power = max(np.log(LIT / 255) / np.log(middle / 255), MOST_LIFT)
    gain = (np.maximum(light, 1) / 255) ** (power - 1)
    return Image.fromarray((pixels * gain[..., None]).clip(0, 255).astype("uint8"))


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
        import torch
        import torch.jit._serialization as scripted

        self.torch = torch
        self.finder = Finder()
        self.device = self.finder.device
        self.eraser = scripted.load(str(ERASER), map_location="cpu").to(self.device).eval()

    def read(self, picture, margin, fit):
        kinds = self.finder.kinds(picture)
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
        paved = (np.isin(kinds, GROUND) & seen)[below:].sum() / max(seen[below:].sum(), 1)
        good = usable(sharp, leafy, moving) and faces(level_share(wall, seen[below:]), built, fit) and (fit is not None or paved <= PAVED)
        return solid.sum() / whole, solid, mask, kinds == SKY, kinds == GREEN, ((kinds == BUILDING) & seen).sum() / whole, np.isin(kinds, (GREEN, *POSTS)) & seen, good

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


def covered(alpha):
    return (alpha[-FOOT:] >= HALF).mean(axis=0) > MOSTLY


def coarse(image):
    rows, columns = image.shape[0] // CELL, image.shape[1] // CELL
    cells = image[: rows * CELL, : columns * CELL].reshape(rows, CELL, columns, CELL, 4)
    shown = (cells[..., 3] >= HALF).mean(axis=(1, 3)) > 0.9
    gray = cells[..., :3].mean(axis=(1, 3, 4))
    around = ndimage.gaussian_filter(np.where(shown, gray, 0), 5) / np.maximum(ndimage.gaussian_filter(shown.astype("f4"), 5), 1e-3)
    return np.dstack([np.where(shown, gray - around, 0), shown])


def matched(first, second):
    a, b = coarse(first), coarse(second)
    found = []
    for down in range(-TALLEST, TALLEST + 1):
        for right in range(-WIDEST, WIDEST + 1):
            if abs(right) >= a.shape[1] or abs(down) >= a.shape[0]:
                continue
            moved = np.nan_to_num(shift(b, (down, right)))
            both = (a[..., 1] > 0) & (moved[..., 1] > 0)
            if both.any(axis=0).sum() < TOUCHING:
                continue
            p, q = a[..., 0][both], moved[..., 0][both]
            found.append((float((p * q).sum() / np.sqrt((p * p).sum() * (q * q).sum() + 1e-6)), down, right))
    if not found:
        return None
    alike, down, right = max(found)
    other = max((value for value, _, column in found if abs(column - right) > ALONE), default=0)
    return (down * CELL, right * CELL) if alike >= SAME and alike - other >= AHEAD else None


def filled(base, other):
    first, second = np.asarray(base, "f4"), np.asarray(other, "f4")
    have = covered(first[..., 3])
    move = matched(first, second)
    if move is None:
        return None
    second = np.nan_to_num(shift(second, move))
    fine = offset(first[..., :3], second[..., :3], CELL)
    second = np.nan_to_num(shift(second, fine))
    give = covered(second[..., 3])
    both = (first[..., 3] >= HALF) & (second[..., 3] >= HALF)
    if (give & ~have).mean() < GAP:
        return None
    a, b = (side[..., :3].mean(axis=2)[both] for side in (first, second))
    gain = np.clip(np.median(a) / max(np.median(b), 1), 0.6, 1.6)
    second[..., :3] = np.clip(second[..., :3] * gain, 0, 255)
    inside = ndimage.distance_transform_edt(np.pad(have, 1, mode="edge"))[1:-1]
    share = np.where(give, np.clip(inside / BLEND, 0, 1), 1)[None, :, None]
    mixed = first * share + second * (1 - share)
    near = (inside < REACH)[None, :] & (first[..., 3] < HALF) & (first[..., :3].sum(axis=2) <= DARK)
    mixed = np.where((near & (second[..., 3] >= HALF))[..., None], second, mixed)
    lone = (first[..., 3] >= HALF) != (second[..., 3] >= HALF)
    mixed = np.where((lone & (share[..., 0] > 0) & (first[..., 3] >= HALF))[..., None], first, mixed)
    mixed[..., 3] = np.where(mixed[..., 3] >= HALF, 255, 0)
    return Image.fromarray(mixed.clip(0, 255).astype("uint8"), "RGBA")


def patched(base, other, hidden, blocked):
    first, second = np.asarray(base, "f4"), np.asarray(other, "f4")
    move = matched(first, second) if hidden.any() else None
    if move is None:
        return base, hidden
    fine = offset(first[..., :3], np.nan_to_num(shift(second, move))[..., :3], CELL)
    move = move[0] + fine[0], move[1] + fine[1]
    second = np.nan_to_num(shift(second, move))
    free = (second[..., 3] >= HALF) & ~(np.nan_to_num(shift(blocked.astype("f4")[..., None], move), nan=1)[..., 0] > 0)
    good = (first[..., 3] >= HALF) & ~hidden & free
    taken = np.zeros_like(hidden)
    result = first.copy()
    spots, count = ndimage.label(hidden)
    for number, box in enumerate(ndimage.find_objects(spots), 1):
        window = tuple(slice(max(0, side.start - RIM), side.stop + RIM) for side in box)
        spot = spots[window] == number
        rim = ndimage.binary_dilation(spot, iterations=RIM) & good[window]
        if rim.sum() < FEWEST:
            continue
        a, b = first[window][..., :3], second[window][..., :3]
        gain = np.clip(np.median(a[rim], axis=0) / np.maximum(np.median(b[rim], axis=0), 1), 0.6, 1.6)
        if np.abs(a[rim] - b[rim] * gain).mean() > ALIKENESS:
            continue
        use = spot & free[window]
        if use.sum() < ENTIRE * spot.sum():
            continue
        share = ndimage.gaussian_filter(ndimage.binary_dilation(use, iterations=SOFTEN).astype("f4"), SOFTEN / 2) * free[window]
        share = np.where(use, 1, share)[..., None]
        part = result[window]
        part[..., :3] = part[..., :3] * (1 - share) + (b * gain).clip(0, 255) * share
        taken[window] |= use
    return Image.fromarray(result.clip(0, 255).astype("uint8"), "RGBA"), hidden & ~taken


def steepness(near, kinds, shown):
    rows, columns = near.shape
    band = slice(int(rows * 0.25), int(rows * 0.85))
    solid = ((kinds == BUILDING) & shown)[band]
    held = np.where(solid, np.maximum(near[band], 0.01), np.nan)
    enough = solid.mean(axis=0) > 0.25
    if enough.mean() < LEAST:
        return 0.0
    line = np.nanmedian(held[:, enough], axis=0)
    return float(np.log(np.percentile(line, 92) / np.percentile(line, 8)))


def slant(cleaner, depth, picture):
    near = depth.near(picture)
    size = near.shape[::-1]
    small = picture.resize((max(64, picture.width // SMALLER), max(48, picture.height // SMALLER)), Image.BILINEAR)
    kinds = np.asarray(Image.fromarray(cleaner.finder.kinds(small).astype("uint8")).resize(size, Image.NEAREST))
    shown = np.asarray(picture.resize(size, Image.NEAREST), "f4").sum(axis=2) > DARK
    return steepness(near, kinds, shown)


def tried(whole, worth):
    return sorted(worth, key=lambda number: (number in whole, worth[number]), reverse=True)


def prepare(target, building, edge, views, slanted=lambda picture: 0.0):
    files = [target / f"{building}-{edge}-{entry['view']}.webp" for entry in views]
    full = [Image.open(file).convert("RGBA") for file in files]
    pictures = [picture.convert("RGB") for picture in full]
    seen = [(np.asarray(picture, "f4").sum(axis=2) > DARK).mean() for picture in pictures]
    whole = [number for number, share in enumerate(seen) if share >= WHOLE * max(seen)]
    odd = odd_shares(pictures)
    crisp = [crispness(picture) for picture in pictures]
    sharpest = max(max(crisp), 1e-6)
    worth = {number: CRISP * crisp[number] / sharpest - odd[number] - 2 * (1 - views[number].get("open", 1)) for number in range(len(views))}
    if len(views) > 1 and views[0]["length"] > LONG:
        for number in worth:
            worth[number] -= float(np.clip(slanted(pictures[number]) - FLAT, 0, STEEP))
    return files, full, pictures, whole, worth


def main():
    started = time.time()
    tidy(ROOT / "towns" / sys.argv[1] / "walls", Cleaner(), Depth(), started)


def tidy(target, cleaner, depth, started):
    record = json.loads((target / "walls.json").read_text())
    groups = {}
    for entry in record:
        if not entry.get("clean"):
            groups.setdefault((entry["building"], entry["edge"]), []).append(entry)
    swapped = erased = left = joined = uncovered = 0
    dropped = set()
    tones = json.loads((target / TONES).read_text()) if (target / TONES).exists() else {}
    for (building, edge), views in groups.items():
        views.sort(key=lambda entry: entry["view"])
        files, full, pictures, whole, worth = prepare(target, building, edge, views, lambda picture: slant(cleaner, depth, picture))
        for entry in views:
            entry["clean"] = True
            entry.pop("relief", None)
        shown, masks, skies, greens, solids, fronts, fit = {}, {}, {}, {}, {}, {}, []
        for number in tried(whole, worth):
            if fit and number not in whole:
                break
            share, solid, mask, sky, green, built, front, good = cleaner.read(pictures[number], views[number]["margin"], views[number].get("fit"))
            if good and share >= SHOWN and (number in whole or built >= SHOWN):
                fit.append(number)
            shown[number], masks[number], skies[number], greens[number], solids[number], fronts[number] = share, mask, sky, green, solid, front
            tone = wall_tone(lifted(pictures[number], solid), solid) if share >= TONED else None
            if tone and solid.sum() > tones.get(str(building), {}).get("size", 0):
                tones[str(building)] = {"color": tone, "size": int(solid.sum())}
            if good and share >= PLENTY and mask.mean() < CLEAR:
                break
        if not fit:
            dropped.add((building, edge))
            discard(files)
            continue
        best = max(fit, key=lambda number: worth[number] + shown[number] - masks[number].mean())
        for number in sorted(worth, key=worth.get, reverse=True):
            if number == best or covered(np.asarray(full[best].getchannel("A"))).mean() > 1 - GAP:
                continue
            good = number in fit or (number not in shown and cleaner.read(pictures[number], views[number]["margin"], views[number].get("fit"))[-1])
            whole_wall = filled(full[best], full[number]) if good else None
            if whole_wall:
                full[best], pictures[best] = whole_wall, whole_wall.convert("RGB")
                joined += 1
                _, solids[best], masks[best], skies[best], greens[best], _, fronts[best], _ = cleaner.read(pictures[best], views[best]["margin"], None)
        margin = round(views[best]["margin"] * DENSITY)
        roof = treetops(open_sky(np.asarray(full[best].getchannel("A")) < HALF, skies[best]), greens[best], margin)
        hidden = ndimage.binary_dilation(masks[best] | (fronts[best] & ~roof), iterations=GROW)
        before = hidden.sum()
        for number in sorted(worth, key=worth.get, reverse=True):
            if number == best or not hidden.any():
                continue
            if number not in shown:
                shown[number], solids[number], masks[number], skies[number], greens[number], _, fronts[number], _ = cleaner.read(pictures[number], views[number]["margin"], views[number].get("fit"))
            blocked = ndimage.binary_dilation(masks[number] | fronts[number] | skies[number], iterations=JOIN)
            full[best], hidden = patched(full[best], full[number], hidden, blocked)
        uncovered += hidden.sum() < before
        pictures[best] = full[best].convert("RGB")
        masks[best] &= hidden
        greens[best] &= hidden | roof
        swapped += best != 0
        lead(target, views, best)
        share = masks[best].mean()
        left += share > MOST
        wiped = CLEAR <= share <= MOST
        erased += wiped
        colors = cleaner.erase(pictures[best], masks[best]) if wiped else pictures[best]
        colors = lifted(colors, solids[best])
        clear = open_sky(np.asarray(full[best].getchannel("A")) < HALF, skies[best])
        clear |= treetops(clear, greens[best], round(views[best]["margin"] * DENSITY))
        if hollow(clear):
            dropped.add((building, edge))
            discard(files)
            continue
        if views[0].get("fit") is None:
            pixels, clear = squared(np.asarray(colors), clear, views[0]["margin"], DENSITY)
            colors = Image.fromarray(pixels)
        kinds = cleaner.finder.kinds(colors)
        colors = balanced(trimmed(cleaner, colors, kinds, ~clear), kinds, ~clear)
        colors.putalpha(Image.fromarray(np.where(clear, 0, 255).astype("uint8")))
        colors.save(files[0], quality=84)
    record = [entry for entry in record if (entry["building"], entry["edge"]) not in dropped]
    (target / "walls.json").write_text(json.dumps(record))
    (target / TONES).write_text(json.dumps(tones | finished_tones(target, record, cleaner.finder)))
    passed = json.loads((target / SKIPPED).read_text()) if (target / SKIPPED).exists() else []
    (target / SKIPPED).write_text(json.dumps(passed + sorted(dropped)))
    print(
        f"{len(groups)} walls checked, {len(dropped)} had no photo that shows the building, "
        f"{swapped} switched to a better photo, {erased} had cars or people erased, "
        f"{joined} filled in from another photo, {uncovered} had something in the way replaced from another photo, {left} left blocked, {time.time() - started:.0f}s"
    )

if __name__ == "__main__":
    main()
