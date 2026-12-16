"""Optional same-machine MLX bridge. No uploaded file is written by this app."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
import json, mimetypes, secrets, sys, threading, webbrowser
from engine.reader import analyse
from engine import expert, chronology
from concurrent.futures import ThreadPoolExecutor

INFERENCE = ThreadPoolExecutor(max_workers=1)

ROOT = Path(__file__).resolve().parent / "docs"
TOKEN = secrets.token_urlsafe()
MAX = 64 * 1024 * 1024


class Local(BaseHTTPRequestHandler):
    def send(self, status, body, content="application/json"):
        if isinstance(body, dict):
            body = json.dumps(body, allow_nan=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", content)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def valid_host(self):
        return self.headers.get("Host") == f"127.0.0.1:{self.server.server_port}"

    def do_GET(self):
        if not self.valid_host():
            return self.send(403, {})
        path = urlsplit(self.path).path
        if path == "/engine.json":
            return self.send(
                200,
                {
                    "token": TOKEN,
                    "models": expert.options(),
                    "vision": chronology.VISION.is_file(),
                },
            )
        asset = (ROOT / (path.strip("/") or "index.html")).resolve()
        if ROOT not in asset.parents or not asset.is_file():
            return self.send(404, {})
        self.send(
            200,
            asset.read_bytes(),
            (
                "text/javascript"
                if asset.suffix in (".mjs", ".js")
                else mimetypes.guess_type(asset)[0] or "application/octet-stream"
            ),
        )

    def do_POST(self):
        url = urlsplit(self.path)
        if (
            not self.valid_host()
            or self.headers.get("Origin") != "http://" + self.headers["Host"]
            or url.path
            not in ("/analyse", "/select", "/discover", "/chronology", "/read-page")
            or self.headers.get("X-LeaseLab") != TOKEN
            or self.headers.get("Content-Type")
            != (
                "application/json"
                if url.path in ("/select", "/discover", "/chronology", "/read-page")
                else "application/pdf"
            )
        ):
            return self.send(403, {})
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 1 <= size <= MAX:
                return self.send(413, {"error": "Choose a PDF up to 64 MiB."})
            if url.path in ("/select", "/discover", "/chronology", "/read-page"):
                if size > (8000000 if url.path == "/read-page" else 140000):
                    return self.send(413, {})
                request = json.loads(self.rfile.read(size))
                if url.path == "/chronology":
                    return self.send(
                        200,
                        INFERENCE.submit(
                            chronology.analyse, request["passages"]
                        ).result(),
                    )
                if url.path == "/read-page":
                    return self.send(
                        200, INFERENCE.submit(chronology.vision, request).result()
                    )
                if url.path == "/discover":
                    return self.send(
                        200,
                        INFERENCE.submit(
                            expert.second_read, request["chunks"]
                        ).result(),
                    )
                reply = INFERENCE.submit(
                    expert.run, request["rows"], request["role"], request["kind"]
                ).result()
                return self.send(200, reply)
            args = parse_qs(url.query)
            start, end = [int(args[k][0]) for k in ("start", "end")]
            body = self.rfile.read(size)
            if len(body) != size or b"%PDF-" not in body[:1024]:
                raise ValueError()
            result = INFERENCE.submit(analyse, body, start, end).result()
            result.pop("raw_response")
            self.send(200, result)
        except Exception:
            self.send(
                422, {"error": "Review PDF, page range and local model installation."}
            )


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), Local) as http:
        url = f"http://127.0.0.1:{http.server_port}/"
        print(url, flush=True)
        if "--no-browser" not in sys.argv:
            threading.Timer(0.7, lambda: webbrowser.open(url)).start()
        http.serve_forever()
