import json
import os
import subprocess
import sys
from pathlib import Path

import duckdb

import home
from home import PROGRAM, quoted, weights

ASK = "import home, json; print(json.dumps([str(home.ROOT), str(home.MODELS), home.EXTENSIONS]))"


def places(**told):
    known = {name: value for name, value in os.environ.items() if not name.startswith("DODGE_")}
    return json.loads(subprocess.run([sys.executable, "-c", ASK], cwd=Path(__file__).parent, env=known | told, capture_output=True, text=True, check=True).stdout)


def test_without_an_app_everything_stays_in_the_project():
    assert places() == [str(PROGRAM), str(PROGRAM / ".venv" / "models"), None]


def test_the_app_says_where_a_players_files_and_the_models_are(tmp_path):
    data, models, extensions = (str(tmp_path / name) for name in ("data", "models", "extensions"))
    assert places(DODGE_DATA=data, DODGE_MODELS=models, DODGE_EXTENSIONS=extensions) == [data, models, extensions]


def test_a_model_kept_in_its_own_folder_is_read_from_there(tmp_path, monkeypatch):
    monkeypatch.setattr(home, "MODELS", tmp_path)
    assert weights("maker/model") == "maker/model"
    (tmp_path / "model").mkdir()
    assert weights("maker/model") == str(tmp_path / "model")


def test_a_folder_with_an_apostrophe_can_be_read_back(tmp_path):
    file = tmp_path / "O'Neil's games" / "one.parquet"
    file.parent.mkdir()
    duckdb.execute(f"COPY (SELECT 7 AS found) TO {quoted(file)} (FORMAT parquet)")
    assert duckdb.execute(f"SELECT found FROM {quoted(file)}").fetchall() == [(7,)]
