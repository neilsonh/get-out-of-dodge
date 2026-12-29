from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

import pytest

from wire import Wire


@pytest.fixture
def served():
    class Files(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"
        callers, asked = set(), []

        def do_GET(self):
            self.callers.add(self.client_address)
            self.asked.append(self.path)
            if self.path.endswith("/dropped") and self.asked.count(self.path) == 1:
                self.close_connection = True
                return
            body = self.path.encode()
            self.send_response(503 if self.path.endswith("/busy") else 200)
            self.send_header("Content-Length", len(body))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *_):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Files)
    server.daemon_threads = True
    Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}/scan", Files
    server.shutdown()
    server.server_close()


def test_files_come_over_one_connection(served):
    root, files = served
    wire = Wire(root, None)
    assert [wire.read(name) for name in "abc"] == [b"/scan/a", b"/scan/b", b"/scan/c"]
    assert len(files.callers) == 1


def test_a_dropped_connection_is_opened_again(served):
    root, files = served
    wire = Wire(root, None)
    assert [wire.read(name) for name in ("a", "dropped", "b")] == [b"/scan/a", b"/scan/dropped", b"/scan/b"]
    assert len(files.callers) == 2


def test_a_file_the_connection_cannot_get_is_fetched_the_patient_way(served):
    root, _ = served
    assert Wire(root, lambda url: url.encode()).read("busy") == f"{root}/busy".encode()
