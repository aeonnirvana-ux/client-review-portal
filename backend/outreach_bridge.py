from __future__ import annotations

import gzip
import json
import os
import sqlite3
import urllib.error
import urllib.request
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from database import OUTREACH_DB_PATH, get_db
from storage import USE_S3, get_object_bytes, list_objects

OUTREACH_INTERNAL_URL = os.environ.get(
    "OUTREACH_INTERNAL_URL",
    "http://client-outreach-tracker.railway.internal:8080",
).strip().rstrip("/")
OUTREACH_PORTAL_URL = os.environ.get(
    "OUTREACH_PORTAL_URL",
    "https://aeon-outreach.aeonnirvana.com",
).strip().rstrip("/")
PORTAL_BRIDGE_TOKEN = os.environ.get("PORTAL_BRIDGE_TOKEN", "").strip()


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _normalize_client_row(r: Dict[str, Any], batch_lookup: Optional[Dict[int, str]] = None) -> Dict[str, Any]:
    batch_name = r.get("batch_name")
    if not batch_name and batch_lookup and r.get("batch_id") is not None:
        batch_name = batch_lookup.get(int(r["batch_id"]))
    return {
        "client_id": int(r["id"] if "id" in r else r["client_id"]),
        "client_name": str(r.get("client_name") or ""),
        "client_email": str(r.get("client_email") or ""),
        "cc_email": str(r.get("cc_email") or ""),
        "company_name": str(r.get("company_name") or ""),
        "demo_app_sent": str(r.get("demo_app_sent") or "Northstar-HR"),
        "date_sent": str(r.get("date_sent") or ""),
        "status": str(r.get("status") or "Accepted"),
        "notes": str(r.get("notes") or ""),
        "plan_scope": str(r.get("plan_scope") or ""),
        "deal_value_usd": float(r["deal_value_usd"]) if r.get("deal_value_usd") is not None else None,
        "payment_split": str(r.get("payment_split") or ""),
        "monthly_retainer_usd": float(r["monthly_retainer_usd"]) if r.get("monthly_retainer_usd") is not None else None,
        "payment_status": str(r.get("payment_status") or "Unpaid"),
        "pdf_filename": r.get("pdf_filename") or None,
        "pdf_original_name": r.get("pdf_original_name") or None,
        "pdf_uploaded_at": r.get("pdf_uploaded_at") or None,
        "batch_name": batch_name or None,
        "channel": str(r.get("channel") or "email"),
        "linkedin_url": str(r.get("linkedin_url") or ""),
        "created_at": str(r.get("created_at") or ""),
        "updated_at": str(r.get("updated_at") or ""),
    }


def _fetch_from_http_bridge() -> Optional[Dict[str, Any]]:
    """Query the live AEON Outreach & Deal Tracker bridge API (internal Railway network or HTTPS)."""
    if not PORTAL_BRIDGE_TOKEN:
        return None

    candidate_bases = [u for u in (OUTREACH_INTERNAL_URL, OUTREACH_PORTAL_URL) if u]
    for base in candidate_bases:
        url = f"{base}/api/bridge/sync"
        req = urllib.request.Request(
            url,
            headers={
                "X-Portal-Bridge-Token": PORTAL_BRIDGE_TOKEN,
                "Accept": "application/json",
                "User-Agent": "AEON-ClientReviewPortal/1.0",
            },
            method="GET",
        )
        try:
            with urllib.request.urlopen(req, timeout=4.5) as resp:
                if resp.status == 200:
                    payload = json.loads(resp.read().decode("utf-8"))
                    if isinstance(payload, dict) and "accepted_clients" in payload:
                        payload["_source"] = f"live-bridge ({base})"
                        return payload
        except (urllib.error.URLError, TimeoutError, ValueError, OSError):
            continue
    return None


def _fetch_from_local_sqlite() -> Optional[Dict[str, Any]]:
    """Read directly from sibling ../client-outreach-tracker/outreach_tracker.db on local machine."""
    if not OUTREACH_DB_PATH.exists():
        return None
    try:
        conn = sqlite3.connect(f"file:{OUTREACH_DB_PATH.as_posix()}?mode=ro", uri=True)
        conn.row_factory = sqlite3.Row
        try:
            rows = conn.execute(
                """
                SELECT c.*, b.name AS batch_name
                FROM clients c
                LEFT JOIN batches b ON c.batch_id = b.id
                WHERE c.status = 'Accepted' AND COALESCE(c.is_archived, 0) = 0
                ORDER BY c.updated_at DESC, c.id DESC
                """
            ).fetchall()
            accepted = [_normalize_client_row(dict(r)) for r in rows]

            settings_rows = conn.execute("SELECT key, value FROM app_settings").fetchall()
            settings = {str(r["key"]): str(r["value"]) for r in settings_rows}
            return {
                "accepted_clients": accepted,
                "company_profile_json": settings.get("company_profile_json", ""),
                "company_cert_stored_name": settings.get("company_cert_stored_name", ""),
                "company_cert_original_name": settings.get("company_cert_original_name", ""),
                "company_cert_uploaded_at": settings.get("company_cert_uploaded_at", ""),
                "auth_password_hash": settings.get("auth_password_hash", ""),
                "_source": "local-outreach-db",
            }
        finally:
            conn.close()
    except Exception as exc:
        print(f"[OutreachBridge] Local SQLite read warning: {exc}")
        return None


def _fetch_from_s3_backup() -> Optional[Dict[str, Any]]:
    """Fallback: inspect latest S3 backup snapshot in shared outreach-vault-bucket."""
    if not USE_S3:
        return None
    try:
        backups = list_objects("backups/")
        if not backups:
            return None
        latest_key = backups[0]["key"]
        obj = get_object_bytes(latest_key)
        if not obj:
            return None
        raw_bytes, _ = obj
        decompressed = gzip.decompress(raw_bytes)
        snapshot = json.loads(decompressed.decode("utf-8"))
        batches = snapshot.get("batches") or []
        batch_lookup = {int(b["id"]): str(b["name"]) for b in batches if "id" in b and "name" in b}
        clients = snapshot.get("clients") or []
        accepted = [
            _normalize_client_row(c, batch_lookup)
            for c in clients
            if str(c.get("status")) == "Accepted" and not bool(c.get("is_archived"))
        ]
        return {
            "accepted_clients": accepted,
            "_source": f"s3-backup ({latest_key})",
        }
    except Exception as exc:
        print(f"[OutreachBridge] S3 backup read warning: {exc}")
        return None


def sync_from_outreach_portal() -> Tuple[List[Dict[str, Any]], str]:
    """
    Synchronizes Accepted Clients (and shared Company Profile / Auth hash if available)
    from AEON Outreach & Deal Tracker into local cache, returning (accepted_clients, sync_source).
    """
    payload = _fetch_from_http_bridge()
    if payload is None:
        payload = _fetch_from_local_sqlite()
    if payload is None:
        payload = _fetch_from_s3_backup()

    now = _utc_now_iso()

    if payload is not None:
        raw_clients = payload.get("accepted_clients") or []
        normalized = [_normalize_client_row(c) for c in raw_clients]
        source = str(payload.get("_source") or "live")

        with get_db() as db:
            # Replace cached accepted clients list so un-accepted clients disappear automatically
            db.execute("DELETE FROM accepted_clients_cache")
            for c in normalized:
                db.execute(
                    """
                    INSERT INTO accepted_clients_cache (
                        client_id, client_name, client_email, cc_email, company_name,
                        demo_app_sent, date_sent, status, notes, plan_scope,
                        deal_value_usd, payment_split, monthly_retainer_usd, payment_status,
                        pdf_filename, pdf_original_name, pdf_uploaded_at, batch_name,
                        channel, linkedin_url, created_at, updated_at, synced_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        c["client_id"],
                        c["client_name"],
                        c["client_email"],
                        c["cc_email"],
                        c["company_name"],
                        c["demo_app_sent"],
                        c["date_sent"],
                        c["status"],
                        c["notes"],
                        c["plan_scope"],
                        c["deal_value_usd"],
                        c["payment_split"],
                        c["monthly_retainer_usd"],
                        c["payment_status"],
                        c["pdf_filename"],
                        c["pdf_original_name"],
                        c["pdf_uploaded_at"],
                        c["batch_name"],
                        c["channel"],
                        c["linkedin_url"],
                        c["created_at"],
                        c["updated_at"],
                        now,
                    ),
                )

            # Sync shared settings (company profile, udyam cert, auth password hash if not yet set)
            prof_json = str(payload.get("company_profile_json") or "").strip()
            if prof_json:
                existing_prof = db.fetchone(
                    "SELECT value FROM app_settings WHERE key = 'company_profile_json'"
                )
                # Always keep synced from Outreach unless locally customized later
                if not existing_prof or not existing_prof.get("value"):
                    _upsert_setting(db, "company_profile_json", prof_json)

            for cert_key in (
                "company_cert_stored_name",
                "company_cert_original_name",
                "company_cert_uploaded_at",
            ):
                val = str(payload.get(cert_key) or "").strip()
                if val:
                    existing_cert = db.fetchone(
                        "SELECT value FROM app_settings WHERE key = ?", (cert_key,)
                    )
                    if not existing_cert or not existing_cert.get("value"):
                        _upsert_setting(db, cert_key, val)

            pw_hash = str(payload.get("auth_password_hash") or "").strip()
            if pw_hash:
                existing_pw = db.fetchone(
                    "SELECT value FROM app_settings WHERE key = 'auth_password_hash'"
                )
                if not existing_pw or not existing_pw.get("value"):
                    _upsert_setting(db, "auth_password_hash", pw_hash)

            _upsert_setting(db, "last_outreach_sync_at", now)
            _upsert_setting(db, "last_outreach_sync_source", source)
            db.commit()

        return normalized, source

    # Fallback to last cached accepted clients if Outreach source is unreachable
    with get_db() as db:
        cached = db.fetchall(
            "SELECT * FROM accepted_clients_cache ORDER BY updated_at DESC, client_id DESC"
        )
    return cached, "cached"


def _upsert_setting(db: Any, key: str, value: str) -> None:
    db.execute(
        """
        INSERT INTO app_settings (key, value) VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
        """,
        (key, value),
    )
