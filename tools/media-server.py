#!/usr/bin/env python3
"""Local server for tools/media.html: serves the game and saves the pictures the page draws.
    python3 tools/media-server.py FRAMES_DIR     then open http://127.0.0.1:8767/tools/media.html
Covers go to store/, video frames to FRAMES_DIR. Listens on this computer only."""
import functools, http.server, os, re, sys
from urllib.parse import parse_qs, urlparse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIRS = {'store': os.path.join(ROOT, 'store'), 'frames': os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'frames')}


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def do_POST(self):
        q = parse_qs(urlparse(self.path).query)
        name, where = q.get('name', [''])[0], q.get('to', ['store'])[0]
        # only our own page may write, and only plain picture names
        ok = (self.headers.get('Origin') in ('http://127.0.0.1:8767', 'http://localhost:8767')
              and where in DIRS and re.fullmatch(r'(?:[a-z0-9-]+/)?[a-z0-9-]+\.(?:png|jpg)', name))
        if not ok:
            self.send_error(400)
            return
        path = os.path.join(DIRS[where], name)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f:
            f.write(self.rfile.read(int(self.headers['Content-Length'])))
        self.send_response(204)
        self.end_headers()


http.server.ThreadingHTTPServer(('127.0.0.1', 8767), functools.partial(Handler, directory=ROOT)).serve_forever()
