import argparse
import re
import subprocess
import sys
import time
from contextlib import suppress
from dataclasses import dataclass, replace
from pathlib import Path
from queue import SimpleQueue
from threading import Thread, Timer

from home import ROOT
from machine import plain
from pull import IMAGES, LAYERS
from safely import clear
from scan import STORE
from system import together

HERE = Path(__file__).parent
PAINTING, PAINTED = 100, 300
STREET = 50
COUNTED = re.compile(r"done (\d+ of \d+)")
LOOKING, HANGING = 120, 240
BEYOND = "far", "outskirts"
OPTIONAL = "pull far", "pull outskirts", "sweep", "features", "objects", "street", "lots", "horizon", "distant", "landmarks"


@dataclass(frozen=True)
class Step:
    script: str
    options: tuple = ()
    after: tuple = ()
    held: tuple = ()
    most: float = 0
    counts: bool = False


def planned(name, lon, lat):
    spot = name, lon, lat
    pulls = {f"pull {part}": Step("pull", (*spot, "--only", part)) for part in [*LAYERS, *IMAGES]}
    pulls["pull far"] = replace(pulls["pull far"], after=("pull aerial", "scan"))
    near = tuple(label for label in pulls if label not in {f"pull {part}" for part in (*BEYOND, "infrastructure")})
    return pulls | {
        "scan": Step("scan", (name,), ("pull elevation", "pull building")),
        "photos": Step("photos", spot, ("pull building",)),
        "features": Step("objects", (name, "--ask"), ("pull elevation", "photos")),
        "build": Step("build", (name,), (*near, "scan")),
        "steeples": Step("steeples", (name,), ("build",)),
        "depth": Step("depth", (name,), ("steeples",)),
        "sweep": Step("sweep", (name, *(("--radius", STREET, "--reach", 0) if plain() else ("--reach", PAINTED)), "--seconds", PAINTING, "--wait"), ("scan",), ("depth", "photos"), HANGING, True),
        "landmarks": Step("landmarks", (name,), ("steeples",), most=LOOKING),
        "horizon": Step("horizon", (name,), ("build", *(f"pull {part}" for part in BEYOND))),
        "objects": Step("objects", (name,), ("depth", "features")),
        "street": Step("street", (name,), ("objects",)),
        "lots": Step("lots", (name,), ("street", "pull infrastructure")),
        "distant": Step("distant", (name,), ("sweep", "landmarks")),
    }


class Steps:
    def __init__(self):
        self.started, self.ended, self.done = time.time(), SimpleQueue(), set()
        self.running, self.waiting, self.lines = set(), {}, []

    def start(self, label, step):
        command = [sys.executable, "-W", "ignore", str(HERE / f"{step.script}.py"), *map(str, step.options)]
        job = subprocess.Popen(command, stdin=subprocess.PIPE if step.held else subprocess.DEVNULL, stdout=subprocess.PIPE if step.counts else subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
        self.running.add(label)
        counter = Thread(target=self.count, args=(label, job.stdout or ()), daemon=True)
        counter.start()
        if step.held:
            self.waiting[label] = job, set(step.held), step.most
        else:
            self.limit(label, job, step.most)
        Thread(target=self.follow, args=(label, job, counter), daemon=True).start()

    def count(self, label, lines):
        for line in lines:
            if told := COUNTED.fullmatch(line.strip()):
                print(f"{time.time() - self.started:4.0f}s {label} {told[1]}", flush=True)

    def follow(self, label, job, counter):
        problem = job.stderr.read()
        counter.join()
        self.ended.put((label, job.wait(), problem))

    def limit(self, label, job, most):
        if most:
            timer = Timer(most, self.cut, (label, job))
            timer.daemon = True
            timer.start()

    def cut(self, label, job):
        if job.poll() is None:
            job.terminate()
            self.ended.put((label, 1, "took too long"))

    def release(self):
        for label, (job, held, most) in list(self.waiting.items()):
            if held <= self.done:
                del self.waiting[label]
                self.lines.append((label, job.stdin))
                with suppress(OSError):
                    job.stdin.write("go\n")
                    job.stdin.flush()
                self.limit(label, job, most)
        if self.lines and self.running <= {label for label, _ in self.lines}:
            for _, line in self.lines:
                with suppress(OSError):
                    line.close()
            self.lines.clear()

    def finish(self, label, code, problem):
        if code:
            trouble = f"{label} failed\n{problem[-2000:]}"
            if label not in OPTIONAL:
                sys.exit(trouble)
            print(trouble, file=sys.stderr, flush=True)
        self.running.discard(label)
        self.done.add(label)
        print(f"{time.time() - self.started:4.0f}s {label}", flush=True)

    def run(self, plan, then):
        left = dict(plan)
        while len(self.done) < len(plan):
            for label in [label for label, step in left.items() if self.done.issuperset(step.after)]:
                self.start(label, left.pop(label))
            self.release()
            label, *result = self.ended.get()
            if label in self.done:
                continue
            self.finish(label, *result)
            then.get(label, lambda: None)()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("lon", type=float)
    parser.add_argument("lat", type=float)
    args = parser.parse_args()
    together()
    steps = Steps()
    steps.run(planned(args.name, args.lon, args.lat), {"depth": lambda: clear(ROOT / "raw" / args.name / STORE)})
    print(f"{time.time() - steps.started:4.0f}s ready to play", flush=True)


if __name__ == "__main__":
    main()
