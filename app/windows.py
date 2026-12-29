import gzip
import json
import re
import shutil
import struct
import sys
import urllib.request
import zipfile
from collections import Counter
from pathlib import Path, PurePosixPath

from pack import NAME, OUT, SPARE_PYTHON, VERSION, belongs, build_game, checked, copy, guard, lay_program, lay_window, run

PARTS = json.loads((Path(__file__).parent / "windows.json").read_text())
KEPT, WORK = OUT / "windows-parts", OUT / "windows"
AMD64 = 0x8664
LONGEST = 180
LIBRARIES = {".dll", ".exe", ".pyd", ".duckdb_extension"}
MAC_ONLY = {".dylib", ".so", ".icns", ".plist", ".nib"}
MAC_MAGIC = {b"\xcf\xfa\xed\xfe", b"\xca\xfe\xba\xbe", b"\xce\xfa\xed\xfe", b"\x7fELF"}
RUNTIME = {"msvcp140.dll", "msvcp140_atomic_wait.dll", "vcruntime140_threads.dll"}
SYSTEM = set(
    "advapi32 bcrypt bcryptprimitives cfgmgr32 combase crypt32 dbghelp dwrite gdi32 imagehlp iphlpapi kernel32 msvcrt ntdll ole32 oleaut32 "
    "pdh powrprof propsys psapi rpcrt4 rstrtmgr secur32 shell32 shlwapi user32 userenv version winmm wintrust wldap32 ws2_32".split()
)
RESERVED = re.compile(r"(con|prn|aux|nul|com\d|lpt\d)(\..*)?", re.I)
BANNED = re.compile(r'[<>:"|?*\\\x00-\x1f]|[. ]$')
SPARE_FOLDERS = "include", "libs", "tcl", "Scripts", "share"


def fetched(part):
    file = KEPT / part["kind"] / part["file"]
    if not file.exists():
        file.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(part["url"], timeout=60) as reply:
            file.write_bytes(reply.read())
    return checked(file, part["sha256"])


def parts(kind):
    return [fetched(part) for part in PARTS if part["kind"] == kind]


def suits(wheel):
    return wheel.endswith(("-win_amd64.whl", "-none-any.whl"))


def landed(name):
    first, *rest = PurePosixPath(name).parts
    if first.endswith(".data"):
        return PurePosixPath(*rest[1:]) if rest[0] in {"purelib", "platlib"} else None
    return PurePosixPath(name)


def unpack(wheel, site):
    with zipfile.ZipFile(wheel) as held:
        for item in held.infolist():
            path = None if item.is_dir() else landed(item.filename)
            if path and path.suffix != ".lib" and belongs(Path(path)):
                file = site / path
                file.parent.mkdir(parents=True, exist_ok=True)
                file.write_bytes(held.read(item))


def lay_python(program):
    run("tar", "-xzf", *parts("python"), "-C", program)
    python = program / "python"
    for spare in SPARE_FOLDERS:
        shutil.rmtree(python / spare, ignore_errors=True)
    for spare in SPARE_PYTHON:
        shutil.rmtree(python / "Lib" / spare, ignore_errors=True)
    for spare in [*python.rglob("*.pdb"), *python.glob("DLLs/tcl*"), *python.glob("DLLs/tk*"), *python.glob("DLLs/_tkinter*"), *python.glob("DLLs/_test*")]:
        spare.unlink()
    for wheel in parts("wheels"):
        if not suits(wheel.name):
            raise SystemExit(f"{wheel.name} is not for Windows")
        unpack(wheel, python / "Lib" / "site-packages")
    run(sys.executable, "-I", "-B", "-m", "compileall", "-q", "-j", "4", "--invalidation-mode", "unchecked-hash", "-s", program, python / "Lib", program / "builder")


def lay_extensions(program):
    for file in parts("extensions"):
        place = program / "extensions" / Path(*PurePosixPath(next(part["url"] for part in PARTS if part["file"] == file.name)).parts[-3:-1])
        place.mkdir(parents=True, exist_ok=True)
        (place / file.stem).write_bytes(gzip.decompress(file.read_bytes()))


def lookup(content):
    start = struct.unpack_from("<I", content, 0x3C)[0]
    if content[:2] != b"MZ" or content[start : start + 4] != b"PE\0\0":
        raise ValueError("not a Windows program")
    machine, sections = struct.unpack_from("<HH", content, start + 4)
    header, optional = struct.unpack_from("<H", content, start + 20)[0], start + 24
    wide = struct.unpack_from("<H", content, optional)[0] == 0x20B
    tables = optional + (112 if wide else 96)
    count = struct.unpack_from("<I", content, tables - 4)[0]
    listed = [struct.unpack_from("<IIII", content, optional + header + 40 * number + 8) for number in range(sections)]

    def at(place):
        return next(place - begin + raw for size, begin, length, raw in listed if begin <= place < begin + max(size, length))

    def text(place):
        spot = at(place)
        return content[spot : content.index(b"\0", spot)].decode("ascii")

    found = []
    for table, step, name in ((1, 20, 12), (13, 32, 4)):
        place = struct.unpack_from("<I", content, tables + 8 * table)[0] if table < count else 0
        spot = at(place) if place else 0
        while spot and (address := struct.unpack_from("<I", content, spot + name)[0]):
            found.append((text(address).lower(), table == 1))
            spot += step
    return machine, found


def troubles(folder):
    found, names = [], Counter()
    for file in sorted(folder.rglob("*")):
        path = file.relative_to(folder.parent)
        names[str(path).lower()] += 1
        if len(str(path)) > LONGEST:
            found.append(f"too long: {path}")
        if RESERVED.fullmatch(file.name) or BANNED.search(file.name):
            found.append(f"not a Windows name: {path}")
        if file.is_symlink():
            found.append(f"link: {path}")
        elif file.is_file():
            with file.open("rb") as opened:
                magic = opened.read(4)
            if file.suffix in MAC_ONLY or magic in MAC_MAGIC:
                found.append(f"not for Windows: {path}")
            if file.suffix in LIBRARIES or magic[:2] == b"MZ":
                try:
                    if lookup(file.read_bytes())[0] != AMD64:
                        found.append(f"not for a 64-bit PC: {path}")
                except (ValueError, struct.error):
                    found.append(f"not a Windows library: {path}")
    return found + [f"same name twice: {name}" for name, count in names.items() if count > 1]


def absent(folder):
    libraries = [file for file in folder.rglob("*") if file.is_file() and file.suffix in LIBRARIES]
    carried = {file.name.lower() for file in libraries}
    wanted = {name for file in libraries for name, must in lookup(file.read_bytes())[1] if must}
    return {name for name in wanted - carried if not name.startswith(("api-ms-win-", "ext-ms-")) and name.removesuffix(".dll") not in SYSTEM}


def shorten(app):
    for file in [file for file in app.rglob("*") if len(str(file.relative_to(app.parent))) > LONGEST and file.is_file()]:
        if "licenses" in file.parts:
            package, *_, last = file.relative_to(next(parent for parent in file.parents if parent.name.endswith(".dist-info")).parent).parts
            copy(file, app / "resources" / "licences" / f"{package.removesuffix('.dist-info')}-{file.parent.name}-{last}")
            file.unlink()
        elif file.suffix == ".pyc":
            file.unlink()


def zipped(folder, file):
    with zipfile.ZipFile(file, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as held:
        for item in sorted(folder.rglob("*")):
            if item.is_file():
                held.write(item, item.relative_to(folder.parent).as_posix())


def main():
    shutil.rmtree(WORK, ignore_errors=True)
    app = WORK / NAME
    app.mkdir(parents=True)
    with zipfile.ZipFile(*parts("electron")) as held:
        held.extractall(app)
    (app / "electron.exe").rename(app / f"{NAME}.exe")
    (app / "version").unlink(missing_ok=True)
    resources = app / "resources"
    for file in ("LICENSE", "LICENSES.chromium.html"):
        copy(app / file, resources / "licences" / f"electron-{file}")
        (app / file).unlink()
    build_game()
    lay_program(resources / "program")
    lay_python(resources / "program")
    lay_extensions(resources / "program")
    lay_window(resources)
    shorten(app)
    if found := troubles(app):
        raise SystemExit("\n".join(found[:40]))
    left = absent(app)
    if left - RUNTIME:
        raise SystemExit(f"nothing carries {', '.join(sorted(left - RUNTIME))}")
    guard(app)
    file = WORK / f"{NAME} {VERSION} Windows.zip"
    zipped(app, file)
    print(app, file, f"needs the Microsoft Visual C++ runtime: {', '.join(sorted(left))}", sep="\n")


if __name__ == "__main__":
    main()
