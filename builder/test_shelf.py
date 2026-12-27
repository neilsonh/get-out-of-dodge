import io

import numpy as np
from PIL import Image

import shelf
from finder import BROAD, TALL
from shelf import Shelf


def test_a_photo_is_downloaded_once(tmp_path, monkeypatch):
    asked, data = [], io.BytesIO()
    Image.new("RGB", (8, 6), (9, 9, 9)).save(data, "JPEG")
    monkeypatch.setattr(shelf, "fetch", lambda url: asked.append(url) or data.getvalue())
    kept = Shelf(tmp_path / "seen")
    for _ in range(2):
        assert kept.pixels({"id": "a", "small": "there"}).shape == (6, 8, 3)
    assert asked == ["there"]


def test_labels_are_kept_and_ones_of_another_size_are_read_again(tmp_path):
    kept, kinds = Shelf(tmp_path), np.full((TALL, BROAD), 3, "uint8")
    assert kept.read({"id": "a"}) == {}
    kept.write({"id": "a"}, {2: kinds, 1: np.zeros((512, 512), "uint8")})
    assert list(kept.read({"id": "a"})) == [2]
    kept.drop("a")
    kept.drop("a")
    assert not list(tmp_path.iterdir())
