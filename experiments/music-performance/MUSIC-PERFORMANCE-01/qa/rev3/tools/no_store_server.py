#!/usr/bin/env python3
"""Read-only static server that mirrors Review's Cache-Control: no-store policy."""

from __future__ import annotations

import argparse
import functools
import http.server
from pathlib import Path


class NoStoreHandler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def log_message(self, format: str, *args: object) -> None:
        print(f"{self.log_date_time_string()} {self.client_address[0]} {format % args}", flush=True)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", required=True, type=Path)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", default=8891, type=int)
    args = parser.parse_args()

    root = args.root.resolve(strict=True)
    if not root.is_dir():
        raise SystemExit(f"not a directory: {root}")

    handler = functools.partial(NoStoreHandler, directory=str(root))
    with http.server.ThreadingHTTPServer((args.host, args.port), handler) as server:
        print(f"NO_STORE_SERVER_READY http://{args.host}:{args.port}/ root={root}", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
