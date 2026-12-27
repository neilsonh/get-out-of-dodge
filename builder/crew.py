import multiprocessing
import os
import traceback
from collections import deque
from multiprocessing.connection import wait
from threading import Thread

SINGLE = ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "VECLIB_MAXIMUM_THREADS")


class Desk:
    def __init__(self, line):
        self.line = line

    def ask(self, name, *given):
        self.line.send((True, name, given))
        return self.line.recv()


def serve(line, tasks):
    desk = Desk(line)
    while order := line.recv():
        name, given = order
        try:
            result = tasks[name](desk, *given)
        except Exception:
            traceback.print_exc()
            result = None
        line.send((False, name, result))


def staff(lines, start, given):
    tasks = start(*given)
    threads = [Thread(target=serve, args=(line, tasks)) for line in lines]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()


class Crew:
    def __init__(self, start, given, teams):
        context = multiprocessing.get_context("spawn")
        self.idle, self.busy, self.people = {}, {}, []
        before = {name: os.environ.get(name) for name in SINGLE}
        os.environ.update(dict.fromkeys(SINGLE, "1"))
        for team, (people, hands) in teams.items():
            self.idle[team] = deque()
            for _ in range(people):
                near, far = zip(*(context.Pipe() for _ in range(hands)))
                person = context.Process(target=staff, args=(far, start, given), daemon=True)
                person.start()
                for line in far:
                    line.close()
                self.people.append(person)
                self.idle[team].extend(near)
        for name, value in before.items():
            os.environ.pop(name) if value is None else os.environ.update({name: value})

    def give(self, team, name, given, key):
        line = self.idle[team].popleft()
        self.busy[line] = team, key
        line.send((name, given))

    def answers(self, helpers):
        for line in wait(list(self.busy)):
            asked, name, content = line.recv()
            if asked:
                line.send(helpers[name](*content))
                continue
            team, key = self.busy.pop(line)
            self.idle[team].append(line)
            yield name, key, content

    def leave(self):
        for team in self.idle.values():
            for line in team:
                line.send(None)
        for person in self.people:
            person.join()
