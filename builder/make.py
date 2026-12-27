import argparse
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

from pull import IMAGES, LAYERS
from scan import STORE

HERE = Path(__file__).parent
ROOT = HERE.parent
REST = 1130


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
                sys.exit(f"{label} failed\n{problem[-2000:]}")
            print(f"{time.time() - self.started:4.0f}s {label}", flush=True)

    def run(self, step, *options):
        self.finish(self.start(step, *options))


def step_aside():
    if hasattr(os, "PRIO_DARWIN_BG"):
        os.setpriority(os.PRIO_DARWIN_PROCESS, 0, os.PRIO_DARWIN_BG)
    elif hasattr(os, "nice"):
        os.nice(19)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("lon", type=float)
    parser.add_argument("lat", type=float)
    parser.add_argument("--start", type=float, nargs=2, default=(0, 0))
    parser.add_argument("--radius", type=float, default=150)
    parser.add_argument("--rest", action="store_true")
    args = parser.parse_args()
    steps = Steps()
    pulls = {part: steps.start("pull", args.name, args.lon, args.lat, "--only", part) for part in [*LAYERS, *IMAGES]}
    steps.finish(pulls.pop("elevation"), pulls.pop("building"))
    steps.run("scan", args.name)
    steps.finish(*pulls.values())
    steps.run("build", args.name)
    steps.run("horizon", args.name)
    steps.run("depth", args.name)
    shutil.rmtree(ROOT / "raw" / args.name / STORE)
    objects = steps.start("objects", args.name)
    steps.run("photos", args.name, *args.start, "--radius", args.radius, "--keep")
    steps.finish(objects)
    steps.run("street", args.name)
    steps.run("lots", args.name)
    steps.run("clean", args.name)
    steps.run("relief", args.name)
    steps.run("sides", args.name, *args.start, "--radius", args.radius)
    steps.run("distant", args.name)
    print(f"{time.time() - steps.started:4.0f}s ready to play", flush=True)
    if args.rest:
        step_aside()
        steps.run("dress", args.name, *args.start, "--radius", REST)


if __name__ == "__main__":
    main()
