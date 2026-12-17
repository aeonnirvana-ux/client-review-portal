from __future__ import annotations

import asyncio
import json
import os
import re
import uuid
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, HTTPException, Query, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from auth import (
    OWNER_EMAIL,
    SESSION_COOKIE_NAME,
    check_login_rate_limit,
    clear_login_failures,
    clear_session_cookie,
    create_session,
    get_stored_password_hash,
    hash_password,
    record_login_failure,
    revoke_all_sessions,
    revoke_session,
    save_password_hash,
    set_session_cookie,
    validate_session_token,
    verify_password,
)
from backup import (
    BACKUP_PREFIX,
    build_backup_snapshot,
    daily_backup_loop,
    run_cloud_backup,
)
from database import PROJECT_ROOT, USE_POSTGRES, get_db, init_db
from outreach_bridge import OUTREACH_PORTAL_URL, sync_from_outreach_portal
from schemas import AuthPasswordRequest, ReviewSavePayload, TreeSavePayload
from storage import USE_S3, delete_object, get_object_bytes, list_objects, put_object_bytes

app = FastAPI(title="AEON NIRVANA™ · Client Review Portal", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://localhost:8001",
        "http://127.0.0.1:8001",
        "https://review-portal.aeonnirvana.com",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

PUBLIC_API_PATHS = {
    "/api/health",
    "/api/auth/status",
    "/api/auth/setup",
    "/api/auth/login",
}


def _apply_security_headers(response: Response, request: Request) -> None:
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    is_https = (
        request.url.scheme == "https"
        or request.headers.get("x-forwarded-proto", "").lower() == "https"
    )
    if is_https:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"


@app.middleware("http")
async def auth_and_security_headers_middleware(request: Request, call_next):
    path = request.url.path
    if path.startswith("/api/") and request.method != "OPTIONS" and path not in PUBLIC_API_PATHS:
        token = request.cookies.get(SESSION_COOKIE_NAME)
        if not validate_session_token(token):
            detail = (
                "Initial password setup required"
                if get_stored_password_hash() is None
                else "Authentication required"
            )
            resp = JSONResponse(status_code=401, content={"detail": detail})
            _apply_security_headers(resp, request)
            return resp

    response = await call_next(request)
    _apply_security_headers(response, request)
    return response


_backup_task: Optional[asyncio.Task] = None


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    if forwarded:
        return forwarded
    return request.client.host if request.client else "unknown"


def _get_setting(db: Any, key: str, default: str = "") -> str:
    row = db.fetchone("SELECT value FROM app_settings WHERE key = ?", (key,))
    return str(row["value"]) if row is not None and row.get("value") is not None else default


def _set_setting(db: Any, key: str, value: str) -> None:
    db.execute(
        """
        INSERT INTO app_settings (key, value) VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
        """,
        (key, value),
    )


@app.on_event("startup")
async def on_startup() -> None:
    global _backup_task
    init_db()

    # Seed private company profile once from env var if not yet in DB
    try:
        seed_profile = os.environ.get("INITIAL_COMPANY_PROFILE_JSON", "").strip()
        if seed_profile:
            with get_db() as db:
                existing_prof = _get_setting(db, "company_profile_json")
                if not existing_prof:
                    json.loads(seed_profile)
                    _set_setting(db, "company_profile_json", seed_profile)
                    db.commit()
    except Exception as exc:
        print(f"[Startup] Company profile seed warning: {exc}")

    # Sync initial accepted clients, company profile, and password hash from Outreach Portal
    try:
        sync_from_outreach_portal()
    except Exception as exc:
        print(f"[Startup] Outreach initial sync warning: {exc}")

    # Auto-discover Udyam certificate in shared S3 bucket if cert setting not yet stored
    try:
        if USE_S3:
            with get_db() as db:
                stored_cert = _get_setting(db, "company_cert_stored_name")
                if not stored_cert:
                    company_objs = list_objects("company/")
                    if company_objs:
                        latest = company_objs[0]
                        fname = Path(latest["key"]).name
                        _set_setting(db, "company_cert_stored_name", fname)
                        _set_setting(
                            db,
                            "company_cert_original_name",
                            "Udyam Certificate Aeon.pdf",
                        )
                        _set_setting(
                            db,
                            "company_cert_uploaded_at",
                            str(latest.get("last_modified") or _utc_now_iso()),
                        )
                        db.commit()
    except Exception as exc:
        print(f"[Startup] S3 certificate discovery warning: {exc}")

    if _backup_task is None or _backup_task.done():
        _backup_task = asyncio.create_task(daily_backup_loop())


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {
        "status": "ok",
        "portal": "review-portal.aeonnirvana.com",
        "db": "postgresql" if USE_POSTGRES else "sqlite",
        "storage": "s3" if USE_S3 else "local",
    }


# ── Authentication API (365-Day Persistent Session) ──────────────────────────

@app.get("/api/auth/status")
def auth_status(request: Request) -> dict[str, Any]:
    pw_hash = get_stored_password_hash()
    if pw_hash is None:
        try:
            sync_from_outreach_portal()
            pw_hash = get_stored_password_hash()
        except Exception:
            pass
    needs_setup = pw_hash is None
    token = request.cookies.get(SESSION_COOKIE_NAME)
    authenticated = False if needs_setup else validate_session_token(token)
    return {
        "needs_setup": needs_setup,
        "authenticated": authenticated,
        "email": OWNER_EMAIL,
        "db_engine": "PostgreSQL" if USE_POSTGRES else "SQLite",
        "storage_engine": "Cloud Storage (S3)" if USE_S3 else "Local Disk",
        "outreach_portal_url": OUTREACH_PORTAL_URL,
    }


@app.post("/api/auth/setup")
def auth_setup(payload: AuthPasswordRequest, request: Request, response: Response) -> dict[str, Any]:
    if get_stored_password_hash() is not None:
        raise HTTPException(
            status_code=403,
            detail="Password is already configured. Please sign in instead.",
        )
    password = payload.password.strip()
    if len(password) < 6:
        raise HTTPException(
            status_code=400, detail="Please choose a password of at least 6 characters."
        )
    save_password_hash(hash_password(password))
    raw_token = create_session(request.headers.get("user-agent", ""))
    set_session_cookie(response, raw_token, request)
    return {"ok": True, "authenticated": True, "email": OWNER_EMAIL}


@app.post("/api/auth/login")
def auth_login(payload: AuthPasswordRequest, request: Request, response: Response) -> dict[str, Any]:
    ip = _client_ip(request)
    check_login_rate_limit(ip)
    pw_hash = get_stored_password_hash()
    if pw_hash is None:
        raise HTTPException(
            status_code=400,
            detail="No password set yet. Complete initial password setup first.",
        )
    if not verify_password(payload.password, pw_hash):
        record_login_failure(ip)
        raise HTTPException(status_code=401, detail="Incorrect password. Please try again.")

    clear_login_failures(ip)
    raw_token = create_session(request.headers.get("user-agent", ""))
    set_session_cookie(response, raw_token, request)
    return {"ok": True, "authenticated": True, "email": OWNER_EMAIL}


@app.post("/api/auth/logout")
def auth_logout(request: Request, response: Response) -> dict[str, Any]:
    token = request.cookies.get(SESSION_COOKIE_NAME)
    revoke_session(token)
    clear_session_cookie(response)
    return {"ok": True}


@app.post("/api/auth/logout-all")
def auth_logout_all(response: Response) -> dict[str, Any]:
    revoke_all_sessions()
    clear_session_cookie(response)
    return {"ok": True}


# ── Accepted Clients Bridge & Workspace API ──────────────────────────────────

def _enrich_accepted_clients(clients: List[Dict[str, Any]], sync_source: str) -> Dict[str, Any]:
    with get_db() as db:
        reviews = {
            int(r["client_id"]): r
            for r in db.fetchall("SELECT * FROM client_reviews")
        }
        trees = {
            int(t["client_id"]): t
            for t in db.fetchall("SELECT * FROM client_company_trees")
        }
        last_sync = _get_setting(db, "last_outreach_sync_at") or None

    enriched: List[Dict[str, Any]] = []
    for c in clients:
        cid = int(c["client_id"])
        rev = reviews.get(cid)
        tree = trees.get(cid)

        portals_list: List[str] = []
        if tree and tree.get("portals_json"):
            try:
                portals_list = json.loads(tree["portals_json"])
            except Exception:
                portals_list = []

        enriched.append(
            {
                "id": cid,
                "client_id": cid,
                "client_name": c.get("client_name") or "",
                "client_email": c.get("client_email") or "",
                "cc_email": c.get("cc_email") or "",
                "company_name": c.get("company_name") or "",
                "demo_app_sent": c.get("demo_app_sent") or "Northstar-HR",
                "date_sent": c.get("date_sent") or "",
                "status": "Accepted",
                "notes": c.get("notes") or "",
                "plan_scope": c.get("plan_scope") or "",
                "deal_value_usd": c.get("deal_value_usd"),
                "payment_split": c.get("payment_split") or "",
                "monthly_retainer_usd": c.get("monthly_retainer_usd"),
                "payment_status": c.get("payment_status") or "Unpaid",
                "pdf_filename": c.get("pdf_filename"),
                "pdf_original_name": c.get("pdf_original_name"),
                "pdf_uploaded_at": c.get("pdf_uploaded_at"),
                "batch_name": c.get("batch_name"),
                "channel": c.get("channel") or "email",
                "linkedin_url": c.get("linkedin_url") or "",
                "created_at": c.get("created_at") or "",
                "updated_at": c.get("updated_at") or "",
                "review_summary": {
                    "answered_count": int(rev["answered_count"]) if rev else 0,
                    "total_questions": int(rev["total_questions"]) if rev else 26,
                    "status": str(rev["status"]) if rev else "not_started",
                    "reference_code": str(rev["reference_code"]) if rev else "",
                    "last_exported_at": rev.get("last_exported_at") if rev else None,
                    "updated_at": rev.get("updated_at") if rev else None,
                },
                "tree_summary": {
                    "role_count": int(tree["role_count"]) if tree else 0,
                    "portal_count": int(tree["portal_count"]) if tree else 0,
                    "portals": portals_list,
                    "has_dotted_line": bool(tree["has_dotted_line"]) if tree else False,
                    "updated_at": tree.get("updated_at") if tree else None,
                },
            }
        )

    return {
        "clients": enriched,
        "sync_source": sync_source,
        "last_synced_at": last_sync,
        "outreach_portal_url": OUTREACH_PORTAL_URL,
    }


@app.get("/api/clients")
def list_accepted_clients() -> Dict[str, Any]:
    clients, source = sync_from_outreach_portal()
    return _enrich_accepted_clients(clients, source)


@app.post("/api/clients/sync")
def force_sync_accepted_clients() -> Dict[str, Any]:
    clients, source = sync_from_outreach_portal()
    return _enrich_accepted_clients(clients, source)


def _get_cached_client_or_404(client_id: int) -> Dict[str, Any]:
    with get_db() as db:
        row = db.fetchone(
            "SELECT * FROM accepted_clients_cache WHERE client_id = ?", (client_id,)
        )
    if row is None:
        clients, _ = sync_from_outreach_portal()
        for c in clients:
            if int(c["client_id"]) == client_id:
                return c
        raise HTTPException(
            status_code=404,
            detail="Accepted client not found. Ensure the client is marked 'Accepted' in AEON Outreach & Deal Tracker.",
        )
    return row


def _sanitize_pdf_filename(name: str) -> str:
    base = Path(name).name
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", base).strip("._")
    if not cleaned:
        cleaned = "document.pdf"
    if not cleaned.lower().endswith(".pdf"):
        cleaned = f"{cleaned}.pdf"
    return cleaned[:120]


@app.post("/api/clients/{client_id}/pdf")
async def attach_client_pdf(client_id: int, file: UploadFile = File(...)) -> Dict[str, Any]:
    client = _get_cached_client_or_404(client_id)
    original_name = _sanitize_pdf_filename(file.filename or "document.pdf")
    content = await file.read()
    if not content or not content[:5].startswith(b"%PDF-"):
        raise HTTPException(status_code=400, detail="Uploaded file is not a valid PDF.")
    if len(content) > 25 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="PDF exceeds 25 MB limit.")

    stored = f"rp_c{client_id}_{uuid.uuid4().hex[:8]}_{original_name}"
    put_object_bytes(f"clients/{stored}", content, content_type="application/pdf")
    now = _utc_now_iso()

    with get_db() as db:
        old_pdf = client.get("pdf_filename")
        if old_pdf and str(old_pdf).startswith("rp_"):
            delete_object(f"clients/{Path(str(old_pdf)).name}")
        db.execute(
            """
            UPDATE accepted_clients_cache
            SET pdf_filename = ?, pdf_original_name = ?, pdf_uploaded_at = ?
            WHERE client_id = ?
            """,
            (stored, original_name, now, client_id),
        )
        db.commit()
        updated = db.fetchone(
            "SELECT * FROM accepted_clients_cache WHERE client_id = ?", (client_id,)
        )

    enriched = _enrich_accepted_clients([updated or client], "local")
    return enriched["clients"][0]


@app.get("/api/clients/{client_id}/pdf")
def download_client_pdf(client_id: int, download: bool = Query(default=False)) -> Response:
    client = _get_cached_client_or_404(client_id)
    stored = client.get("pdf_filename")
    if not stored:
        raise HTTPException(status_code=404, detail="No PDF attached to this client.")
    result = get_object_bytes(f"clients/{Path(str(stored)).name}")
    if result is None:
        raise HTTPException(status_code=404, detail="PDF file not found in storage.")
    data, _ = result
    original = client.get("pdf_original_name") or "Client_Document.pdf"
    disp = "attachment" if download else "inline"
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'{disp}; filename="{original}"'},
    )


# ── Client Discovery Review Questionnaire API ────────────────────────────────

@app.get("/api/clients/{client_id}/review")
def get_client_review(client_id: int) -> Dict[str, Any]:
    client = _get_cached_client_or_404(client_id)
    today_iso = date.today().isoformat()
    default_ref = f"AEON-SCOPE-{today_iso[:4]}-{client_id:03d}"

    with get_db() as db:
        row = db.fetchone(
            "SELECT * FROM client_reviews WHERE client_id = ?", (client_id,)
        )

    if row is None:
        return {
            "client_id": client_id,
            "reference_code": default_ref,
            "review_date": today_iso,
            "representative_name": client.get("client_name") or "",
            "representative_role": "Decision Maker",
            "current_pain_points": "",
            "primary_goals": "",
            "answers": {},
            "answered_count": 0,
            "total_questions": 26,
            "status": "not_started",
            "last_exported_at": None,
            "updated_at": None,
        }

    try:
        answers = json.loads(row.get("answers_json") or "{}")
    except Exception:
        answers = {}

    return {
        "client_id": client_id,
        "reference_code": row.get("reference_code") or default_ref,
        "review_date": row.get("review_date") or today_iso,
        "representative_name": row.get("representative_name") or client.get("client_name") or "",
        "representative_role": row.get("representative_role") or "Decision Maker",
        "current_pain_points": row.get("current_pain_points") or "",
        "primary_goals": row.get("primary_goals") or "",
        "answers": answers,
        "answered_count": int(row.get("answered_count") or 0),
        "total_questions": int(row.get("total_questions") or 26),
        "status": row.get("status") or "not_started",
        "last_exported_at": row.get("last_exported_at"),
        "updated_at": row.get("updated_at"),
    }


@app.put("/api/clients/{client_id}/review")
def save_client_review(client_id: int, payload: ReviewSavePayload) -> Dict[str, Any]:
    _get_cached_client_or_404(client_id)
    now = _utc_now_iso()
    today_iso = date.today().isoformat()
    ref_code = payload.reference_code.strip() or f"AEON-SCOPE-{today_iso[:4]}-{client_id:03d}"

    answers_dict = {
        qid: ans.model_dump() for qid, ans in payload.answers.items()
    }
    answered_count = sum(
        1
        for ans in answers_dict.values()
        if (ans.get("pills") and len(ans["pills"]) > 0)
        or str(ans.get("text") or "").strip() != ""
        or bool(ans.get("checked"))
    )
    total_q = max(1, payload.total_questions or 26)
    if answered_count == 0 and not payload.current_pain_points.strip() and not payload.primary_goals.strip():
        computed_status = "not_started"
    elif answered_count >= total_q or payload.status == "completed":
        computed_status = "completed"
    else:
        computed_status = "in_progress"

    with get_db() as db:
        existing = db.fetchone(
            "SELECT last_exported_at FROM client_reviews WHERE client_id = ?",
            (client_id,),
        )
        last_exported_at = (
            now
            if payload.mark_exported
            else (existing.get("last_exported_at") if existing else None)
        )
        db.execute(
            """
            INSERT INTO client_reviews (
                client_id, reference_code, review_date, representative_name,
                representative_role, current_pain_points, primary_goals,
                answers_json, answered_count, total_questions, status,
                last_exported_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(client_id) DO UPDATE SET
                reference_code = excluded.reference_code,
                review_date = excluded.review_date,
                representative_name = excluded.representative_name,
                representative_role = excluded.representative_role,
                current_pain_points = excluded.current_pain_points,
                primary_goals = excluded.primary_goals,
                answers_json = excluded.answers_json,
                answered_count = excluded.answered_count,
                total_questions = excluded.total_questions,
                status = excluded.status,
                last_exported_at = excluded.last_exported_at,
                updated_at = excluded.updated_at
            """,
            (
                client_id,
                ref_code,
                payload.review_date or today_iso,
                payload.representative_name.strip(),
                payload.representative_role.strip(),
                payload.current_pain_points,
                payload.primary_goals,
                json.dumps(answers_dict, ensure_ascii=False),
                answered_count,
                total_q,
                computed_status,
                last_exported_at,
                now,
            ),
        )
        db.commit()

    return get_client_review(client_id)


# ── Company Tree (Org Hierarchy, RBAC & Login Portals Studio) API ────────────

@app.get("/api/clients/{client_id}/tree")
def get_client_tree(client_id: int) -> Dict[str, Any]:
    _get_cached_client_or_404(client_id)
    with get_db() as db:
        row = db.fetchone(
            "SELECT * FROM client_company_trees WHERE client_id = ?", (client_id,)
        )

    if row is None:
        return {
            "client_id": client_id,
            "nodes": [],
            "edges": [],
            "notes": "",
            "role_count": 0,
            "portal_count": 0,
            "portals": [],
            "has_dotted_line": False,
            "updated_at": None,
        }

    try:
        nodes = json.loads(row.get("nodes_json") or "[]")
    except Exception:
        nodes = []
    try:
        edges = json.loads(row.get("edges_json") or "[]")
    except Exception:
        edges = []
    try:
        portals = json.loads(row.get("portals_json") or "[]")
    except Exception:
        portals = []

    return {
        "client_id": client_id,
        "nodes": nodes,
        "edges": edges,
        "notes": row.get("notes") or "",
        "role_count": int(row.get("role_count") or len(nodes)),
        "portal_count": int(row.get("portal_count") or len(portals)),
        "portals": portals,
        "has_dotted_line": bool(row.get("has_dotted_line")),
        "updated_at": row.get("updated_at"),
    }


@app.put("/api/clients/{client_id}/tree")
def save_client_tree(client_id: int, payload: TreeSavePayload) -> Dict[str, Any]:
    _get_cached_client_or_404(client_id)
    now = _utc_now_iso()

    nodes_dump = [n.model_dump() for n in payload.nodes]
    edges_dump = [e.model_dump() for e in payload.edges]

    distinct_portals: List[str] = []
    seen = set()
    for n in nodes_dump:
        p = str(n.get("portal") or "").strip()
        if p and p.lower() not in seen:
            seen.add(p.lower())
            distinct_portals.append(p)

    has_dotted = 1 if any(e.get("connectorType") == "dotted" for e in edges_dump) else 0

    with get_db() as db:
        db.execute(
            """
            INSERT INTO client_company_trees (
                client_id, nodes_json, edges_json, notes,
                role_count, portal_count, portals_json, has_dotted_line, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(client_id) DO UPDATE SET
                nodes_json = excluded.nodes_json,
                edges_json = excluded.edges_json,
                notes = excluded.notes,
                role_count = excluded.role_count,
                portal_count = excluded.portal_count,
                portals_json = excluded.portals_json,
                has_dotted_line = excluded.has_dotted_line,
                updated_at = excluded.updated_at
            """,
            (
                client_id,
                json.dumps(nodes_dump, ensure_ascii=False),
                json.dumps(edges_dump, ensure_ascii=False),
                payload.notes,
                len(nodes_dump),
                len(distinct_portals),
                json.dumps(distinct_portals, ensure_ascii=False),
                has_dotted,
                now,
            ),
        )
        db.commit()

    return get_client_tree(client_id)


# ── Official Company Profile API (Exact Match with Outreach Tracker) ─────────

DEFAULT_COMPANY_PROFILE: dict[str, Any] = {
    "enterprise_name": "AEON NIRVANA",
    "udyam_number": "",
    "enterprise_type": "Micro",
    "classification_year": "2026-27",
    "classification_date": "",
    "organisation_type": "Proprietary",
    "major_activity": "Services",
    "owner_name": "",
    "pan": "",
    "gstin": "No",
    "social_category": "",
    "gender": "",
    "specially_abled": "No",
    "date_of_incorporation": "",
    "date_of_commencement": "",
    "date_of_registration": "",
    "unit_name": "",
    "address_flat": "",
    "address_building": "",
    "address_block": "",
    "address_road": "",
    "address_city": "",
    "address_district": "",
    "address_state": "",
    "address_pin": "",
    "mobile": "",
    "email": "aeon@aeonnirvana.com",
    "bank_name": "",
    "bank_ifsc": "",
    "bank_account": "",
    "employees_male": 1,
    "employees_female": 0,
    "employees_other": 0,
    "dic": "",
    "msme_dfo": "",
    "nic_codes": [],
    "notes": "",
}


@app.get("/api/company-profile")
def get_company_profile() -> dict[str, Any]:
    with get_db() as db:
        raw = _get_setting(db, "company_profile_json")
        cert_name = _get_setting(db, "company_cert_original_name") or None
        cert_stored = _get_setting(db, "company_cert_stored_name") or None
        cert_uploaded_at = _get_setting(db, "company_cert_uploaded_at") or None

    data = dict(DEFAULT_COMPANY_PROFILE)
    if raw:
        try:
            parsed = json.loads(raw)
            if isinstance(parsed, dict):
                data.update(parsed)
        except Exception:
            pass

    return {
        "profile": data,
        "certificate": {
            "has_file": bool(cert_stored),
            "original_name": cert_name,
            "uploaded_at": cert_uploaded_at,
        },
    }


@app.put("/api/company-profile")
def save_company_profile(payload: dict[str, Any]) -> dict[str, Any]:
    data = dict(DEFAULT_COMPANY_PROFILE)
    if isinstance(payload, dict):
        data.update(payload)
    with get_db() as db:
        _set_setting(db, "company_profile_json", json.dumps(data, ensure_ascii=False))
        db.commit()
    return get_company_profile()


@app.post("/api/company-profile/certificate")
async def upload_company_certificate(file: UploadFile = File(...)) -> dict[str, Any]:
    original_name = file.filename or "Udyam_Registration_Certificate.pdf"
    if not original_name.lower().endswith(".pdf") and file.content_type != "application/pdf":
        raise HTTPException(status_code=400, detail="Only PDF files are supported.")
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > 25 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="PDF exceeds 25 MB limit.")
    if not content[:5].startswith(b"%PDF-"):
        raise HTTPException(status_code=400, detail="File is not a valid PDF document.")

    stored = f"company_udyam_{uuid.uuid4().hex[:8]}.pdf"
    put_object_bytes(f"company/{stored}", content, content_type="application/pdf")

    now = _utc_now_iso()
    with get_db() as db:
        old_stored = _get_setting(db, "company_cert_stored_name")
        if old_stored:
            delete_object(f"company/{Path(old_stored).name}")
        _set_setting(db, "company_cert_stored_name", stored)
        _set_setting(db, "company_cert_original_name", original_name)
        _set_setting(db, "company_cert_uploaded_at", now)
        db.commit()
    return get_company_profile()


@app.get("/api/company-profile/certificate")
def get_company_certificate(download: bool = Query(default=False)) -> Response:
    with get_db() as db:
        stored = _get_setting(db, "company_cert_stored_name")
        original = _get_setting(db, "company_cert_original_name") or "Udyam_Certificate.pdf"
    if not stored:
        raise HTTPException(status_code=404, detail="No certificate uploaded yet.")
    result = get_object_bytes(f"company/{Path(stored).name}")
    if result is None:
        raise HTTPException(status_code=404, detail="Certificate file not found in storage.")
    data, _ = result
    disposition = "attachment" if download else "inline"
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'{disposition}; filename="{original}"'},
    )


@app.delete("/api/company-profile/certificate")
def delete_company_certificate() -> dict[str, Any]:
    with get_db() as db:
        stored = _get_setting(db, "company_cert_stored_name")
        if stored:
            delete_object(f"company/{Path(stored).name}")
        _set_setting(db, "company_cert_stored_name", "")
        _set_setting(db, "company_cert_original_name", "")
        _set_setting(db, "company_cert_uploaded_at", "")
        db.commit()
    return get_company_profile()


# ── Backups API ──────────────────────────────────────────────────────────────

@app.get("/api/backup/status")
def get_backup_status() -> dict[str, Any]:
    with get_db() as db:
        last_backup = _get_setting(db, "last_backup_at") or None
        clients_count = db.fetchone("SELECT COUNT(*) AS cnt FROM accepted_clients_cache")
        reviews_count = db.fetchone("SELECT COUNT(*) AS cnt FROM client_reviews")
        trees_count = db.fetchone("SELECT COUNT(*) AS cnt FROM client_company_trees")
    cloud_backups = list_objects(BACKUP_PREFIX)[:10] if USE_S3 else []
    return {
        "db_engine": "PostgreSQL" if USE_POSTGRES else "SQLite",
        "storage_engine": "Cloud Storage (S3)" if USE_S3 else "Local Disk",
        "s3_enabled": USE_S3,
        "last_backup_at": last_backup,
        "clients_count": int(clients_count["cnt"]) if clients_count else 0,
        "reviews_count": int(reviews_count["cnt"]) if reviews_count else 0,
        "trees_count": int(trees_count["cnt"]) if trees_count else 0,
        "cloud_backups": cloud_backups,
    }


@app.post("/api/backup/run")
def trigger_cloud_backup() -> dict[str, Any]:
    return run_cloud_backup()


@app.get("/api/backup/download")
def download_full_backup() -> Response:
    snapshot = build_backup_snapshot()
    raw = json.dumps(snapshot, ensure_ascii=False, indent=2).encode("utf-8")
    filename = f"review_portal_backup_{date.today().isoformat()}.json"
    return Response(
        content=raw,
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ── Serve Built React SPA ────────────────────────────────────────────────────

FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str) -> FileResponse:
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found")
        candidate = (FRONTEND_DIST / full_path).resolve()
        if full_path and candidate.is_file() and str(candidate).startswith(str(FRONTEND_DIST.resolve())):
            return FileResponse(candidate)
        return FileResponse(
            FRONTEND_DIST / "index.html",
            headers={"Cache-Control": "no-store"},
        )
