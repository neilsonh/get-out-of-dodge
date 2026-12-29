from pathlib import Path
from types import SimpleNamespace

import pytest
from pack import belongs, checked, label, leaks, needed, oldest_mac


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


def test_a_private_word_anywhere_in_the_app_is_found(tmp_path):
    (tmp_path / "deep").mkdir()
    (tmp_path / "deep" / "a.pyc").write_bytes(b"\x00/Users/someone/game\x00")
    (tmp_path / "b.txt").write_bytes(b"nothing here")
    assert leaks(tmp_path, [b"/Users/someone"]) == [tmp_path / "deep" / "a.pyc"]
