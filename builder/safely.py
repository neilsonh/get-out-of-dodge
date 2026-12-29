import os
import shutil
import time

TRIES, REST = 40, 0.05


def patient(work, *given):
    for _ in range(TRIES - 1):
        try:
            return work(*given)
        except PermissionError:
            time.sleep(REST)
    return work(*given)


def swap(fresh, file):
    patient(os.replace, fresh, file)


def discard(file):
    patient(lambda: file.unlink(missing_ok=True))


def clear(folder):
    patient(shutil.rmtree, folder)
