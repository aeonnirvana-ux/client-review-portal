from __future__ import annotations

import os
from pathlib import Path
from typing import Any, List, Optional, Tuple

try:
    import boto3
    from botocore.config import Config
    from botocore.exceptions import ClientError
except ImportError:  # pragma: no cover
    boto3 = None  # type: ignore
    Config = None  # type: ignore
    ClientError = Exception  # type: ignore

from database import COMPANY_UPLOAD_DIR, OUTREACH_UPLOADS_DIR, PDF_UPLOAD_DIR

S3_ENDPOINT = os.environ.get("S3_ENDPOINT", "").strip()
S3_BUCKET = os.environ.get("S3_BUCKET", "").strip()
S3_REGION = os.environ.get("S3_REGION", "auto").strip() or "auto"
S3_ACCESS_KEY_ID = os.environ.get("S3_ACCESS_KEY_ID", "").strip()
S3_SECRET_ACCESS_KEY = os.environ.get("S3_SECRET_ACCESS_KEY", "").strip()

USE_S3 = bool(S3_BUCKET and S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY and boto3)

_s3_client: Any = None


def get_s3_client() -> Any:
    global _s3_client
    if _s3_client is None and USE_S3:
        kwargs: dict[str, Any] = {
            "aws_access_key_id": S3_ACCESS_KEY_ID,
            "aws_secret_access_key": S3_SECRET_ACCESS_KEY,
            "region_name": S3_REGION,
            "config": Config(signature_version="s3v4"),
        }
        if S3_ENDPOINT:
            kwargs["endpoint_url"] = S3_ENDPOINT
        _s3_client = boto3.client("s3", **kwargs)
    return _s3_client


def _local_path_for_key(key: str) -> Path:
    if key.startswith("clients/"):
        PDF_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
        return (PDF_UPLOAD_DIR / key[len("clients/"):]).resolve()
    if key.startswith("company/"):
        COMPANY_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
        return (COMPANY_UPLOAD_DIR / key[len("company/"):]).resolve()
    base = COMPANY_UPLOAD_DIR / "_other"
    base.mkdir(parents=True, exist_ok=True)
    return (base / Path(key).name).resolve()


def _sibling_outreach_fallback_path(key: str) -> Optional[Path]:
    """When running locally alongside client-outreach-tracker without S3, locate shared files."""
    if not OUTREACH_UPLOADS_DIR.exists():
        return None
    if key.startswith("clients/"):
        cand = (OUTREACH_UPLOADS_DIR / "pdfs" / Path(key).name).resolve()
        return cand if cand.exists() else None
    if key.startswith("company/"):
        cand = (OUTREACH_UPLOADS_DIR / "vault" / "_other" / Path(key).name).resolve()
        return cand if cand.exists() else None
    return None


def put_object_bytes(key: str, data: bytes, content_type: str = "application/octet-stream") -> None:
    if USE_S3:
        get_s3_client().put_object(
            Bucket=S3_BUCKET,
            Key=key,
            Body=data,
            ContentType=content_type,
        )
        return
    target = _local_path_for_key(key)
    target.write_bytes(data)


def get_object_bytes(key: str) -> Optional[Tuple[bytes, str]]:
    if USE_S3:
        try:
            resp = get_s3_client().get_object(Bucket=S3_BUCKET, Key=key)
            body = resp["Body"].read()
            ctype = resp.get("ContentType") or "application/octet-stream"
            return body, ctype
        except ClientError:
            pass
    local = _local_path_for_key(key)
    if local.exists():
        return local.read_bytes(), "application/octet-stream"
    sibling = _sibling_outreach_fallback_path(key)
    if sibling is not None and sibling.exists():
        return sibling.read_bytes(), "application/octet-stream"
    return None


def delete_object(key: str) -> None:
    if USE_S3:
        try:
            get_s3_client().delete_object(Bucket=S3_BUCKET, Key=key)
        except Exception:
            pass
    local = _local_path_for_key(key)
    if local.exists():
        try:
            local.unlink()
        except OSError:
            pass


def list_objects(prefix: str) -> List[dict[str, Any]]:
    if not USE_S3:
        return []
    items: List[dict[str, Any]] = []
    paginator = get_s3_client().get_paginator("list_objects_v2")
    for page in paginator.paginate(Bucket=S3_BUCKET, Prefix=prefix):
        for obj in page.get("Contents", []) or []:
            items.append(
                {
                    "key": obj["Key"],
                    "size_bytes": int(obj["Size"]),
                    "last_modified": obj["LastModified"].isoformat(),
                }
            )
    items.sort(key=lambda x: x["last_modified"], reverse=True)
    return items
