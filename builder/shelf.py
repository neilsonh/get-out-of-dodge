import json
import os
from pathlib import Path
from urllib.error import HTTPError

import numpy as np
from PIL import Image, UnidentifiedImageError

from photos import fetch
from finder import BROAD, TALL


def replace(file, data):
    fresh = file.with_suffix(".new")
    fresh.write_text(json.dumps(data, separators=(",", ":")))
    os.replace(fresh, file)


def lost(problem):
    return isinstance(problem, UnidentifiedImageError) or isinstance(problem, HTTPError) and problem.code < 500 and problem.code != 429


def read(file, otherwise):
    return json.loads(file.read_text()) if file.exists() else otherwise


class Shelf:
    def __init__(self, folder):
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=True)

    def picture(self, key):
        return self.folder / f"{key}.jpg"

    def labels(self, key):
        return self.folder / f"{key}.npz"

    def original(self, key):
        return self.folder / f"{key}.original"

    def store(self, file, address):
        if not file.exists():
            fresh, content = file.with_suffix(f".{os.getpid()}"), fetch(address)
            self.folder.mkdir(parents=True, exist_ok=True)
            fresh.write_bytes(content)
            os.replace(fresh, file)
        return file

    def pixels(self, photo):
        return np.asarray(Image.open(self.store(self.picture(photo["id"]), photo["small"])).convert("RGB"))

    def read(self, photo):
        file = self.labels(photo["id"])
        if not file.exists():
            return {}
        with np.load(file) as found:
            return {int(part): found[part] for part in found.files if found[part].shape == (TALL, BROAD)}

    def write(self, photo, kinds):
        file = self.labels(photo["id"])
        fresh = file.with_suffix(".new.npz")
        np.savez_compressed(fresh, **{str(part): labels for part, labels in kinds.items()})
        os.replace(fresh, file)

    def drop(self, key):
        for file in (self.picture(key), self.labels(key)):
            file.unlink(missing_ok=True)
