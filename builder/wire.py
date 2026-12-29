import http.client
import threading
from urllib.parse import urlsplit

TRIES = 2


class Wire:
    def __init__(self, root, fetch):
        self.root, self.fetch, self.mine = root, fetch, threading.local()
        place = urlsplit(root)
        self.host, self.path = place.netloc, place.path
        self.kind = http.client.HTTPSConnection if place.scheme == "https" else http.client.HTTPConnection

    def asked(self, path):
        line = getattr(self.mine, "line", None)
        if line is None:
            line = self.mine.line = self.kind(self.host, timeout=60)
        try:
            line.request("GET", f"{self.path}/{path}", headers={"User-Agent": "town-builder"})
            reply = line.getresponse()
            data = reply.read()
        except (OSError, http.client.HTTPException):
            line.close()
            self.mine.line = None
            return None
        return data if reply.status == 200 else None

    def read(self, path):
        for _ in range(TRIES):
            data = self.asked(path)
            if data is not None:
                return data
        return self.fetch(f"{self.root}/{path}")
