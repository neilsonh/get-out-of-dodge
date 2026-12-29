import os
from pathlib import Path

PROGRAM = Path(__file__).parent.parent
ROOT = Path(os.environ.get("DODGE_DATA") or PROGRAM)
MODELS = Path(os.environ.get("DODGE_MODELS") or PROGRAM / ".venv" / "models")
KEY = Path(os.environ.get("DODGE_KEY") or ROOT / ".env")
CERTIFICATES = os.environ.get("SSL_CERT_FILE")
EXTENSIONS = os.environ.get("DODGE_EXTENSIONS")


def weights(name):
    folder = MODELS / name.split("/")[-1]
    return str(folder) if folder.exists() else name


def quoted(path):
    return "'" + str(path).replace("'", "''") + "'"
