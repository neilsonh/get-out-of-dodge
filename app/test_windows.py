import shutil
import struct
import zipfile
from pathlib import Path, PurePosixPath

import pytest
import windows
from windows import AMD64, LONGEST, PARTS, absent, installer, landed, lookup, shorten, suits, troubles, unpack


def library(*needs, machine=AMD64, late=()):
    start, optional, sections = 0x40, 0x40 + 24, 0x40 + 24 + 240
    body = bytearray(0x800)
    body[:2], body[start : start + 4] = b"MZ", b"PE\0\0"
    struct.pack_into("<I", body, 0x3C, start)
    struct.pack_into("<HH", body, start + 4, machine, 1)
    struct.pack_into("<H", body, start + 20, 240)
    struct.pack_into("<H", body, optional, 0x20B)
    struct.pack_into("<I", body, optional + 108, 16)
    struct.pack_into("<IIII", body, sections + 8, 0x600, 0x1000, 0x600, 0x200)
    names = 0x400
    for table, step, name, given, spot in ((1, 20, 12, needs, 0x200), (13, 32, 4, late, 0x300)):
        if given:
            struct.pack_into("<I", body, optional + 112 + 8 * table, spot - 0x200 + 0x1000)
        for number, one in enumerate(given):
            body[names : names + len(one)] = one.encode()
            struct.pack_into("<I", body, spot + number * step + name, names - 0x200 + 0x1000)
            names += len(one) + 1
    return bytes(body)


def test_every_download_is_pinned_to_a_sum_and_made_for_windows():
    assert len({part["file"] for part in PARTS}) == len(PARTS)
    for part in PARTS:
        assert part["url"].startswith("https://") and len(part["sha256"]) == 64
    assert all(suits(part["file"]) for part in PARTS if part["kind"] == "wheels")
    assert not suits("numpy-2.5.5-cp313-cp313-macosx_14_0_arm64.whl")
    assert not suits("numpy-2.5.5-cp313-cp313-win_arm64.whl")


def test_the_wheels_are_the_versions_the_builder_asks_for():
    held = {tuple(part["file"].lower().split("-")[:2]) for part in PARTS if part["kind"] == "wheels"}
    asked = (Path(windows.__file__).parent.parent / "requirements.txt").read_text().lower().split()
    assert {tuple(line.split("==")) for line in asked if not line.startswith("pytest")} <= held


def test_a_wheel_lands_where_python_looks_for_it(tmp_path):
    assert landed("a/b.py") == PurePosixPath("a/b.py")
    assert landed("a-1.data/platlib/a/c.pyd") == PurePosixPath("a/c.pyd")
    assert landed("a-1.data/scripts/a.exe") is None
    with zipfile.ZipFile(tmp_path / "a.whl", "w") as held:
        for name in ("a/b.py", "a/lib/b.lib", "a/tests/test_b.py", "a-1.data/purelib/a/d.py", "a-1.data/scripts/a.exe", "../out.py"):
            held.writestr(name, "x")
    unpack(tmp_path / "a.whl", tmp_path / "site")
    assert {str(file.relative_to(tmp_path / "site")) for file in (tmp_path / "site").rglob("*.*")} == {"a/b.py", "a/d.py"}
    assert not (tmp_path / "out.py").exists()


def test_a_library_says_its_machine_and_what_it_needs():
    assert lookup(library("KERNEL32.dll", "b.dll", late=("c.dll",))) == (AMD64, [("kernel32.dll", True), ("b.dll", True), ("c.dll", False)])
    with pytest.raises(ValueError):
        lookup(b"\xcf\xfa\xed\xfe" + bytes(200))


def test_what_would_not_work_on_windows_is_found(tmp_path):
    app = tmp_path / "Game"
    app.mkdir()
    (app / "good.dll").write_bytes(library("kernel32.dll"))
    (app / "fine.txt").write_text("x")
    assert troubles(app) == []
    (app / "mac.so").write_bytes(b"x")
    (app / "hidden").write_bytes(b"\xcf\xfa\xed\xfe....")
    (app / "arm.dll").write_bytes(library(machine=0xAA64))
    (app / "aux.py").write_text("x")
    (app / "link").symlink_to(app / "fine.txt")
    (app / ("long" * 45)).write_text("x")
    found = troubles(app)
    assert len(found) == 6
    for word in ("mac.so", "hidden", "arm.dll", "aux.py", "link:", "too long"):
        assert any(word in one for one in found)


def test_a_library_nothing_carries_is_named(tmp_path):
    (tmp_path / "a.dll").write_bytes(library("B.dll", "kernel32.dll", "api-ms-win-crt-runtime-l1-1-0.dll", "msvcp140.dll", late=("later.dll",)))
    (tmp_path / "b.dll").write_bytes(library())
    assert absent(tmp_path) == {"msvcp140.dll"}


def test_long_paths_are_shortened_and_no_licence_is_lost(tmp_path):
    app = tmp_path / "Game"
    deep = app / "site" / "torch-2.dist-info" / "licenses" / ("deep/" * 40)
    deep.mkdir(parents=True)
    (deep / "LICENSE").write_text("terms")
    cache = app / "site" / ("deep/" * 40)
    cache.mkdir(parents=True)
    (cache / "a.pyc").write_text("x")
    shorten(app)
    assert (app / "resources" / "licences" / "torch-2-deep-LICENSE").read_text() == "terms"
    assert not any(len(str(file.relative_to(tmp_path))) > LONGEST for file in app.rglob("*") if file.is_file())


@pytest.mark.skipif(not shutil.which("makensis"), reason="needs makensis")
def test_the_installer_is_one_windows_program(tmp_path):
    game = tmp_path / "Game" / "resources"
    game.mkdir(parents=True)
    (game / "a.txt").write_text("a")
    installer(tmp_path / "Game", tmp_path / "Game Setup.exe")
    assert (tmp_path / "Game Setup.exe").read_bytes()[:2] == b"MZ"


def test_uninstalling_only_ever_clears_the_games_own_folder():
    script = (Path(windows.__file__).parent / "setup.nsi").read_text()
    assert script.count("RMDir") == 1
    for section in script.split("SectionEnd")[:2]:
        assert section.index('StrCpy $INSTDIR "$LOCALAPPDATA\\Programs\\${NAME}"') < section.index("!insertmacro Clear")
