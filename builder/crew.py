import ctypes
import multiprocessing
import os
import shutil
import signal
import socket
import tempfile
import time
import traceback
from collections import deque
from contextlib import suppress
from itertools import cycle
from multiprocessing.connection import Client, Connection, wait
from pathlib import Path
from threading import Thread

LIVES = 6
MINDS = 2
LOADING, PATIENCE, UNHURRIED = 40, 10, 40
SOON = 0.1
LATER = ("label",)
SINGLE = ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "VECLIB_MAXIMUM_THREADS")


class Desk:
    def __init__(self, door):
        self.door, self.line = door, None

    def many(self, name, wanted):
        while multiprocessing.parent_process().is_alive():
            try:
                self.line = self.line or Client(self.door)
                self.line.send((name, wanted))
                return self.line.recv()
            except (EOFError, OSError):
                self.line = None
                time.sleep(SOON)
        raise SystemExit

    def ask(self, name, *given):
        return self.many(name, [given])[0]


def step_aside():
    if hasattr(os, "PRIO_DARWIN_BG"):
        os.setpriority(os.PRIO_DARWIN_PROCESS, 0, os.PRIO_DARWIN_BG)


def end_quietly():
    system = ctypes.CDLL(None)
    system.signal.argtypes = ctypes.c_int, ctypes.c_void_p
    for fault in (signal.SIGSEGV, signal.SIGBUS, signal.SIGABRT):
        system.signal(fault, ctypes.cast(system._exit, ctypes.c_void_p))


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


def limited(seconds, work, *given):
    signal.setitimer(signal.ITIMER_REAL, seconds)
    try:
        return work(*given)
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)


def think(start, quiet, patience, turn):
    end_quietly()
    minds, over = limited(LOADING, start), multiprocessing.parent_process().sentinel
    if over in wait([over, turn]):
        return
    if quiet:
        step_aside()
    door = turn.recv()
    Path(door).unlink(missing_ok=True)
    with socket.socket(socket.AF_UNIX) as post:
        post.bind(door)
        post.listen()
        lines, asked = [], []
        while True:
            for line in wait([over, post, *lines], 0 if asked else None):
                if line == over:
                    return
                if line == post:
                    lines.append(Connection(post.accept()[0].detach()))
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
        self.quiet, self.spare, self.leads = quiet, None, {}
        doors = [str(Path(self.folder) / f"door{number}") for number in range(1 if quiet else MINDS)]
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
        self.spare = None if self.quiet else self.ready()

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
        shutil.rmtree(self.folder)
