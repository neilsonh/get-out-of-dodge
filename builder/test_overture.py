import json

import duckdb

import overture

TOWN = (-109.6, 38.5, -109.5, 38.6)


def listed(folder, release, name):
    box = "{'xmin': -110, 'ymin': 38, 'xmax': -109, 'ymax': 39}"
    away = "{'xmin': -90, 'ymin': 38, 'xmax': -89, 'ymax': 39}"
    assets = "{{'aws': {{'alternate': {{'s3': {{'href': '{name}'}}}}}}}}"
    rows = " UNION ALL ".join(f"SELECT '{kind}' AS collection, {spot} AS bbox, {assets.format(name=file)} AS assets" for kind, spot, file in [("building", box, name), ("building", away, "far"), ("water", box, "wet")])
    duckdb.execute(f"COPY ({rows}) TO '{folder / release}.parquet' (FORMAT parquet)")


def asked(folder, monkeypatch, latest="new"):
    monkeypatch.setattr(overture, "OVERTURE_FILES", str(folder / "{release}.parquet"))
    monkeypatch.setattr(overture, "OVERTURE_RELEASES", str(folder / "catalog.json"))
    monkeypatch.setattr(overture, "OVERTURE_RELEASE", "known")
    (folder / "catalog.json").write_text(json.dumps({"latest": latest}))
    return overture.files(duckdb.connect(), "building", TOWN)


def test_only_the_files_that_cover_a_town_are_read(tmp_path, monkeypatch):
    listed(tmp_path, "known", "near")
    assert asked(tmp_path, monkeypatch) == ["near"]


def test_the_newest_release_is_used_once_the_known_one_is_gone(tmp_path, monkeypatch):
    listed(tmp_path, "new", "newest")
    assert asked(tmp_path, monkeypatch) == ["newest"]


def test_every_file_is_searched_when_the_list_cannot_be_read(tmp_path, monkeypatch):
    (everything,) = asked(tmp_path, monkeypatch)
    assert "release/known/" in everything and "type=building/" in everything
