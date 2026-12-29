import duckdb

from endpoints import OVERTURE, OVERTURE_FILES, OVERTURE_RELEASE, OVERTURE_RELEASES
from home import CERTIFICATES, EXTENSIONS, quoted


def opened(*extensions):
    db = duckdb.connect()
    if EXTENSIONS:
        db.execute(f"SET extension_directory = {quoted(EXTENSIONS)}")
    for extension in extensions:
        db.execute(f"LOAD {extension}")
    return db


def local():
    return opened("spatial")


def connect():
    db = opened()
    if not EXTENSIONS:
        db.execute("INSTALL httpfs; INSTALL spatial")
    db.execute("LOAD httpfs; LOAD spatial; SET s3_region='us-west-2'")
    if CERTIFICATES:
        db.execute(f"SET ca_cert_file = {quoted(CERTIFICATES)}")
    return db


def releases(db):
    yield OVERTURE_RELEASE
    yield db.execute(f"SELECT latest FROM read_json('{OVERTURE_RELEASES}', columns = {{latest: 'VARCHAR'}})").fetchone()[0]


def files(db, kind, box):
    west, south, east, north = box
    try:
        for release in releases(db):
            try:
                found = db.execute(
                    f"""SELECT assets.aws.alternate.s3.href FROM read_parquet('{OVERTURE_FILES.format(release=release)}')
                    WHERE collection = ? AND bbox.xmin <= ? AND bbox.xmax >= ? AND bbox.ymin <= ? AND bbox.ymax >= ?""",
                    [kind, east, west, north, south],
                ).fetchall()
            except duckdb.Error:
                continue
            if found:
                return [file for file, in found]
    except duckdb.Error:
        pass
    return [OVERTURE.format(release=OVERTURE_RELEASE, kind=kind)]
