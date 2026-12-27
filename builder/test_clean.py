import numpy as np
from PIL import Image, ImageDraw

from clean import LEVEL, SOFT, believable, bushes, daylit, erased, faces, filled, grayed, hollow, level_share, lifted, odd_shares, open_sky, patched, prepared, roomy, sharpness, skyish, steepness, tidied, treetops, tried, upper_wall, usable, voted, wall_below, wall_tone
from finder import BUILDING, SKY
from photos import DENSITY


def test_sky_behind_a_wire_is_opened():
    sky = np.zeros((100, 100), bool)
    sky[:60, :40] = True
    sky[30:33, :40] = False
    result = open_sky(np.zeros_like(sky), sky)
    assert result[:55, :35].all()
    assert not result[:, 50:].any()


def test_sky_reflected_in_a_window_stays():
    sky = np.zeros((100, 100), bool)
    sky[:10] = True
    sky[40:60, 40:60] = True
    result = open_sky(np.zeros_like(sky), sky)
    assert result[:10].all()
    assert not result[30:].any()


def test_wall_tone_ignores_trees_and_dark_windows():
    pixels = np.full((120, 120, 3), (170, 80, 60), "uint8")
    pixels[:, :50] = (40, 120, 30)
    pixels[40:60, 60:80] = (15, 15, 20)
    solid = np.ones((120, 120), bool)
    solid[:, :50] = False
    tone = wall_tone(Image.fromarray(pixels), solid)
    assert tone == "#aa503c"


def test_wall_tone_needs_enough_wall():
    assert wall_tone(Image.new("RGB", (40, 40)), np.zeros((40, 40), bool)) is None


def test_a_view_with_something_in_the_way_stands_out():
    clear = np.full((160, 320, 3), 150, "uint8")
    blocked = clear.copy()
    blocked[:, 220:] = 30
    shares = odd_shares([Image.fromarray(view) for view in (blocked, clear, clear)])
    assert shares[0] > 0.25
    assert shares[1] == shares[2] == 0


def test_brightness_alone_is_not_an_obstruction():
    dim = Image.new("RGB", (320, 160), (90, 90, 90))
    bright = Image.new("RGB", (320, 160), (180, 180, 180))
    assert odd_shares([dim, bright, bright]) == [0, 0, 0]


def test_glaring_white_trim_does_not_outvote_brick():
    noise = np.random.default_rng(1).integers(-25, 26, (120, 120, 3))
    pixels = (np.array([165, 95, 80]) + noise).astype("uint8")
    pixels[:, :45] = 255
    tone = wall_tone(Image.fromarray(pixels), np.ones((120, 120), bool))
    red, green, blue = (int(tone[at : at + 2], 16) for at in (1, 3, 5))
    assert red > green + 40 and red > blue + 40


def test_even_trim_does_not_outvote_brick_of_many_shades():
    shade = np.random.default_rng(2).uniform(0.55, 1.35, (120, 120, 1))
    pixels = (np.array([150, 90, 72]) * shade).clip(0, 255).astype("uint8")
    pixels[:, :40] = (205, 200, 190)
    red, green, blue = (int(wall_tone(Image.fromarray(pixels), np.ones((120, 120), bool))[at : at + 2], 16) for at in (1, 3, 5))
    assert red > green * 1.4 and red > blue * 1.6


def test_the_color_most_walls_agree_on_wins_over_a_larger_odd_one():
    brick, near, odd = {"color": "#96604a", "size": 300}, {"color": "#8f5c48", "size": 260}, {"color": "#fff4c0", "size": 500}
    assert voted([odd, brick, near]) == brick
    assert voted([odd, brick]) == odd and voted([]) is None


def test_leaves_and_glare_are_not_believed_as_the_color_of_a_wall():
    colors = {"#445d44": False, "#7b8958": False, "#ffffd6": False, "#96604a": True, "#ffffff": True, "#c9c8a7": True, "#5c7a8a": True}
    assert {color: bool(believable({"color": color})) for color in colors} == colors


def test_a_small_photo_blown_up_counts_as_soft():
    noise = np.random.default_rng(1).integers(0, 255, (200, 300, 3), "uint8")
    crisp = Image.fromarray(noise)
    blown = crisp.resize((30, 20), Image.BOX).resize((300, 200), Image.BICUBIC)
    shown = np.ones((200, 300), bool)
    assert sharpness(blown, shown) < SOFT < sharpness(crisp, shown)


def test_trees_and_cars_make_a_photo_unusable():
    assert usable(0.5, 0.2, 0.0)
    assert not usable(0.5, 0.6, 0.0)
    assert not usable(0.5, 0.2, 0.4)


def boards(drop):
    picture = Image.new("RGB", (300, 200), (200, 190, 170))
    draw = ImageDraw.Draw(picture)
    for y in range(-200, 400, 20):
        draw.line((0, y, 300, y + drop), fill=(90, 80, 70), width=3)
    return picture


def test_boards_running_away_from_the_street_are_not_level():
    shown = np.ones((200, 300), bool)
    assert level_share(boards(0), shown) > 0.9
    assert level_share(boards(80), shown) < LEVEL


def test_a_slanted_or_unbuilt_view_is_not_a_wall():
    assert faces(0.4, 0.7, None)
    assert not faces(0.1, 0.7, None)
    assert not faces(0.2, 0.0, None)
    assert faces(0.5, 0.0, None)


def test_a_matched_roofline_outranks_slanted_lines():
    assert faces(0.1, 0.0, 0.2)


def test_trees_above_the_roof_are_cut_but_trees_on_the_wall_stay():
    clear = np.zeros((100, 100), bool)
    green = np.zeros_like(clear)
    green[:40, :50] = True
    green[70:, 60:] = True
    result = treetops(clear, green, 30)
    assert result[:30, :50].all()
    assert not result[30:].any()
    assert not result[:, 50:].any()


def test_a_photo_that_was_mostly_cut_away_is_dropped():
    clear = np.ones((100, 100), bool)
    clear[:, :20] = False
    assert hollow(clear)
    clear[:, :60] = False
    assert not hollow(clear)


def blocks(seed):
    random = np.random.default_rng(seed)
    gray = np.repeat(np.repeat(random.integers(5, 220, (10, 40, 1)), 20, axis=0), 20, axis=1)
    return np.dstack([gray, gray, gray, np.full_like(gray, 255)]).astype("uint8")


def test_a_gap_is_filled_from_another_photo_of_the_same_wall():
    whole = blocks(3)
    part, other = whole.copy(), whole.copy()
    part[:, 500:] = 0
    other[:, :200] = 0
    result = np.asarray(filled(Image.fromarray(part), Image.fromarray(other)), "f4")
    assert np.abs(result - whole).mean() < 6
    assert (result[..., 3] == 255).all()


def test_a_gap_is_not_filled_from_a_photo_of_something_else():
    part = blocks(3)
    part[:, 500:] = 0
    assert filled(Image.fromarray(part), Image.fromarray(blocks(8))) is None


def test_a_nearer_wall_in_front_reads_as_steep():
    kinds, shown = np.full((40, 100), BUILDING), np.ones((40, 100), bool)
    flat = np.full((40, 100), 3.0)
    blocked = flat.copy()
    blocked[:, 40:] = 20
    assert steepness(flat, kinds, shown) == 0
    assert steepness(blocked, kinds, shown) > 1.5


def test_a_photo_with_hardly_any_building_is_not_judged():
    near = np.linspace(1, 20, 100)[None].repeat(40, axis=0)
    assert steepness(near, np.zeros((40, 100), int), np.ones((40, 100), bool)) == 0


def test_photos_that_show_part_of_a_wall_are_tried_last():
    assert tried([1, 2], {0: 0.9, 1: 0.2, 2: 0.4, 3: 0.5}) == [2, 1, 0, 3]


def test_a_photo_that_sits_metres_off_is_moved_before_it_fills_a_gap():
    whole = blocks(3)
    part = whole.copy()
    part[:, 500:] = 0
    other = np.roll(whole, 120, axis=1)
    other[:, :200] = 0
    result = np.asarray(filled(Image.fromarray(part), Image.fromarray(other)), "f4")
    assert np.abs(result[:, 510:670, :3] - whole[:, 510:670, :3]).mean() < 6


def test_a_repeating_wall_is_left_alone():
    column = blocks(3)[:, :80]
    whole = np.tile(column, (1, 10, 1))
    part = whole.copy()
    part[:, 500:] = 0
    assert filled(Image.fromarray(part), Image.fromarray(whole)) is None


def test_a_dim_wall_is_lifted_and_keeps_its_color():
    solid = np.ones((60, 60), bool)
    dim = np.full((60, 60, 3), (50, 25, 20), "uint8")
    bright = np.asarray(lifted(Image.fromarray(dim), solid), "f4")[30, 30]
    assert 78 < bright.mean() < 92
    assert abs(bright[0] / bright[1] - 2) < 0.1


def test_a_well_lit_wall_is_left_alone():
    picture = Image.fromarray(np.full((60, 60, 3), 110, "uint8"))
    assert lifted(picture, np.ones((60, 60), bool)) is picture


def test_sky_in_a_photo_never_becomes_the_color_of_the_wall():
    picture = np.full((200, 200, 3), (76, 163, 255), "uint8")
    solid = np.ones((200, 200), bool)
    assert wall_tone(Image.fromarray(picture), solid) is None
    picture[120:] = (150, 90, 70)
    tone = wall_tone(Image.fromarray(picture), solid)
    assert tone == "#965a46"


def test_painted_and_shaded_walls_are_not_taken_for_sky():
    assert not skyish([(65, 86, 116), (150, 60, 50), (120, 130, 140), (200, 200, 210), (110, 121, 183)]).any()


def test_a_tree_in_one_photo_is_replaced_by_the_wall_seen_in_another():
    rng = np.random.default_rng(4)
    wall = np.kron(rng.integers(60, 200, (30, 60, 3)), np.ones((12, 12, 1))).astype("uint8")
    alpha = np.full((*wall.shape[:2], 1), 255, "uint8")
    first = np.dstack([wall, alpha])
    hidden = np.zeros(wall.shape[:2], bool)
    hidden[100:260, 200:300] = True
    first[hidden, :3] = (20, 90, 20)
    second = np.dstack([np.clip(wall * 0.9, 0, 255).astype("uint8"), alpha])
    blocked = np.zeros_like(hidden)
    result, rest = patched(Image.fromarray(first), Image.fromarray(second), hidden, blocked)
    assert not rest.any()
    assert np.abs(np.asarray(result)[hidden, :3].astype(int) - wall[hidden]).mean() < 8
    blocked[100:260, 200:240] = True
    _, rest = patched(Image.fromarray(first), Image.fromarray(second), hidden, blocked)
    assert rest.sum() == hidden.sum()
    blocked[hidden] = True
    result, rest = patched(Image.fromarray(first), Image.fromarray(second), hidden, blocked)
    assert rest.sum() == hidden.sum()


def test_a_photo_of_a_different_wall_never_patches():
    rng = np.random.default_rng(5)
    make = lambda: np.dstack([np.kron(rng.integers(0, 255, (30, 60, 3)), np.ones((12, 12, 1))), np.full((360, 720), 255)]).astype("uint8")
    hidden = np.zeros((360, 720), bool)
    hidden[100:200, 100:200] = True
    _, rest = patched(Image.fromarray(make()), Image.fromarray(make()), hidden, np.zeros_like(hidden))
    assert rest.sum() == hidden.sum()


def test_a_tall_building_is_colored_from_above_its_shopfront():
    solid = np.ones((400, 200), bool)
    picture = Image.new("RGB", (200, 400), (180, 90, 70))
    assert not upper_wall(picture, solid)[-75:].any()
    assert upper_wall(picture, solid)[:300].all()


def test_a_low_building_still_gets_a_color_without_its_dark_windows():
    pixels = np.full((75, 200, 3), 150, "uint8")
    pixels[:, :80] = 10
    kept = upper_wall(Image.fromarray(pixels), np.ones((75, 200), bool))
    assert kept[:, 80:].all() and not kept[:, :80].any()


def street(wall, paving, count=200):
    return grayed(np.tile(paving, (count, 1)), np.tile(wall, (20000, 1)))


def test_a_wall_in_blue_shade_is_warmed_by_how_blue_its_pavement_is():
    red, green, blue = street((110, 105, 110), (80, 91.7, 105))
    assert red > 1.05 and blue < 0.95 and abs(green - 1) < 0.01


def test_a_wall_in_purple_shade_gets_the_green_its_pavement_lacks():
    red, green, blue = street((80, 65, 80), (60, 60, 72))
    assert green > 1.05 and red > 1.05 and blue < 0.95
    assert street((80, 90, 85), (60, 72, 72))[1] == 1


def test_a_sunlit_wall_neutral_pavement_brick_paving_and_neon_are_left_alone():
    for wall, paving in (((200, 180, 160), (60, 70, 85)), ((110, 105, 110), (90, 90, 90)), ((110, 105, 110), (120, 80, 85)), ((40, 30, 120), (30, 40, 120))):
        assert (street(wall, paving) == 1).all()
    assert (street((110, 105, 110), (80, 90, 105), 20) == 1).all()


class Gardener:
    def __init__(self, fill, after=2):
        self.fill, self.after, self.finder = fill, after, self

    def erase(self, picture, mask):
        return Image.fromarray(np.where(mask[..., None], self.fill, np.asarray(picture)).astype("uint8"))

    def kinds(self, picture):
        return np.full((picture.height, picture.width), self.after)


def trimmed(cleaner, picture, kinds, shown):
    return erased(cleaner, picture, np.zeros_like(shown), bushes(kinds, shown), (kinds == BUILDING) & shown)


def planted(size):
    wall = np.random.default_rng(1).integers(120, 180, (300, 300, 3), "uint8")
    pixels, kinds = wall.copy(), np.full((300, 300), 2)
    spot = (slice(150 - size, 150 + size),) * 2
    pixels[spot], kinds[spot] = (20, 120, 20), 8
    return Image.fromarray(pixels), kinds, np.ones((300, 300), bool), wall


def test_a_small_bush_is_erased_when_what_is_painted_in_looks_like_the_wall():
    picture, kinds, shown, wall = planted(20)
    assert np.asarray(trimmed(Gardener(wall), picture, kinds, shown))[150, 150].min() >= 119


def test_a_big_tree_a_smear_and_a_patch_that_is_not_wall_stay_as_they_were():
    picture, kinds, shown, wall = planted(100)
    assert trimmed(Gardener(wall), picture, kinds, shown) is picture
    picture, kinds, shown, wall = planted(20)
    assert trimmed(Gardener(np.full_like(wall, 150)), picture, kinds, shown) is picture
    assert trimmed(Gardener(wall, after=8), picture, kinds, shown) is picture


class Painter:
    finder = property(lambda self: self)

    def kinds(self, picture):
        return np.full((picture.height, picture.width), BUILDING)

    def erase(self, picture, mask):
        return Image.fromarray(np.where(mask[..., None], (10, 200, 10), np.asarray(picture)).astype("uint8"))

    def near(self, picture):
        return np.full((picture.height // 4, picture.width // 4), 3.0)


def front():
    pixels = blocks(3)
    pixels[..., :3] = np.clip(pixels[..., :3] + np.random.default_rng(6).integers(-60, 60, (200, 800, 1)), 0, 255)
    return pixels


def shown(pixels, **changes):
    picture = Image.fromarray(pixels)
    kinds = np.where(pixels[..., 3] > 0, BUILDING, SKY)
    return {"picture": picture, "kinds": kinds, "burnt": 0, "facing": 1, "margin": 0, "above": None, "fit": 0.1, "trust": 1, "open": 1, "length": 40, **changes}


def test_the_whole_photo_is_chosen_over_the_partial_one():
    whole, part = front(), front()
    part[:, 300:] = 0
    (chosen, picture, _), tone = tidied(Painter(), Painter(), [shown(part), shown(whole)])
    assert chosen == 1 and tone["size"] > 0
    assert (np.asarray(picture)[..., 3] == 255).all()


def test_a_straight_photo_is_chosen_over_a_slanted_or_burnt_one():
    views = [shown(front(), facing=0.4), shown(front(), burnt=0.5), shown(front()), shown(front(), fit=None), shown(front(), trust=0.5)]
    assert tidied(Painter(), Painter(), views)[0][0] == 2


def test_a_wall_with_no_usable_photo_gets_no_picture_but_keeps_its_color():
    found, tone = tidied(Painter(), Painter(), [shown(np.full((200, 800, 4), (150, 90, 70, 255), "uint8"), fit=None)])
    assert found is None
    assert tone["color"] == "#965a46"


def test_a_car_in_front_is_painted_over():
    pixels = front()
    kinds = np.full(pixels.shape[:2], BUILDING)
    kinds[140:200, 300:420] = 13
    found, _ = tidied(Painter(), Painter(), [shown(pixels, kinds=kinds)])
    assert tuple(np.asarray(found[1])[175, 360, :3]) == (10, 200, 10)
    assert (np.asarray(found[1])[60, 100, :3] == pixels[60, 100, :3]).all()


def test_the_sky_above_a_known_roofline_is_cut():
    above = np.zeros((200, 800), bool)
    above[:50, :400] = True
    found, _ = tidied(Painter(), Painter(), [shown(front(), above=above)])
    alpha = np.asarray(found[1])[..., 3]
    assert (alpha[above] == 0).all() and (alpha[~above] == 255).all()


def test_only_the_area_around_the_mark_is_sent_to_be_painted():
    mask = np.zeros((400, 900), bool)
    mask[200:220, 500:530] = True
    window, part, spot = prepared(Image.new("RGB", (900, 400)), mask)
    assert part.shape[:2] == spot.shape == (128, 256) and spot.sum() < 60 * 70
    assert window[0].start < 200 and window[1].stop > 530


def test_pictures_to_paint_come_in_a_few_sizes():
    assert [roomy(size) for size in (5, 128, 129, 700, 2100)] == [128, 128, 256, 1024, 2176]


def test_blue_dusk_is_not_the_wall_color():
    dusk = daylit((76, 100, 129))
    assert dusk[2] < dusk[0] and dusk.mean() >= 125
    assert daylit((120, 150, 200)) == (120, 150, 200)
    assert daylit((90, 50, 45)) == (90, 50, 45)


def test_the_wall_color_is_read_below_the_eave():
    picture = Image.new("RGBA", (200, 200), (220, 200, 195, 255))
    picture.paste((120, 40, 40, 255), (0, 100, 200, 200))
    below = wall_below(picture, 0, 100 / DENSITY)
    assert int(below["color"][1:3], 16) > 2 * int(below["color"][3:5], 16)
    assert wall_below(picture, 0, None) is None
