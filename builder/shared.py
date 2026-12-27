import io
import json
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt

from endpoints import PEOPLE, SURFACE_FILES, SURFACE_INFO
from skin import prepare

TARGET = Path(__file__).parent.parent / "towns" / "shared"
AGENT = {"User-Agent": "game-asset-fetch/1.0"}
LEVEL = 0.35
SURFACES = {
    "brick": "red_brick",
    "painted": "painted_brick",
    "stone": "large_sandstone_blocks_01",
    "stucco": "plastered_wall",
    "wood": "weathered_plank_siding",
    "metal": "corrugated_iron_02",
    "asphalt": "asphalt_04",
    "concrete": "brushed_concrete",
    "shingle": "grey_roof_tiles",
    "flat": "bitumen",
    "earth": "forrest_ground_01",
    "grass": "leafy_grass",
}
MODELS = ["fire_hydrant", "metal_trash_can", "utility_box_01", "painted_wooden_bench"]
PERSON = "Avatars/Adults/Male_Adult_09"
PARTS = ["head", "body"]
MOVES = {
    "idle": "all_animations_max_motextr_static/m_idle_breathe_01.max.fbx",
    "walk": "all_animations_max_motextr_xy/m_walk_neutral.max.fbx",
    "run": "all_animations_max_motextr_xy/m_run_neutral.max.fbx",
    "sprint": "all_animations_max_motextr_xy/m_run_fast_01.max.fbx",
}

CAST = {
    "Adults/Female_Adult_01": "f001",
    "Adults/Male_Adult_12": "m007",
    "Adults/Female_Adult_08": "f008",
    "Adults/Male_Adult_14": "m012",
    "Adults/Female_Adult_17": "f006",
    "Adults/Male_Adult_04": "m006",
    "Adults/Female_Adult_05": "f005",
    "Adults/Male_Adult_03": "m004",
    "Adults/Female_Adult_03": "f003",
    "Professions/Wood_Male_01": "m110",
    "Adults/Female_Adult_09": "f009",
    "Professions/Delivery_Male_01": "m112",
    "Adults/Female_Adult_12": "f012",
    "Adults/Male_Adult_05": "m009",
    "Professions/Business_Female_03": "f016",
    "Adults/Male_Adult_13": "m010",
}
GEAR = ["equipment_color", "equipment_normal", "pistol_color", "pistol_normal"]
HELMET = ["helmet_color", "helmet_normal", "opacity_color"]
OFFICERS = {
    "Professions/Police_Female_01": ("m157", [*GEAR, *HELMET]),
    "Professions/Police_Male_02": ("m158", [*GEAR, *HELMET]),
    "Professions/Police_Male_03": ("m172", GEAR),
    "Professions/Police_Male_04": ("m173", GEAR),
    "Professions/Police_Male_06": ("m175", []),
    "Professions/Police_Male_07": ("m176", []),
}
SKINS = ["body_color", "body_normal", "head_color", "head_normal"]
LABELS = [(149, 479), (879, 474), (594, 585)]
BALD = {"m007", "m012", "m110", "m112", "m010"}
WOMEN = {
    "idle": "all_animations_max_motextr_static/f_idle_neutral_01.max.fbx",
    "walk": "all_animations_max_motextr_xy/f_walk_neutral.max.fbx",
    "run": "all_animations_max_motextr_xy/f_run_neutral.max.fbx",
}
SMALL = (1024, 1024)


def fetch(url):
    request = urllib.request.Request(url, headers=AGENT)
    with urllib.request.urlopen(request, timeout=120) as reply:
        return reply.read()


def to_linear(image):
    value = np.asarray(image.convert("RGB")).astype("float32") / 255
    return np.where(value <= 0.04045, value / 12.92, ((value + 0.055) / 1.055) ** 2.4)


def neutral(image):
    linear = to_linear(image)
    level = np.clip(linear / linear.mean(axis=(0, 1)) * LEVEL, 0, 1)
    coded = np.where(level <= 0.0031308, level * 12.92, 1.055 * level ** (1 / 2.4) - 0.055)
    return Image.fromarray((coded * 255).round().astype("uint8"))


def save_surface(entry):
    name, source = entry
    files = json.loads(fetch(f"{SURFACE_FILES}/{source}"))
    size = json.loads(fetch(f"{SURFACE_INFO}/{source}"))["dimensions"]
    folder = TARGET / "surfaces"
    folder.mkdir(parents=True, exist_ok=True)
    color = Image.open(io.BytesIO(fetch(files["Diffuse"]["1k"]["jpg"]["url"])))
    normal = Image.open(io.BytesIO(fetch(files["nor_gl"]["1k"]["jpg"]["url"])))
    neutral(color).save(folder / f"{name}.webp", quality=84)
    normal.convert("RGB").save(folder / f"{name}-normal.webp", quality=88)
    return name, round(size[0] / 1000, 2)


def save_model(name):
    files = json.loads(fetch(f"{SURFACE_FILES}/{name}"))["gltf"]["1k"]["gltf"]
    folder = TARGET / "models" / name
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "model.gltf").write_bytes(fetch(files["url"]))
    for path, item in files["include"].items():
        file = (folder / path).resolve()
        if not file.is_relative_to(folder.resolve()):
            raise ValueError(path)
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(fetch(item["url"]))


def save_person():
    folder = TARGET / "people"
    folder.mkdir(parents=True, exist_ok=True)
    name = PERSON.split("/")[-1]
    (folder / "player.fbx").write_bytes(fetch(f"{PEOPLE}/{PERSON}/Export/{name}.fbx"))
    for move, path in MOVES.items():
        (folder / f"{move}.fbx").write_bytes(fetch(f"{PEOPLE}/Animations/{path}"))


def skin(name):
    return Image.open(io.BytesIO(fetch(f"{PEOPLE}/{PERSON}/Textures/m017_{name}.tga")))


def save_part(part):
    folder = TARGET / "people"
    color, normal, detail = prepare(skin(f"{part}_color"), skin(f"{part}_normal"), skin(f"{part}_specular"), part == "head")
    for name, image in {"color": color, "normal": normal, "detail": detail}.items():
        image.save(folder / f"m017_{part}_{name}.webp", quality=94)


def save_hair():
    skin("opacity_color").save(TARGET / "people" / "m017_opacity_color.webp", quality=94)


def spread(image):
    pixels = np.asarray(image)
    solid = pixels[..., 3] > 127
    rows, columns = distance_transform_edt(~solid, return_distances=False, return_indices=True)
    return Image.fromarray(np.dstack([pixels[rows, columns, :3], pixels[..., 3]]))


def relabel(image):
    pen = ImageDraw.Draw(image)
    font = ImageFont.load_default(12)
    for x, y in LABELS:
        pen.rectangle((x - 20, y - 8, x + 20, y + 8), fill="#46506b")
        pen.text((x, y), "POLICE", fill="#e4e8ee", font=font, anchor="mm")
    return image


def finish(image, name):
    image = image.resize(SMALL, Image.Resampling.LANCZOS)
    if image.mode == "RGBA" and "opacity" in name:
        return spread(image)
    return relabel(image) if name == "m173_body_color" else image


def shrink(data, path):
    finish(Image.open(io.BytesIO(data)), path.stem).save(path, quality=86, exact=True)


def save_local(path, code, layers):
    folder = TARGET / "people" / "cast"
    folder.mkdir(parents=True, exist_ok=True)
    for layer in layers:
        file = folder / f"{code}_{layer}.webp"
        if not file.exists():
            shrink(fetch(f"{PEOPLE}/Avatars/{path}/Textures/{code}_{layer}.tga"), file)
    body = folder / f"{code}.fbx"
    if not body.exists():
        body.write_bytes(fetch(f"{PEOPLE}/Avatars/{path}/Export/{path.split('/')[-1]}.fbx"))


def save_moves():
    folder = TARGET / "people" / "cast"
    folder.mkdir(parents=True, exist_ok=True)
    for move, path in WOMEN.items():
        (folder / f"f_{move}.fbx").write_bytes(fetch(f"{PEOPLE}/Animations/{path}"))


def save_cast():
    with ThreadPoolExecutor(5) as pool:
        moves = pool.submit(save_moves)
        people = [(path, code, [*SKINS, *([] if code in BALD else ["opacity_color"])]) for path, code in CAST.items()]
        officers = [(path, code, [*SKINS, *extra]) for path, (code, extra) in OFFICERS.items()]
        list(pool.map(lambda entry: save_local(*entry), people + officers))
        moves.result()


def main():
    with ThreadPoolExecutor(6) as pool:
        sizes = pool.map(save_surface, SURFACES.items())
        models = pool.map(save_model, MODELS)
        person = pool.submit(save_person)
        skins = pool.map(save_part, PARTS)
        hair = pool.submit(save_hair)
        (TARGET / "surfaces" / "sizes.json").write_text(json.dumps(dict(sizes)))
        list(models)
        person.result()
        list(skins)
        hair.result()
    save_cast()


if __name__ == "__main__":
    main()
