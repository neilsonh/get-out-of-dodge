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
from multiprocessing.connection import Client, Connection, wait
from pathlib import Path
from threading import Thread

from finder import TOGETHER

LIVES = 6
PATIENCE = 40
SOON = 0.1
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


def staff(lines, door, start, given):
    tasks = start(*given)
    threads = [Thread(target=serve, args=(line, Desk(door), tasks)) for line in lines]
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


def think(door, start, quiet, patience):
    end_quietly()
    minds, over = limited(patience, start), multiprocessing.parent_process().sentinel
    if quiet:
        step_aside()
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
            asked.sort(key=lambda one: len(one[2]))
            if asked:
                name, some = asked[0][1], []
                while asked and asked[0][1] == name and (not some or sum(len(wanted) for *_, wanted in some) < TOGETHER):
                    some.append(asked.pop(0))
                given = [one for *_, wanted in some for one in wanted]
                parts = [given[at : at + TOGETHER] for at in range(0, len(given), TOGETHER)]
                found = iter([answer for part in parts for answer in limited(patience, minds[name], part)])
                for line, _, wanted in some:
                    line.send([next(found) for _ in wanted])


class Crew:
    def __init__(self, start, given, teams, minds, quiet=False):
        self.context = multiprocessing.get_context("spawn")
        self.idle, self.busy, self.people, self.lives = {}, {}, [], LIVES
        self.folder = tempfile.mkdtemp()
        self.minds = str(Path(self.folder) / "door"), minds, quiet, PATIENCE
        before = {name: os.environ.get(name) for name in SINGLE}
        os.environ.update(dict.fromkeys(SINGLE, "1"))
        for team, (people, hands) in teams.items():
            self.idle[team] = deque()
            for _ in range(people):
                near, far = zip(*(self.context.Pipe() for _ in range(hands)))
                self.people.append(self.hire(staff, far, self.minds[0], start, given))
                for line in far:
                    line.close()
                self.idle[team].extend(near)
        for name, value in before.items():
            os.environ.pop(name) if value is None else os.environ.update({name: value})
        self.mind = self.hire(think, *self.minds)

    def hire(self, work, *given):
        person = self.context.Process(target=work, args=given, daemon=True)
        person.start()
        return person

    def give(self, team, name, given, key):
        line = self.idle[team].popleft()
        self.busy[line] = team, key
        line.send((name, given))

    def answers(self):
        for line in wait([*self.busy, self.mind.sentinel]):
            if line == self.mind.sentinel:
                self.lives -= 1
                if not self.lives:
                    raise RuntimeError("the models keep failing")
                self.mind = self.hire(think, *self.minds)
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
        for person in (*self.people, self.mind):
            person.terminate()
        for person in (*self.people, self.mind):
            person.join()
        shutil.rmtree(self.folder)
