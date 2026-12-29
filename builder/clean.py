from dataclasses import dataclass

import numpy as np
from PIL import Image
from scipy import ndimage

from camera import offset, shift
from facade import squared, stretched
from finder import BUILDING, GREEN, SKY
from home import MODELS
from machine import chip, plain
from photos import DENSITY

FINEST = 40


def sized(pixels, power=1):
    return max(1, round(pixels * (DENSITY / FINEST) ** power))


ERASER = MODELS / "lama" / "big-lama.pt"
MOVING = (11, 12, 13, 14, 15, 16, 17, 18)
SOLID = (2, 3)
POSTS = (5, 6, 7)
RIM = sized(14)
ALIKENESS = 30
SOFTEN = sized(5)
ENTIRE = 0.95
SHOWN = 0.4
PLENTY = 0.7
TONED = 0.05
THIN = sized(4)
TINTS = 60
TINT = 3
SHADE = 25
CLOSE = 8
BLUR = 2
LEAF = 1.04
BURNT = 250
TINGED = 20
LIGHTS = np.array([[0.4339, 0.3762, 0.1899], [0.2126, 0.7152, 0.0722], [0.0177, 0.1095, 0.8728]])
DUSK, GLOOM, RAISED, NEUTRAL = 1.25, 140, 130, (1.05, 1, 0.94)
GLARE = 225
WHITE = 0.8
MOSTLY = 0.6
SHOPFRONT = 3.9
ABOVE = 0.2
SHADOW = 60
LIGHT = 0.25
READABLE = sized(2000, 2)
PAVEMENT = 60
USABLE = (25, 235)
BLUE = (1.08, 1.8)
SUNNIER = 1.5
STRENGTH = 0.7
DEEPEST = sized(60)
FRAMED = 0.7
CONVINCING = 0.9
FINE = 0.5
BESIDE = sized(28)
FEWEST = sized(60, 2)
PATCH = sized(16)
ODD = 0.3
ASIDE, UNSURE, DOUBT = 0.7, 0.15, 0.8
DARK = 24
WHOLE = 0.92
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
LOWEST = sized(200)
CLEAR = 0.004
MOST = 0.3
JOIN = sized(6)
GROW = sized(9)
CELL = sized(8)
WIDEST = 32
TALLEST = 4
TOUCHING = 16
ALONE = 4
AHEAD = 0.15
GAP = 0.03
SAME = 0.45
BLEND = sized(24)
REACH = sized(120)
FOOT = sized(100)
LONG = 20
FLAT = 0.6
STEEP = 2.0
LEAST = 0.2
SIDES = (128, 256, 512, 1024, 2048)
MOST_AT_ONCE, STRIDE = 256 * 512, 8
CONTEXT = 48
HALF = 128


def skyish(pixels):
    red, green, blue = np.asarray(pixels, "f4").T
    return (blue >= 150) & (blue - red >= 45) & (blue >= green) & (green - red >= 0.3 * (blue - red))


def tinted(pixels):
    share = np.asarray(pixels, "f4") / 255
    share = np.where(share <= 0.04045, share / 12.92, ((share + 0.055) / 1.055) ** 2.4) @ LIGHTS.T
    x, y, z = np.where(share > 0.008856, np.cbrt(share), 7.787 * share + 16 / 116).T
    return np.column_stack([500 * (x - y), 200 * (y - z)])


def daylit(color):
    red, _, blue = color
    if blue <= DUSK * red or blue >= GLOOM:
        return color
    return np.array(NEUTRAL) * max(RAISED, float(np.mean(color)))


def daytime(color):
    return "#%02x%02x%02x" % tuple(int(v) for v in daylit([int(color[at : at + 2], 16) for at in (1, 3, 5)]))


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
    tints = tinted(pixels)
    counts = np.zeros((TINTS, TINTS))
    np.add.at(counts, tuple((tints / TINT + TINTS / 2).clip(0, TINTS - 1).astype(int).T), 1)
    smooth = ndimage.gaussian_filter(counts, BLUR)
    common = (np.array(np.unravel_index(smooth.argmax(), smooth.shape)) + 0.5 - TINTS / 2) * TINT
    near = pixels[np.hypot(*(tints - common).T) < CLOSE]
    return "#%02x%02x%02x" % tuple(int(v) for v in daylit(np.median(near if len(near) else pixels, axis=0)))


def grayed(paving, wall):
    paving, wall = (part[(part.mean(axis=1) > USABLE[0]) & (part.mean(axis=1) < USABLE[1])] for part in (paving, wall))
    if len(paving) < PAVEMENT or len(wall) < READABLE:
        return np.ones(3)
    red, _, blue = card = np.median(paving, axis=0)
    if not BLUE[0] <= blue / max(red, 1) <= BLUE[1] or np.median(wall.mean(axis=1)) > SUNNIER * np.median(paving.mean(axis=1)):
        return np.ones(3)
    return np.maximum((np.sqrt(red * blue) / card) ** STRENGTH, (0, 1, 0))


def around(spots, reach):
    for number, box in enumerate(ndimage.find_objects(spots), 1):
        window = tuple(slice(max(0, side.start - reach), side.stop + reach) for side in box)
        yield window, spots[window] == number


def bushes(kinds, shown):
    solid = np.isin(kinds, SOLID) & shown
    green = ndimage.binary_closing((kinds == GREEN) & shown, iterations=JOIN) & shown
    small = np.zeros_like(green)
    if not green.any():
        return small
    deep = ndimage.distance_transform_edt(green)
    for window, spot in around(ndimage.label(green)[0], RIM + 2):
        rim = ndimage.binary_dilation(spot, iterations=RIM) & ~green[window]
        if spot.sum() >= FEWEST and deep[window][spot].max() <= DEEPEST and rim.any() and solid[window][rim].mean() >= FRAMED:
            small[window] |= spot
    return small


def erased(cleaner, picture, moving, small, solid):
    if not (moving.any() or small.any()):
        return picture
    bare = cleaner.erase(picture, moving | small)
    kept = moving.copy()
    if small.any():
        wall = np.isin(cleaner.finder.kinds(bare), SOLID)
        before, after = (ndimage.gaussian_gradient_magnitude(np.asarray(one.convert("L"), "f4"), 1) for one in (picture, bare))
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


def finished_tone(picture, solid):
    solid = upper_wall(picture, solid)
    size = int(solid.sum())
    tone = wall_tone(picture, solid) if size >= READABLE else None
    return {"color": tone, "size": size} if tone else None


def wall_below(picture, bottom, eave):
    if not eave:
        return None
    shown = np.asarray(picture)[..., 3] > 127
    shown[: max(0, picture.height - round((eave - bottom) * DENSITY))] = False
    shown = upper_wall(picture.convert("RGB"), shown)
    tone = wall_tone(picture.convert("RGB"), shown) if shown.sum() >= READABLE else None
    return {"color": tone, "size": int(shown.sum())} if tone else None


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


@dataclass
class Reading:
    shown: float
    built: float
    good: bool
    solid: np.ndarray
    moving: np.ndarray
    sky: np.ndarray
    green: np.ndarray
    front: np.ndarray


def reading(picture, kinds, margin, fit):
    seen = (np.asarray(picture, "f4").sum(axis=2) > DARK) & (kinds != SKY)
    solid = np.isin(kinds, SOLID) & seen
    moving = np.isin(kinds, MOVING)
    moving[: max(0, picture.height - LOWEST)] = False
    whole = max(seen.sum(), 1)
    leafy = ((kinds == GREEN) & seen).sum() / whole
    blocked = (np.isin(kinds, MOVING) & seen).sum() / whole
    below = min(round(margin * DENSITY), picture.height // 2)
    wall = picture.crop((0, below, picture.width, picture.height))
    built = ((kinds == BUILDING) & seen)[below:].mean()
    paved = (np.isin(kinds, GROUND) & seen)[below:].sum() / max(seen[below:].sum(), 1)
    good = usable(sharpness(picture, seen), leafy, blocked) and faces(level_share(wall, seen[below:]), built, fit) and (fit is not None or paved <= PAVED)
    return Reading(solid.sum() / whole, ((kinds == BUILDING) & seen).sum() / whole, good, solid, moving, kinds == SKY, kinds == GREEN, np.isin(kinds, (GREEN, *POSTS)) & seen)


class Eraser:
    def __init__(self, device=None):
        import torch
        import torch.jit._serialization as scripted

        self.torch = torch
        self.device = device or chip()
        self.model = scripted.load(str(ERASER), map_location="cpu").float().to(self.device).eval()

    def fill(self, colors, hidden):
        torch = self.torch
        if plain() and hidden.size > MOST_AT_ONCE:
            small = tuple(int(side * (MOST_AT_ONCE / hidden.size) ** 0.5) // STRIDE * STRIDE for side in hidden.shape)
            covers = np.asarray(Image.fromarray(hidden).convert("L").resize(small[::-1], Image.BOX)) > 0
            filled = self.fill(np.array(Image.fromarray(colors).resize(small[::-1], Image.BOX)), covers)
            return np.where(hidden[..., None], np.asarray(Image.fromarray(filled).resize(hidden.shape[::-1], Image.BICUBIC)), colors)
        with torch.no_grad():
            given = torch.from_numpy(colors).to(self.device).permute(2, 0, 1)[None].float() / 255
            mask = torch.from_numpy(hidden).to(self.device)[None, None].float()
            filled = self.model(given, mask)[0].permute(1, 2, 0)
            return (filled * 255).clamp(0, 255).to(torch.uint8).cpu().numpy()


def roomy(size):
    return next((side for side in SIDES if side >= size), -(-size // SIDES[0]) * SIDES[0])


def prepared(picture, mask):
    mask = ndimage.binary_dilation(mask | ndimage.binary_closing(mask, iterations=JOIN), iterations=GROW)
    rows, columns = np.flatnonzero(mask.any(axis=1)), np.flatnonzero(mask.any(axis=0))
    window = slice(max(0, rows[0] - CONTEXT), min(picture.height, rows[-1] + CONTEXT)), slice(max(0, columns[0] - CONTEXT), min(picture.width, columns[-1] + CONTEXT))
    part, spot = np.asarray(picture)[window], mask[window]
    extra = tuple((0, roomy(size) - size) for size in spot.shape)
    return window, np.pad(part, (*extra, (0, 0)), mode="reflect"), np.pad(spot, extra)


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
    (a, known), (b, shown) = ((side[..., 0], side[..., 1] > 0) for side in (coarse(first), coarse(second)))
    rows, columns = a.shape
    found = []
    for down in range(-TALLEST, TALLEST + 1):
        for right in range(-WIDEST, WIDEST + 1):
            if abs(right) >= columns or abs(down) >= rows:
                continue
            here = slice(max(0, down), rows + min(0, down)), slice(max(0, right), columns + min(0, right))
            there = slice(max(0, -down), rows - max(0, down)), slice(max(0, -right), columns - max(0, right))
            both = known[here] & shown[there]
            if both.any(axis=0).sum() < TOUCHING:
                continue
            p, q = a[here][both], b[there][both]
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


def slant(depth, picture, kinds):
    near = depth.near(picture)
    size = near.shape[::-1]
    small = np.asarray(Image.fromarray(kinds.astype("uint8")).resize(size, Image.NEAREST))
    shown = np.asarray(picture.resize(size, Image.NEAREST), "f4").sum(axis=2) > DARK
    return steepness(near, small, shown)


def tried(whole, worth):
    return sorted(worth, key=lambda number: (number in whole, worth[number]), reverse=True)


def weighed(depth, views, pictures):
    seen = [(np.asarray(picture, "f4").sum(axis=2) > DARK).mean() for picture in pictures]
    whole = [number for number, share in enumerate(seen) if share >= WHOLE * max(seen)]
    odd = odd_shares(pictures)
    crisp = [crispness(picture) for picture in pictures]
    sharpest = max(max(crisp), 1e-6)
    worth = {number: CRISP * crisp[number] / sharpest - odd[number] - view["burnt"] - ASIDE * (1 - view["facing"]) - UNSURE * (view["fit"] is None) - DOUBT * (1 - view["trust"]) - 2 * (1 - view["open"]) for number, view in enumerate(views)}
    if len(views) > 1 and views[0]["length"] > LONG:
        for number in worth:
            worth[number] -= float(np.clip(slant(depth, pictures[number], views[number]["kinds"]) - FLAT, 0, STEEP))
    return whole, worth


def larger(one, other):
    return max((tone for tone in (one, other) if tone), key=lambda tone: tone["size"], default=None)


def bands(tone):
    return np.array([int(tone["color"][at : at + 2], 16) for at in (1, 3, 5)], float)


def voted(tones):
    return min(tones, key=lambda one: sum(other["size"] * np.linalg.norm(bands(one) - bands(other)) for other in tones), default=None)


def believable(tone):
    red, green, blue = bands(tone)
    high, low = max(red, green, blue), min(red, green, blue)
    return green <= LEAF * max(red, blue) and (high < BURNT or high - low < TINGED)


def toned(picture, found):
    if found.shown < TONED:
        return None
    color = wall_tone(lifted(picture, found.solid), found.solid)
    return color and {"color": color, "size": int(found.solid.sum())}


def glimpsed(view):
    picture = view["picture"].convert("RGB")
    tone = toned(picture, reading(picture, view["kinds"], view["margin"], view["fit"]))
    return tone if tone and believable(tone) else None


def tidied(cleaner, depth, views):
    full = [view["picture"] for view in views]
    pictures = [picture.convert("RGB") for picture in full]
    kinds = [view["kinds"] for view in views]
    whole, worth = weighed(depth, views, pictures)
    reads, fit, tone = {}, [], None

    def read(number):
        if number not in reads:
            reads[number] = reading(pictures[number], kinds[number], views[number]["margin"], views[number]["fit"])
        return reads[number]

    for number in tried(whole, worth):
        if fit and number not in whole:
            break
        found = read(number)
        if found.good and found.shown >= SHOWN and (number in whole or found.built >= SHOWN):
            fit.append(number)
        tone = larger(tone, toned(pictures[number], found))
        if found.good and found.shown >= PLENTY and found.moving.mean() < CLEAR:
            break
    if not fit:
        return None, tone
    best = max(fit, key=lambda number: worth[number] + reads[number].shown - reads[number].moving.mean())
    others = [number for number in sorted(worth, key=worth.get, reverse=True) if number != best]
    margin = views[best]["margin"]
    for number in others:
        if covered(np.asarray(full[best].getchannel("A"))).mean() > 1 - GAP:
            break
        joined = filled(full[best], full[number]) if number in fit or (number not in reads and read(number).good) else None
        if joined:
            full[best], pictures[best] = joined, joined.convert("RGB")
            kinds[best] = cleaner.finder.kinds(pictures[best])
            reads[best] = reading(pictures[best], kinds[best], margin, None)
    found = reads[best]
    roof = treetops(open_sky(np.asarray(full[best].getchannel("A")) < HALF, found.sky), found.green, round(margin * DENSITY))
    hidden = ndimage.binary_dilation(found.moving | (found.front & ~roof), iterations=GROW)
    before = hidden.copy()
    for number in others:
        if not hidden.any():
            break
        other = read(number)
        blocked = ndimage.binary_dilation(other.moving | other.front | other.sky, iterations=JOIN)
        full[best], hidden = patched(full[best], full[number], hidden, blocked)
    picture = full[best].convert("RGB")
    labels = np.where(before & ~hidden, BUILDING, kinds[best])
    clear = open_sky(np.asarray(full[best].getchannel("A")) < HALF, found.sky)
    clear |= treetops(clear, found.green & (hidden | roof), round(margin * DENSITY))
    above = views[best]["above"]
    if hollow(clear if above is None else clear[~above]):
        return None, tone
    moving = found.moving & hidden
    if not CLEAR <= moving.mean() <= MOST:
        moving = np.zeros_like(moving)
    small = bushes(labels, ~clear)
    picture = erased(cleaner, picture, moving, small, np.isin(labels, SOLID) & ~clear)
    labels = np.where(moving, BUILDING, labels)
    picture, stretch = lifted(picture, found.solid), 1.0
    if above is not None:
        pixels, clear, stretch = stretched(np.asarray(picture), clear, above)
        picture = Image.fromarray(pixels)
    elif views[best]["fit"] is None:
        pixels, clear = squared(np.asarray(picture), clear, margin, DENSITY)
        picture = Image.fromarray(pixels)
    done = finished_tone(picture, np.isin(labels, SOLID) & ~clear)
    picture.putalpha(Image.fromarray(np.where(clear, 0, 255).astype("uint8")))
    return (best, picture, stretch), done or tone
