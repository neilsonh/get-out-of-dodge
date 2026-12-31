import gzip
import hashlib
import json
import os
import plistlib
import re
import shutil
import subprocess
import tempfile
import urllib.request
from importlib import metadata
from pathlib import Path

from packaging.requirements import Requirement
from packaging.utils import canonicalize_name

HERE = Path(__file__).parent
REPO = HERE.parent
OUT = REPO / "dist"
NAME, IDENTITY, VERSION = "Get Out of Dodge", "com.get-out-of-dodge.game", "1.3.0"
BASE = 1
LAYER = "builder", "game", "towns"
PARTED = re.compile(r"(?!\.)[\w. -]+", re.ASCII)
ELECTRON = OUT / "electron-zip" / "electron-v45.8.2-darwin-arm64.zip", "4b70082b29acbb746d1a0d4f20290ca7f988f2c07a29a2082b2b3b88bac79b1e"
PYTHON = OUT / "python-tar" / "cpython-3.13.18+20261215-aarch64-apple-darwin-install_only_stripped.tar.gz", "d48c41b0e03bb060c3a87e18b00e4b1947671fb0286fa6c9066e1637f40c82c8"
UNUSED = {"pytest", "setuptools"}
LEFT_OUT = {"__pycache__", "tests", "test", ".DS_Store"}
TORCH_ONLY_TO_BUILD = {"include", "bin", "share"}
TORCH_NEEDS = "torch_shm_manager"
TRY = "from finder import Finder; from nearness import Depth; from clean import Eraser; import duckdb, laspy, lazrs, pyproj, rasterio, shapely; Finder(); Depth(); Eraser()"
MODELS = {
    "segformer-b2-finetuned-cityscapes-1024-1024": "models--nvidia--segformer-b2-finetuned-cityscapes-1024-1024",
    "Depth-Anything-V2-Small-hf": "models--depth-anything--Depth-Anything-V2-Small-hf",
}
SMALL = "segformer-b0-finetuned-cityscapes-1024-1024"
MODEL_FILES = "config.json", "preprocessor_config.json", "model.safetensors"
HALVED = {"Depth-Anything-V2-Small-hf"}
MODEL_CODE = {"auto", "depth_anything", "dinov2", "dpt", "encoder_decoder", "segformer"}
SPARE_PYTHON = "ensurepip", "idlelib", "tkinter", "turtledemo", "lib2to3", "test", "site-packages"


def run(*command, **how):
    return subprocess.run([str(part) for part in command], check=True, **how)


def checked(file, expected):
    found = hashlib.file_digest(file.open("rb"), "sha256").hexdigest()
    if found != expected:
        raise SystemExit(f"{file.name} is not the file that was published")
    return file


def fetched(part, folder):
    file = folder / part["file"]
    if not file.exists():
        file.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(part["url"], timeout=60) as reply:
            file.write_bytes(reply.read())
    return checked(file, part["sha256"])


def shipped(texts, system):
    return [text for text in texts if text.get("only", system) == system]


def needed(names, unused=UNUSED, find=metadata.distribution):
    found, waiting = {}, [(Requirement(name).name, frozenset(Requirement(name).extras)) for name in names]
    seen = set()
    while waiting:
        name, extras = waiting.pop()
        name = canonicalize_name(name)
        if name in unused or (name, extras) in seen:
            continue
        seen.add((name, extras))
        found[name] = find(name)
        for line in found[name].requires or []:
            wanted = Requirement(line)
            if not wanted.marker or any(wanted.marker.evaluate({"extra": extra}) for extra in extras or {""}):
                waiting.append((wanted.name, frozenset(wanted.extras)))
    return found


def oldest_mac(tags):
    return max((tuple(map(int, found.groups())) for tag in tags if (found := re.search(r"macosx_(\d+)_(\d+)", tag))), default=(12, 0))


def belongs(path):
    parts = path.parts
    if ".." in parts or path.is_absolute() or LEFT_OUT & set(parts) or path.suffix in {".pyc", ".pyi"}:
        return False
    if parts[0] == "torch" and len(parts) > 2 and parts[1] in TORCH_ONLY_TO_BUILD and path.name != TORCH_NEEDS:
        return False
    return path.name not in {"direct_url.json", "RECORD", "INSTALLER", "REQUESTED"}


def used(path):
    parts = path.parts
    return parts[:2] != ("transformers", "models") or len(parts) == 3 or parts[2] in MODEL_CODE


def halve(source, to):
    from safetensors.torch import load_file, save_file

    to.parent.mkdir(parents=True, exist_ok=True)
    save_file({name: layer.half() if layer.is_floating_point() else layer for name, layer in load_file(source).items()}, to, {"format": "pt"})


def halve_layers(source, to):
    import torch.jit._serialization as scripted

    model = scripted.load(str(source), map_location="cpu")
    for layer in model.parameters():
        if layer.dim() == 4:
            layer.data = layer.data.half()
    to.parent.mkdir(parents=True, exist_ok=True)
    scripted.save(model, str(to))


def copy(source, to):
    to.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, to)


def lay_python(program):
    run("tar", "-xzf", checked(*PYTHON), "-C", program)
    library = next((program / "python" / "lib").glob("python3.*"))
    for spare in SPARE_PYTHON:
        shutil.rmtree(library / spare, ignore_errors=True)
    for spare in (program / "python" / "lib").iterdir():
        if not spare.name.startswith(("python3", "libpython3")):
            shutil.rmtree(spare) if spare.is_dir() else spare.unlink()
    for spare in [*library.glob("config-*"), *library.glob("lib-dynload/_tkinter*")]:
        shutil.rmtree(spare) if spare.is_dir() else spare.unlink()
    for tool in (program / "python" / "bin").iterdir():
        if not re.fullmatch(r"python3?(\.\d+)?", tool.name):
            tool.unlink()
    shutil.rmtree(program / "python" / "include", ignore_errors=True)
    shutil.rmtree(program / "python" / "share", ignore_errors=True)
    site = library / "site-packages"
    packages = needed((REPO / "requirements.txt").read_text().split())
    tags = []
    for package in packages.values():
        tags += re.findall(r"^Tag: (.*)$", package.read_text("WHEEL") or "", re.M)
        for file in package.files:
            if belongs(Path(file)) and used(Path(file)):
                copy(package.locate_file(file), site / file)
    (site / "torch" / "bin" / TORCH_NEEDS).chmod(0o755)
    run(program / "python" / "bin" / "python3", "-I", "-B", "-m", "compileall", "-q", "-j", "4", "--invalidation-mode", "unchecked-hash", "-s", program, library, program / "builder")
    return oldest_mac(tags)


def try_models(program):
    with tempfile.TemporaryDirectory() as empty:
        settings = {"HOME": empty, "HF_HOME": empty, "HF_HUB_OFFLINE": "1", "DODGE_DATA": empty, "DODGE_MODELS": str(program / "models"), "PYTHONPATH": str(program / "builder")}
        for chosen in ({}, {"DODGE_CHIP": "cpu"}):
            run(program / "python" / "bin" / "python3", "-B", "-W", "ignore", "-c", TRY, env=settings | chosen, cwd=empty)


def build_game():
    run(REPO / "game" / "node_modules" / ".bin" / "vite", "build", "--outDir", "dist", "--emptyOutDir", cwd=REPO / "game")


def lay_program(program):
    program.mkdir(parents=True)
    shutil.copytree(REPO / "builder", program / "builder", ignore=shutil.ignore_patterns("test_*", "__pycache__", ".*"))
    shutil.copytree(REPO / "game" / "dist", program / "game" / "dist")
    shutil.copytree(REPO / "towns" / "shared", program / "towns" / "shared", ignore=shutil.ignore_patterns(".*"))
    kept = REPO / ".venv" / "models"
    for name, folder in MODELS.items():
        for file in MODEL_FILES:
            lay = halve if name in HALVED and file.endswith(".safetensors") else copy
            lay(next((kept / "hub" / folder / "snapshots").glob(f"*/{file}")), program / "models" / name / file)
    for file in MODEL_FILES:
        lay = halve if file.endswith(".safetensors") else copy
        lay(kept / SMALL / file, program / "builder" / SMALL / file)
    halve_layers(kept / "lama" / "big-lama.pt", program / "models" / "lama" / "big-lama.pt")


def lay_extensions(program):
    extensions = Path(f".duckdb/extensions/v{metadata.version('duckdb')}/osx_arm64")
    for file in (Path.home() / extensions).glob("*.duckdb_extension"):
        copy(file, program / "extensions" / Path(*extensions.parts[2:]) / file.name)


def lay_window(resources):
    (resources / "default_app.asar").unlink(missing_ok=True)
    for entry, file, to in (("boot", "boot.js", resources / "app"), ("main", "main.mjs", resources / "program")):
        built = OUT / entry
        run(REPO / "game" / "node_modules" / ".bin" / "vite", "build", "--config", HERE / "vite.config.ts", "--outDir", built, env={**os.environ, "DODGE_ENTRY": entry})
        copy(built / file, to / file)
    (resources / "app" / "package.json").write_text(json.dumps({"name": NAME, "version": VERSION, "base": BASE, "type": "module", "main": "boot.js"}))
    for name in ("three", "maplibre-gl"):
        found = next(file for file in (REPO / "game" / "node_modules" / name).iterdir() if file.name.lower().startswith("license"))
        copy(found, resources / "licences" / f"{name}.txt")


def lay_licences(resources, system):
    for text in shipped(json.loads((HERE / "licences.json").read_text()), system):
        copy(fetched({**text, "file": f"{text['name']}.txt"}, OUT / "licences"), resources / "licences" / f"{text['name']}.txt")


def label(told, mac):
    dropped = {"NSAppTransportSecurity", "CFBundleIconFile", "CFBundleIconName", "ElectronAsarIntegrity"}
    kept = {key: value for key, value in told.items() if key not in dropped and not key.endswith("UsageDescription")}
    lowest = max(mac, tuple(map(int, kept.get("LSMinimumSystemVersion", "0").split(".")[:2])))
    return kept | {
        "CFBundleName": NAME,
        "CFBundleDisplayName": NAME,
        "CFBundleExecutable": NAME,
        "CFBundleIdentifier": IDENTITY,
        "CFBundleShortVersionString": VERSION,
        "CFBundleVersion": VERSION,
        "NSMicrophoneUsageDescription": "Voice chat",
        "LSApplicationCategoryType": "public.app-category.action-games",
        "LSMinimumSystemVersion": ".".join(map(str, lowest)),
    }


def helper(told, name):
    kind = "".join(re.findall(r"\((\w+)\)", name)).lower()
    return told | {"CFBundleName": name, "CFBundleDisplayName": name, "CFBundleExecutable": name, "CFBundleIdentifier": ".".join(filter(None, [IDENTITY, "helper", kind]))}


def name_helpers(app):
    for old in list((app / "Contents" / "Frameworks").glob("Electron Helper*.app")):
        name = old.stem.replace("Electron", NAME)
        new = old.rename(old.with_name(f"{name}.app"))
        (new / "Contents" / "MacOS" / old.stem).rename(new / "Contents" / "MacOS" / name)
        facts = new / "Contents" / "Info.plist"
        facts.write_bytes(plistlib.dumps(helper(plistlib.loads(facts.read_bytes()), name)))


def private():
    kept = REPO / ".env"
    keys = re.findall(r"^\w+=[\"']?([^\"'\s]{9,})", kept.read_text(), re.M) if kept.exists() else []
    return [str(Path.home()).encode(), *(key.encode() for key in keys)]


def leaks(folder, words):
    return [file for file in folder.rglob("*") if file.is_file() and not file.is_symlink() and any(word in file.read_bytes() for word in words)]


def guard(folder):
    if found := leaks(folder, private()):
        raise SystemExit("\n".join(["private words found in", *map(str, found[:20])]))


def sign(app):
    inside = app / "Contents" / "Frameworks"
    for part in [*inside.glob("*.framework"), *inside.glob("*.app"), app]:
        run("codesign", "--force", "--sign", "-", part, capture_output=True)
    run("codesign", "--verify", "--deep", "--strict", app)


def image(app, file):
    with tempfile.TemporaryDirectory() as folder:
        run("ditto", app, Path(folder) / app.name)
        (Path(folder) / "Applications").symlink_to("/Applications")
        run("hdiutil", "create", "-quiet", "-volname", NAME, "-srcfolder", folder, "-format", "ULMO", "-ov", file)


def pack_update(program, folder):
    paths = [program / "main.mjs", *(path for part in LAYER for path in (program / part).rglob("*") if path.is_file())]
    listed, at = {}, 0
    with (folder / "update.pack").open("wb") as pack:
        for path in sorted(paths):
            name, content = path.relative_to(program).as_posix(), path.read_bytes()
            if not all(PARTED.fullmatch(part) for part in name.split("/")):
                raise SystemExit(f"{name} can not be part of an update")
            small = gzip.compress(content, mtime=0)
            listed[name] = [hashlib.sha256(content).hexdigest(), at, len(small)]
            at += pack.write(small)
    (folder / "update.json").write_text(json.dumps({"version": VERSION, "base": BASE, "files": listed}, separators=(",", ":")))


def main():
    work = OUT / "mac"
    shutil.rmtree(work, ignore_errors=True)
    work.mkdir(parents=True)
    run("ditto", "-xk", checked(*ELECTRON), work)
    app = (work / "Electron.app").rename(work / f"{NAME}.app")
    contents = app / "Contents"
    resources = contents / "Resources"
    (contents / "MacOS" / "Electron").rename(contents / "MacOS" / NAME)
    (resources / "electron.icns").unlink(missing_ok=True)
    for file in ("LICENSE", "LICENSES.chromium.html"):
        copy(work / file, resources / "licences" / f"electron-{file}")
        (work / file).unlink()
    (work / "version").unlink(missing_ok=True)
    build_game()
    lay_program(resources / "program")
    lay_extensions(resources / "program")
    mac = lay_python(resources / "program")
    try_models(resources / "program")
    lay_window(resources)
    lay_licences(resources, "mac")
    facts = contents / "Info.plist"
    facts.write_bytes(plistlib.dumps(label(plistlib.loads(facts.read_bytes()), mac)))
    name_helpers(app)
    guard(app)
    pack_update(resources / "program", work)
    sign(app)
    file = work / f"{NAME}.dmg"
    image(app, file)
    print(app, file, sep="\n")


if __name__ == "__main__":
    main()
