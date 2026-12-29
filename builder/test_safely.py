import pytest

import safely


def refusing(times, work):
    left = [times]

    def attempt(*given):
        if left[0]:
            left[0] -= 1
            raise PermissionError
        return work(*given)

    return attempt


def test_a_file_someone_is_reading_is_swapped_once_they_let_go(tmp_path, monkeypatch):
    fresh, file = tmp_path / "fresh", tmp_path / "file"
    fresh.write_text("new")
    file.write_text("old")
    monkeypatch.setattr(safely, "REST", 0)
    monkeypatch.setattr(safely.os, "replace", refusing(3, safely.os.replace))
    safely.swap(fresh, file)
    assert file.read_text() == "new"
    assert not fresh.exists()


def test_a_file_that_is_never_let_go_is_reported(monkeypatch):
    monkeypatch.setattr(safely, "REST", 0)
    with pytest.raises(PermissionError):
        safely.patient(refusing(safely.TRIES, lambda: None))


def test_a_missing_file_is_already_gone(tmp_path):
    safely.discard(tmp_path / "nothing")
