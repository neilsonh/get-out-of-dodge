import multiprocessing
import os
import shutil
import sys
import tempfile
import time
import traceback
from collections import deque
from contextlib import suppress
from itertools import cycle
from multiprocessing.connection import Client, Listener, wait
from pathlib import Path
from queue import SimpleQueue
from threading import Thread

from machine import plain, plenty, threads
from safely import swap
from system import WINDOWS, end_quietly, limited, step_aside

LIVES = 6
MINDS = 2
LOADING, PATIENCE, UNHURRIED = (240, 40, 60) if plain() else (40, 10, 40)
SOON = 0.1
WAITING = 16
LATER = ("label",)
SINGLE = ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "VECLIB_MAXIMUM_THREADS")


class Desk:
    def __init__(self, door):
        self.door, self.line = door, None

    def many(self, name, wanted):
        while multiprocessing.parent_process().is_alive():
            try:
                self.line = self.line or Client(Path(self.door).read_text())
                self.line.send((name, wanted))
                return self.line.recv()
            except (EOFError, OSError):
                self.line = None
                time.sleep(SOON)
        raise SystemExit

    def ask(self, name, *given):
        return self.many(name, [given])[0]


def serve(line, desk, tasks):
    try:
        while order := line.recv():
            name, given = order
            try:
                result = tasks[name](desk, *given)
            except Exception:
                traceback.print_exc()
                result = None
            line.send((name, result))
    except (EOFError, OSError):
        pass


def staff(lines, doors, start, given):
    tasks = start(*given)
    threads = [Thread(target=serve, args=(line, Desk(door), tasks)) for line, door in zip(lines, doors)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()


def greet(post, guests, bell):
    while True:
        try:
            guests.put(post.accept())
            bell.send(None)
        except OSError:
            time.sleep(SOON)


def share(most):
    if torch := sys.modules.get("torch"):
        torch.set_num_threads(most)


def think(start, quiet, patience, turn):
    end_quietly()
    minds, over = limited(LOADING, start), multiprocessing.parent_process().sentinel
    if over in wait([over, turn]):
        return
    if quiet:
        step_aside()
    if plain():
        share(threads(quiet))
    door = Path(turn.recv())
    with Listener(None if WINDOWS else f"{door}.{os.getpid()}", backlog=WAITING) as post:
        guests, (heard, bell) = SimpleQueue(), multiprocessing.Pipe(False)
        Thread(target=greet, args=(post, guests, bell), daemon=True).start()
        sign = door.with_suffix(".new")
        sign.write_text(post.address)
        swap(sign, door)
        lines, asked = [], []
        while True:
            for line in wait([over, heard, *lines], 0 if asked else None):
                if line == over:
                    return
                if line == heard:
                    heard.recv()
                    lines.append(guests.get())
                    continue
                try:
                    asked.append((line, *line.recv()))
                except (EOFError, OSError):
                    lines.remove(line)
            asked.sort(key=lambda one: one[1] in LATER)
            if asked:
                line, name, wanted = asked.pop(0)
                line.send([limited(patience, minds[name], *given) for given in wanted])


class Crew:
    def __init__(self, start, given, teams, minds, quiet=False):
        self.context = multiprocessing.get_context("spawn")
        self.idle, self.busy, self.people, self.lives = {}, {}, [], LIVES
        self.folder = tempfile.mkdtemp()
        self.minds = minds, quiet, UNHURRIED if quiet else PATIENCE
        self.lean, self.spare, self.leads = quiet or plain() or not plenty(), None, {}
        doors = [str(Path(self.folder) / f"door{number}") for number in range(1 if self.lean else MINDS)]
        turns = cycle(doors)
        before = {name: os.environ.get(name) for name in SINGLE}
        os.environ.update(dict.fromkeys(SINGLE, "1"))
        for team, (people, hands) in teams.items():
            self.idle[team] = deque()
            for _ in range(people):
                near, far = zip(*(self.context.Pipe() for _ in range(hands)))
                self.people.append(self.hire(staff, far, [next(turns) for _ in far], start, given))
                for line in far:
                    line.close()
                self.idle[team].extend(near)
        for name, value in before.items():
            os.environ.pop(name) if value is None else os.environ.update({name: value})
        for door in doors:
            self.lead(door)

    def ready(self):
        near, far = self.context.Pipe()
        person = self.hire(think, *self.minds, far)
        far.close()
        return person, near

    def lead(self, door):
        mind, turn = self.spare or self.ready()
        with suppress(OSError):
            turn.send(door)
        self.leads[mind.sentinel] = mind, door
        self.spare = None if self.lean else self.ready()

    def hire(self, work, *given):
        person = self.context.Process(target=work, args=given, daemon=True)
        person.start()
        return person

    def give(self, team, name, given, key):
        line = self.idle[team].popleft()
        self.busy[line] = team, key
        line.send((name, given))

    def answers(self):
        for line in wait([*self.busy, *self.leads]):
            if line in self.leads:
                self.lives -= 1
                if not self.lives:
                    raise RuntimeError("the models keep failing")
                self.lead(self.leads.pop(line)[1])
                continue
            name, content = line.recv()
            team, key = self.busy.pop(line)
            self.idle[team].append(line)
            self.lives = LIVES
            yield name, key, content

    def leave(self):
        for team in self.idle.values():
            for line in team:
                line.send(None)
        for person in self.people:
            person.join()
        self.dismiss()

    def dismiss(self):
        everyone = [*self.people, *(mind for mind, _ in self.leads.values()), *(self.spare or ())[:1]]
        for person in everyone:
            person.terminate()
        for person in everyone:
            person.join()
        shutil.rmtree(self.folder, ignore_errors=True)
