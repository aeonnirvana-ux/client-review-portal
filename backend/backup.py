from __future__ import annotations

import asyncio
import gzip
import json
from datetime import datetime, timezone
from typing import Any, Dict

from database import USE_POSTGRES, get_db
from storage import USE_S3, delete_object, list_objects, put_object_bytes

BACKUP_PREFIX = "review-backups/"
MAX_CLOUD_BACKUPS = 30


def build_backup_snapshot() -> Dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    with get_db() as db:
        accepted = db.fetchall("SELECT * FROM accepted_clients_cache ORDER BY client_id ASC")
        reviews = db.fetchall("SELECT * FROM client_reviews ORDER BY client_id ASC")
        trees = db.fetchall("SELECT * FROM client_company_trees ORDER BY client_id ASC")

    return {
        "schema_version": 1,
        "portal": "AEON Client Review Portal",
        "domain": "review-portal.aeonnirvana.com",
        "engine": "postgresql" if USE_POSTGRES else "sqlite",
        "backed_up_at": now,
        "counts": {
            "accepted_clients": len(accepted),
            "reviews": len(reviews),
            "trees": len(trees),
        },
        "accepted_clients": accepted,
        "client_reviews": reviews,
        "client_company_trees": trees,
    }


def run_cloud_backup() -> Dict[str, Any]:
    snapshot = build_backup_snapshot()
    now = snapshot["backed_up_at"]
    stamp = datetime.now(timezone.utc).strftime("%Y-%m-%d_%H%M%S")
    raw_json = json.dumps(snapshot, ensure_ascii=False, indent=2).encode("utf-8")
    compressed = gzip.compress(raw_json)
    key = f"{BACKUP_PREFIX}review_portal_backup_{stamp}.json.gz"

    if USE_S3:
        put_object_bytes(key, compressed, content_type="application/gzip")
        existing = list_objects(BACKUP_PREFIX)
        for old in existing[MAX_CLOUD_BACKUPS:]:
            delete_object(old["key"])

    with get_db() as db:
        db.execute(
            """
            INSERT INTO app_settings (key, value) VALUES ('last_backup_at', ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value
            """,
            (now,),
        )
        db.commit()

    return {
        "ok": True,
        "backed_up_at": now,
        "storage": "s3" if USE_S3 else "local",
        "key": key,
        "size_bytes": len(compressed),
        "counts": snapshot["counts"],
    }


async def daily_backup_loop() -> None:
    await asyncio.sleep(60)
    while True:
        try:
            if USE_S3:
                res = run_cloud_backup()
                print(
                    f"[Auto-Backup] Saved {res['key']} ({res['counts']['reviews']} reviews, {res['size_bytes']} bytes)"
                )
        except Exception as exc:
            print(f"[Auto-Backup] Warning: {exc}")
        await asyncio.sleep(24 * 60 * 60)
