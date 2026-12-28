import argparse
import shutil
import subprocess
import sys
import time
from pathlib import Path

from pull import IMAGES, LAYERS
from scan import STORE

HERE = Path(__file__).parent
ROOT = HERE.parent
PAINTING = 100
BEYOND = "far", "outskirts"
OPTIONAL = "pull far", "pull outskirts", "sweep", "objects", "street", "lots", "horizon", "distant", "landmarks"


class Steps:
    def __init__(self):
        self.started = time.time()

    def start(self, step, *options):
        command = [sys.executable, "-W", "ignore", str(HERE / f"{step}.py"), *map(str, options)]
        label = f"{step} {options[-1]}" if step == "pull" else step
        return label, subprocess.Popen(command, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)

    def finish(self, *jobs):
        for label, job in jobs:
            _, problem = job.communicate()
            if job.returncode:
                trouble = f"{label} failed\n{problem[-2000:]}"
                if label not in OPTIONAL:
                    sys.exit(trouble)
                print(trouble, file=sys.stderr, flush=True)
            print(f"{time.time() - self.started:4.0f}s {label}", flush=True)

    def run(self, step, *options):
        self.finish(self.start(step, *options))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("lon", type=float)
    parser.add_argument("lat", type=float)
    args = parser.parse_args()
    steps = Steps()
    pulls = {part: steps.start("pull", args.name, args.lon, args.lat, "--only", part) for part in [*LAYERS, *IMAGES]}
    steps.finish(pulls.pop("elevation"), pulls.pop("building"))
    photos = steps.start("photos", args.name, args.lon, args.lat)
    steps.run("scan", args.name)
    beyond = [pulls.pop(part) for part in BEYOND]
    steps.finish(*pulls.values())
    steps.run("build", args.name)
    steps.run("steeples", args.name)
    steps.run("depth", args.name)
    shutil.rmtree(ROOT / "raw" / args.name / STORE)
    steps.finish(photos)
    painting = steps.start("sweep", args.name, "--seconds", PAINTING)
    for step in ("objects", "street", "lots"):
        steps.run(step, args.name)
    steps.finish(*beyond)
    steps.run("horizon", args.name)
    steps.finish(painting)
    steps.run("distant", args.name)
    steps.run("landmarks", args.name)
    print(f"{time.time() - steps.started:4.0f}s ready to play", flush=True)


if __name__ == "__main__":
    main()
