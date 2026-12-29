import os
from pathlib import Path

PROGRAM = Path(__file__).parent.parent
ROOT = Path(os.environ.get("DODGE_DATA") or PROGRAM)
MODELS = Path(os.environ.get("DODGE_MODELS") or PROGRAM / ".venv" / "models")
KEY = Path(os.environ.get("DODGE_KEY") or ROOT / ".env")
CERTIFICATES = os.environ.get("SSL_CERT_FILE")
EXTENSIONS = os.environ.get("DODGE_EXTENSIONS")


def weights(name):
    folders = (place / name.split("/")[-1] for place in (Path(__file__).parent, MODELS))
    return next((str(folder) for folder in folders if folder.exists()), name)


def quoted(path):
    return "'" + str(path).replace("'", "''") + "'"
