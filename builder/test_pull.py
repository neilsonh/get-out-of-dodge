import duckdb
import pytest

import pull
from area import Area
from build import read_layer
from far import squares


def test_squares_are_named_by_their_top_left_corner():
    assert squares(Area(-81.8005, 24.5555, 1600)) == ["n25w082"]


def test_a_town_on_the_line_uses_both_squares():
    assert squares(Area(-110.0, 45.5, 1600)) == ["n46w111", "n46w110"]


@pytest.mark.parametrize("away, found", [(0, ["river"]), (1, [])])
def test_a_town_without_water_still_reads_as_a_town(tmp_path, monkeypatch, away, found):
    source = tmp_path / "source.parquet"
    db = duckdb.connect()
    db.execute("INSTALL spatial; LOAD spatial")
    db.execute(f"COPY (SELECT ST_Point(-109.55, 38.57) AS geometry, 'river' AS subtype, {{'xmin': -109.55, 'xmax': -109.55, 'ymin': 38.57, 'ymax': 38.57}} AS bbox) TO '{source}' (FORMAT parquet)")
    monkeypatch.setattr(pull, "files", lambda *asked: [str(source)])
    assert pull.pull_layer(Area(-109.55 + away, 38.57, 1600), "water", tmp_path) == len(found)
    assert [kind for _, kind in read_layer(tmp_path, "water", "subtype")] == found
