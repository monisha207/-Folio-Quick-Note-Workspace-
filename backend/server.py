import json
import os
import sqlite3
import sys
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = Path(os.environ.get("NOTES_DB_PATH", str(BASE_DIR / "notes.db"))).resolve()
HOST = os.environ.get("PYTHON_BACKEND_HOST", "127.0.0.1")
PORT = int(os.environ.get("PYTHON_BACKEND_PORT", "8001"))

MAX_BODY_BYTES = 262_144  # 256 KB
MAX_TITLE_LEN = 160
MAX_CONTENT_LEN = 20_000
ALLOWED_CATEGORIES = {"General", "Work", "Ideas", "Tasks"}


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), timeout=10.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def init_db() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                content TEXT NOT NULL,
                category TEXT NOT NULL DEFAULT 'General',
                pinned INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.commit()


def row_to_dict(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "title": row["title"],
        "content": row["content"],
        "category": row["category"],
        "pinned": bool(row["pinned"]),
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


class NotesRequestHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args) -> None:
        sys.stderr.write(f"[python-backend] {self.address_string()} - {format % args}\n")

    def send_json(self, status_code: int, payload: object) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json_body(self) -> tuple[dict | None, tuple[int, str] | None]:
        content_length_raw = self.headers.get("Content-Length")
        if content_length_raw is None:
            return None, (400, "Missing Content-Length header.")
        try:
            content_length = int(content_length_raw)
        except ValueError:
            return None, (400, "Invalid Content-Length header.")

        if content_length <= 0:
            return None, (400, "Request body cannot be empty.")
        if content_length > MAX_BODY_BYTES:
            return None, (413, "Request payload is too large.")

        raw = self.rfile.read(content_length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return None, (400, "Invalid JSON payload.")

        if not isinstance(data, dict):
            return None, (400, "JSON payload must be an object.")
        return data, None

    def parse_note_id(self, path: str) -> int | None:
        prefix = "/api/notes/"
        if not path.startswith(prefix):
            return None
        tail = path[len(prefix) :].strip("/")
        if not tail.isdigit():
            return None
        note_id = int(tail)
        return note_id if note_id > 0 else None

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path.rstrip("/") or "/"

        if path == "/api/health":
            try:
                with get_connection() as conn:
                    conn.execute("SELECT 1").fetchone()
                self.send_json(200, {"status": "ok", "engine": "python-sqlite"})
            except sqlite3.Error:
                self.send_json(500, {"error": "Database health check failed."})
            return

        if path == "/api/notes":
            params = parse_qs(parsed.query)
            search = (params.get("q", [""])[0] or "").strip()
            category = (params.get("category", [""])[0] or "").strip()
            pinned_only = (params.get("pinned", [""])[0] or "").strip().lower() == "true"

            clauses = []
            sql_args: list[object] = []

            if search:
                like_term = f"%{search}%"
                clauses.append("(title LIKE ? OR content LIKE ?)")
                sql_args.extend([like_term, like_term])

            if category and category != "All":
                if category not in ALLOWED_CATEGORIES:
                    self.send_json(400, {"error": "Invalid category filter."})
                    return
                clauses.append("category = ?")
                sql_args.append(category)

            if pinned_only:
                clauses.append("pinned = 1")

            where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
            query = f"""
                SELECT id, title, content, category, pinned, created_at, updated_at
                FROM notes
                {where_sql}
                ORDER BY pinned DESC, updated_at DESC, id DESC
            """
            try:
                with get_connection() as conn:
                    rows = conn.execute(query, tuple(sql_args)).fetchall()
                self.send_json(200, {"notes": [row_to_dict(r) for r in rows]})
            except sqlite3.Error:
                self.send_json(500, {"error": "Failed to fetch notes from database."})
            return

        note_id = self.parse_note_id(path)
        if note_id is not None:
            try:
                with get_connection() as conn:
                    row = conn.execute(
                        "SELECT id, title, content, category, pinned, created_at, updated_at FROM notes WHERE id = ?",
                        (note_id,),
                    ).fetchone()
                if row is None:
                    self.send_json(404, {"error": "Note not found."})
                    return
                self.send_json(200, {"note": row_to_dict(row)})
            except sqlite3.Error:
                self.send_json(500, {"error": "Failed to fetch note."})
            return

        self.send_json(404, {"error": "Endpoint not found."})

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path.rstrip("/") or "/"
        if path != "/api/notes":
            self.send_json(404, {"error": "Endpoint not found."})
            return

        data, err = self.read_json_body()
        if err is not None:
            self.send_json(err[0], {"error": err[1]})
            return
        assert data is not None

        raw_title = data.get("title", "")
        raw_content = data.get("content", "")
        raw_category = data.get("category", "General")
        raw_pinned = data.get("pinned", False)

        if not isinstance(raw_title, str) or not isinstance(raw_content, str):
            self.send_json(400, {"error": "Title and content must be text strings."})
            return
        if not isinstance(raw_category, str):
            self.send_json(400, {"error": "Category must be a string."})
            return
        if not isinstance(raw_pinned, bool):
            self.send_json(400, {"error": "Pinned must be a boolean."})
            return

        title = raw_title.strip()
        content = raw_content.strip()
        category = raw_category.strip() or "General"

        if not title and not content:
            self.send_json(400, {"error": "Please enter a title or note content before saving."})
            return
        if not title:
            first_line = content.splitlines()[0].strip()
            title = (first_line[:60] + "…") if len(first_line) > 60 else first_line
        if len(title) > MAX_TITLE_LEN:
            self.send_json(400, {"error": f"Title must be {MAX_TITLE_LEN} characters or fewer."})
            return
        if len(content) > MAX_CONTENT_LEN:
            self.send_json(400, {"error": f"Note content must be {MAX_CONTENT_LEN} characters or fewer."})
            return
        if category not in ALLOWED_CATEGORIES:
            self.send_json(400, {"error": "Category must be General, Work, Ideas, or Tasks."})
            return

        now = utc_now_iso()
        try:
            with get_connection() as conn:
                cursor = conn.execute(
                    """
                    INSERT INTO notes (title, content, category, pinned, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (title, content, category, 1 if raw_pinned else 0, now, now),
                )
                note_id = cursor.lastrowid
                conn.commit()
                row = conn.execute(
                    "SELECT id, title, content, category, pinned, created_at, updated_at FROM notes WHERE id = ?",
                    (note_id,),
                ).fetchone()
            self.send_json(201, {"note": row_to_dict(row)})
        except sqlite3.Error:
            self.send_json(500, {"error": "Failed to save note to database."})

    def handle_update(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path.rstrip("/") or "/"
        note_id = self.parse_note_id(path)
        if note_id is None:
            self.send_json(404, {"error": "Note endpoint not found."})
            return

        data, err = self.read_json_body()
        if err is not None:
            self.send_json(err[0], {"error": err[1]})
            return
        assert data is not None

        try:
            with get_connection() as conn:
                existing = conn.execute(
                    "SELECT id, title, content, category, pinned, created_at, updated_at FROM notes WHERE id = ?",
                    (note_id,),
                ).fetchone()
                if existing is None:
                    self.send_json(404, {"error": "Note not found."})
                    return

                title = existing["title"]
                content = existing["content"]
                category = existing["category"]
                pinned = bool(existing["pinned"])

                if "title" in data:
                    if not isinstance(data["title"], str):
                        self.send_json(400, {"error": "Title must be a text string."})
                        return
                    title = data["title"].strip()

                if "content" in data:
                    if not isinstance(data["content"], str):
                        self.send_json(400, {"error": "Content must be a text string."})
                        return
                    content = data["content"].strip()

                if "category" in data:
                    if not isinstance(data["category"], str) or data["category"].strip() not in ALLOWED_CATEGORIES:
                        self.send_json(400, {"error": "Category must be General, Work, Ideas, or Tasks."})
                        return
                    category = data["category"].strip()

                if "pinned" in data:
                    if not isinstance(data["pinned"], bool):
                        self.send_json(400, {"error": "Pinned must be a boolean."})
                        return
                    pinned = data["pinned"]

                if not title and not content:
                    self.send_json(400, {"error": "Note cannot be completely empty."})
                    return
                if not title:
                    first_line = content.splitlines()[0].strip()
                    title = (first_line[:60] + "…") if len(first_line) > 60 else first_line
                if len(title) > MAX_TITLE_LEN:
                    self.send_json(400, {"error": f"Title must be {MAX_TITLE_LEN} characters or fewer."})
                    return
                if len(content) > MAX_CONTENT_LEN:
                    self.send_json(400, {"error": f"Note content must be {MAX_CONTENT_LEN} characters or fewer."})
                    return

                now = utc_now_iso()
                conn.execute(
                    """
                    UPDATE notes
                    SET title = ?, content = ?, category = ?, pinned = ?, updated_at = ?
                    WHERE id = ?
                    """,
                    (title, content, category, 1 if pinned else 0, now, note_id),
                )
                conn.commit()
                updated = conn.execute(
                    "SELECT id, title, content, category, pinned, created_at, updated_at FROM notes WHERE id = ?",
                    (note_id,),
                ).fetchone()
            self.send_json(200, {"note": row_to_dict(updated)})
        except sqlite3.Error:
            self.send_json(500, {"error": "Failed to update note in database."})

    def do_PATCH(self) -> None:
        self.handle_update()

    def do_PUT(self) -> None:
        self.handle_update()

    def do_DELETE(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path.rstrip("/") or "/"
        note_id = self.parse_note_id(path)
        if note_id is None:
            self.send_json(404, {"error": "Note endpoint not found."})
            return

        try:
            with get_connection() as conn:
                cursor = conn.execute("DELETE FROM notes WHERE id = ?", (note_id,))
                conn.commit()
                if cursor.rowcount == 0:
                    self.send_json(404, {"error": "Note not found."})
                    return
            self.send_json(200, {"deleted": True, "id": note_id})
        except sqlite3.Error:
            self.send_json(500, {"error": "Failed to delete note from database."})


def main() -> None:
    init_db()
    server = ThreadingHTTPServer((HOST, PORT), NotesRequestHandler)
    sys.stdout.write(f"[python-backend] Listening on http://{HOST}:{PORT} (DB: {DB_PATH})\n")
    sys.stdout.flush()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
