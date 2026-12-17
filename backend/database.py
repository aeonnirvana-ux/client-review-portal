from __future__ import annotations

import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator, List, Optional, Sequence

try:
    import psycopg
    from psycopg.rows import dict_row
except ImportError:  # pragma: no cover
    psycopg = None  # type: ignore
    dict_row = None  # type: ignore

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get("DATA_DIR", str(PROJECT_ROOT))).resolve()
DB_PATH = DATA_DIR / "review_portal.db"
PDF_UPLOAD_DIR = DATA_DIR / "uploads" / "pdfs"
COMPANY_UPLOAD_DIR = DATA_DIR / "uploads" / "company"

# Sibling Outreach Tracker path for local zero-config integration
DEFAULT_SIBLING_OUTREACH_DIR = (PROJECT_ROOT.parent / "client-outreach-tracker").resolve()
OUTREACH_DB_PATH = Path(
    os.environ.get(
        "OUTREACH_DB_PATH",
        str(DEFAULT_SIBLING_OUTREACH_DIR / "outreach_tracker.db"),
    )
).resolve()
OUTREACH_UPLOADS_DIR = (DEFAULT_SIBLING_OUTREACH_DIR / "uploads").resolve()

DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
USE_POSTGRES = DATABASE_URL.startswith(("postgres://", "postgresql://"))


def ensure_directories() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    PDF_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    COMPANY_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def _adapt_sql(sql: str) -> str:
    if USE_POSTGRES:
        return sql.replace("?", "%s")
    return sql


class DBWrapper:
    """Unified thin wrapper supporting PostgreSQL and SQLite."""

    def __init__(self, conn: Any, is_postgres: bool) -> None:
        self.conn = conn
        self.is_postgres = is_postgres

    def execute(self, sql: str, params: Sequence[Any] = ()) -> Any:
        adapted = _adapt_sql(sql)
        if self.is_postgres:
            cur = self.conn.cursor()
            cur.execute(adapted, params)
            return cur
        return self.conn.execute(adapted, params)

    def fetchone(self, sql: str, params: Sequence[Any] = ()) -> Optional[dict[str, Any]]:
        cur = self.execute(sql, params)
        row = cur.fetchone()
        if row is None:
            return None
        return dict(row)

    def fetchall(self, sql: str, params: Sequence[Any] = ()) -> List[dict[str, Any]]:
        cur = self.execute(sql, params)
        rows = cur.fetchall()
        return [dict(r) for r in rows]

    def insert_returning_id(self, sql: str, params: Sequence[Any] = ()) -> int:
        if self.is_postgres:
            adapted = _adapt_sql(sql).rstrip().rstrip(";") + " RETURNING id"
            cur = self.conn.cursor()
            cur.execute(adapted, params)
            row = cur.fetchone()
            return int(row["id"])
        cur = self.conn.execute(adapted, params)
        return int(cur.lastrowid)

    def commit(self) -> None:
        self.conn.commit()


@contextmanager
def get_db() -> Iterator[DBWrapper]:
    if USE_POSTGRES:
        if psycopg is None:
            raise RuntimeError("psycopg is required when DATABASE_URL is set.")
        conn = psycopg.connect(DATABASE_URL, row_factory=dict_row)
        try:
            yield DBWrapper(conn, is_postgres=True)
        finally:
            conn.close()
    else:
        conn = sqlite3.connect(DB_PATH)
        conn.row_factory = sqlite3.Row
        try:
            conn.execute("PRAGMA journal_mode=WAL")
            conn.execute("PRAGMA foreign_keys=ON")
            yield DBWrapper(conn, is_postgres=False)
        finally:
            conn.close()


def _init_schema(db: DBWrapper) -> None:
    db.execute(
        """
        CREATE TABLE IF NOT EXISTS accepted_clients_cache (
            client_id INTEGER PRIMARY KEY,
            client_name TEXT NOT NULL DEFAULT '',
            client_email TEXT NOT NULL DEFAULT '',
            cc_email TEXT NOT NULL DEFAULT '',
            company_name TEXT NOT NULL DEFAULT '',
            demo_app_sent TEXT NOT NULL DEFAULT 'Northstar-HR',
            date_sent TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'Accepted',
            notes TEXT NOT NULL DEFAULT '',
            plan_scope TEXT NOT NULL DEFAULT '',
            deal_value_usd REAL,
            payment_split TEXT NOT NULL DEFAULT '',
            monthly_retainer_usd REAL,
            payment_status TEXT NOT NULL DEFAULT 'Unpaid',
            pdf_filename TEXT,
            pdf_original_name TEXT,
            pdf_uploaded_at TEXT,
            batch_name TEXT,
            channel TEXT NOT NULL DEFAULT 'email',
            linkedin_url TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT '',
            updated_at TEXT NOT NULL DEFAULT '',
            synced_at TEXT NOT NULL DEFAULT ''
        )
        """
    )
    db.execute(
        """
        CREATE TABLE IF NOT EXISTS client_reviews (
            client_id INTEGER PRIMARY KEY,
            reference_code TEXT NOT NULL DEFAULT '',
            review_date TEXT NOT NULL DEFAULT '',
            representative_name TEXT NOT NULL DEFAULT '',
            representative_role TEXT NOT NULL DEFAULT '',
            current_pain_points TEXT NOT NULL DEFAULT '',
            primary_goals TEXT NOT NULL DEFAULT '',
            answers_json TEXT NOT NULL DEFAULT '{}',
            answered_count INTEGER NOT NULL DEFAULT 0,
            total_questions INTEGER NOT NULL DEFAULT 26,
            status TEXT NOT NULL DEFAULT 'not_started',
            last_exported_at TEXT,
            updated_at TEXT NOT NULL
        )
        """
    )
    db.execute(
        """
        CREATE TABLE IF NOT EXISTS client_company_trees (
            client_id INTEGER PRIMARY KEY,
            nodes_json TEXT NOT NULL DEFAULT '[]',
            edges_json TEXT NOT NULL DEFAULT '[]',
            notes TEXT NOT NULL DEFAULT '',
            role_count INTEGER NOT NULL DEFAULT 0,
            portal_count INTEGER NOT NULL DEFAULT 0,
            portals_json TEXT NOT NULL DEFAULT '[]',
            has_dotted_line INTEGER NOT NULL DEFAULT 0,
            updated_at TEXT NOT NULL
        )
        """
    )
    db.execute(
        """
        CREATE TABLE IF NOT EXISTS app_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        )
        """
    )
    db.execute(
        """
        CREATE TABLE IF NOT EXISTS user_sessions (
            token_hash TEXT PRIMARY KEY,
            created_at TEXT NOT NULL,
            last_seen_at TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            user_agent TEXT NOT NULL DEFAULT ''
        )
        """
    )
    db.commit()


def init_db() -> None:
    ensure_directories()
    with get_db() as db:
        _init_schema(db)
