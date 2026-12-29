import gzip
import hashlib
import json
from pathlib import Path
from types import SimpleNamespace

import pytest
import pack
from pack import HERE, belongs, checked, fetched, helper, label, leaks, needed, oldest_mac, shipped, used


def test_only_what_the_builder_needs_is_packed():
    shop = {
        "torch": ["numpy", "setuptools>=1", 'windows-only; sys_platform == "none"', 'extra-one; extra == "fast"'],
        "numpy": None,
        "httpx": ['h2; extra == "http2"'],
        "h2": None,
    }
    found = needed(["torch==1", "httpx[http2]", "pytest==9"], find=lambda name: SimpleNamespace(requires=shop[name]))
    assert set(found) == {"torch", "numpy", "httpx", "h2"}


@pytest.mark.parametrize(
    "path, kept",
    [
        ("numpy/__init__.py", True),
        ("numpy/tests/test_a.py", False),
        ("numpy/testing/__init__.py", True),
        ("../../../bin/tool", False),
        ("torch/include/a.h", False),
        ("torch/bin/protoc", False),
        ("torch/bin/torch_shm_manager", True),
        ("torch/lib/libtorch.dylib", True),
        ("rasterio/include/a.h", True),
        ("a-1.dist-info/direct_url.json", False),
        ("a-1.dist-info/licenses/LICENSE", True),
    ],
)
def test_tests_tools_and_install_notes_stay_behind(path, kept):
    assert belongs(Path(path)) is kept


def test_the_newest_mac_any_package_asks_for_is_the_oldest_allowed():
    assert oldest_mac(["cp313-cp313-macosx_11_0_arm64", "cp313-cp313-macosx_14_0_arm64", "py3-none-any"]) == (14, 0)


def test_a_changed_download_is_refused(tmp_path):
    file = tmp_path / "a.zip"
    file.write_bytes(b"other")
    with pytest.raises(SystemExit):
        checked(file, "0" * 64)


def test_the_app_goes_by_its_own_name_and_asks_for_no_camera():
    told = label({"CFBundleName": "Electron", "NSCameraUsageDescription": "x", "LSMinimumSystemVersion": "12.0", "CFBundlePackageType": "APPL"}, (14, 0))
    assert told["CFBundleName"] == told["CFBundleExecutable"] == "Get Out of Dodge"
    assert told["LSMinimumSystemVersion"] == "14.0"
    assert told["CFBundlePackageType"] == "APPL"
    assert "NSCameraUsageDescription" not in told
    assert told["NSMicrophoneUsageDescription"] == "Voice chat"


def test_a_private_word_anywhere_in_the_app_is_found(tmp_path):
    (tmp_path / "deep").mkdir()
    (tmp_path / "deep" / "a.pyc").write_bytes(b"\x00/Users/someone/game\x00")
    (tmp_path / "b.txt").write_bytes(b"nothing here")
    assert leaks(tmp_path, [b"/Users/someone"]) == [tmp_path / "deep" / "a.pyc"]


def test_a_part_that_was_fetched_before_is_checked_and_not_fetched_again(tmp_path):
    (tmp_path / "a.txt").write_text("terms")
    part = {"file": "a.txt", "url": "nowhere", "sha256": hashlib.sha256(b"terms").hexdigest()}
    assert fetched(part, tmp_path) == tmp_path / "a.txt"
    with pytest.raises(SystemExit):
        fetched({**part, "sha256": "0"}, tmp_path)


def test_every_model_and_system_gets_its_licence_texts():
    texts = json.loads((HERE / "licences.json").read_text())
    mac, windows = ({text["name"] for text in shipped(texts, system)} for system in ("mac", "windows"))
    assert {"lama", "depth-anything-v2", "segformer", "rocketbox", "gdal", "tokenizers"} <= mac & windows
    assert "nghttp2" in mac - windows and "postgresql" in windows - mac
    assert all(len(text["sha256"]) == 64 and "/main/" not in text["url"] and "/master/" not in text["url"] for text in texts)


def test_only_the_code_of_the_models_that_run_is_packed():
    kept = lambda path: used(Path("transformers/models") / path)
    assert kept("__init__.py") and kept("dpt/modeling_dpt.py") and used(Path("torch/nn/a.py"))
    assert not kept("bert/modeling_bert.py")


def test_a_helper_is_named_after_the_game():
    told = helper({"LSUIElement": True}, "Get Out of Dodge Helper (GPU)")
    assert told["CFBundleExecutable"] == told["CFBundleName"] == "Get Out of Dodge Helper (GPU)"
    assert told["CFBundleIdentifier"] == "com.get-out-of-dodge.game.helper.gpu" and told["LSUIElement"]
    assert helper({}, "Get Out of Dodge Helper")["CFBundleIdentifier"] == "com.get-out-of-dodge.game.helper"


def test_an_update_lists_every_file_and_where_it_sits(tmp_path):
    program = tmp_path / "program"
    for name in ("main.mjs", "builder/make.py", "game/dist/index.html", "towns/shared/a.json"):
        pack.copy(Path(__file__), program / name)
    (program / "models").mkdir()
    (program / "models" / "big").write_text("big")
    pack.pack_update(program, tmp_path)
    told, content = json.loads((tmp_path / "update.json").read_text()), (tmp_path / "update.pack").read_bytes()
    assert set(told["files"]) == {"main.mjs", "builder/make.py", "game/dist/index.html", "towns/shared/a.json"}
    for expected, start, size in told["files"].values():
        assert hashlib.sha256(gzip.decompress(content[start : start + size])).hexdigest() == expected
