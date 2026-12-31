#!/usr/bin/env python3
"""
Lightweight local SQLite HTTP bridge for Web preview (`expo start --web`).
Serves read-only parameterized SQL queries against assets/db/bible_core.db
and assets/db/bible_original.db on localhost:18765 so Web preview gets instant
access to the full 95MB offline databases without loading them into browser RAM.
Native iOS & Android apps use expo-sqlite directly with zero network calls.
"""

import json
import os
import sqlite3
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATHS = {
    "core": os.path.join(ROOT, "assets", "db", "bible_core.db"),
    "original": os.path.join(ROOT, "assets", "db", "bible_original.db"),
}
PORT = int(os.environ.get("WEBIBLE_DB_PORT", "18765"))


def open_ro(db_key: str) -> sqlite3.Connection:
    path = DB_PATHS[db_key]
    con = sqlite3.connect(f"file:{path}?mode=ro", uri=True, check_same_thread=False)
    con.row_factory = sqlite3.Row
    return con


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        if self.path == "/health":
            self.send_response(200)
            self._cors()
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"ok": True, "dbs": list(DB_PATHS.keys())}).encode())
            return
        self.send_response(404)
        self.end_headers()

    def do_POST(self):
        if self.path != "/query":
            self.send_response(404)
            self.end_headers()
            return
        length = int(self.headers.get("Content-Length", "0"))
        body = json.loads(self.rfile.read(length).decode("utf-8"))
        db_key = body.get("db", "core")
        sql = (body.get("sql") or "").strip()
        params = body.get("params") or []

        if db_key not in DB_PATHS or not sql.upper().startswith("SELECT"):
            self.send_response(400)
            self._cors()
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": "Only SELECT queries on core/original allowed"}).encode())
            return

        try:
            con = open_ro(db_key)
            cur = con.execute(sql, params)
            rows = [dict(r) for r in cur.fetchall()]
            con.close()
            payload = json.dumps({"rows": rows}, ensure_ascii=False).encode("utf-8")
            self.send_response(200)
            self._cors()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.end_headers()
            self.wfile.write(payload)
        except Exception as exc:
            self.send_response(500)
            self._cors()
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": str(exc)}).encode())


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print(f"WeBible SQLite web bridge listening on http://127.0.0.1:{PORT}")
    server.serve_forever()
