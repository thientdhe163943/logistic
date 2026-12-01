import json
import logging
import os
import secrets
from datetime import datetime, timezone
from time import perf_counter
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm.exc import StaleDataError

from app.infrastructure.db import Audit, LoginSession, Master, Membership, Tenant, User, database_url, sessions, timestamp
from app.presentation.dispatch import register_dispatch
from app.presentation.compatibility import register_compatibility
from app.presentation.documents import register_documents
from app.presentation.learning import register_learning
from app.presentation.operations import register_operations
from app.presentation.ingestion import register_imports
from app.presentation.incidents import register_incidents
from app.infrastructure.security import hash_password, session_digest, verify_password
from app.presentation.warehouse import register_warehouse
from app.application.warehouse_hierarchy import validate_warehouse_master
from app.presentation.warehouse_reporting import register_warehouse_reporting
from app.presentation.shipments import register_shipments
from app.presentation.shared_resources import register_shared_resources
from app.presentation.shipment_changes import register_shipment_changes
from app.application.small_lot import SmallLotValidationError, validate_master
from app.infrastructure.small_lot import overlapping_rate_candidates

COOKIE = "lac_session"
SESSION_SECONDS = 8 * 60 * 60
MASTER_KINDS = {
    "owner", "product", "store", "driver", "vehicle", "vehicle-type", "vendor", "trunk-rule",
    "region", "district", "warehouse", "warehouse-group", "warehouse-location", "tariff", "loading-compatibility",
    "map-pin", "business-config",
}
OWNER_SCOPED = {"product", "store", "vendor", "tariff"}
logger = logging.getLogger("uvicorn.error.logistics.http")


class Credentials(BaseModel):
    username: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=128)


class MasterInput(BaseModel):
    code: str = Field(min_length=1, max_length=80, pattern=r"^[^\s/]+$")
    name: str = Field(min_length=1, max_length=160, pattern=r"\S")
    attributes: dict = Field(default_factory=dict, max_length=40)
    active: bool = True


class MasterUpdate(MasterInput):
    revision: int = Field(ge=1)


def master_view(record):
    return {
        "id": record.id, "code": record.code, "name": record.name, "owner_scope": record.owner_scope,
        "attributes": record.attributes, "active": record.active, "revision": record.revision,
    }


def validate_small_lot_master(db, tenant, kind, values, record=None):
    def candidates(tenant, values, record):
        return overlapping_rate_candidates(db, tenant, values, record)

    try:
        validate_master(candidates, tenant, kind, values, record)
    except SmallLotValidationError as exc:
        raise HTTPException(exc.status_code, str(exc)) from exc


def create_app(url=None, *, secure_cookie=True, development=False, expose_docs=None):
    if expose_docs is None:
        expose_docs = development
    app = FastAPI(title="在庫・配車・請求SYS",
                  openapi_url="/openapi.json" if expose_docs else None)
    factory = sessions(url or database_url())
    dummy_password = hash_password(secrets.token_urlsafe())

    def database():
        with factory() as db:
            yield db

    DB = Annotated[object, Depends(database)]

    @app.middleware("http")
    async def access_log(request, call_next):
        request_id = secrets.token_hex(12)
        started = perf_counter()
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "same-origin"
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        route = request.scope.get("route")
        logger.info(json.dumps({
            "timestamp": datetime.now(timezone.utc).isoformat(), "level": "INFO",
            "request_id": request_id, "method": request.method,
            "route": getattr(route, "path", None), "status": response.status_code,
            "duration_ms": round((perf_counter() - started) * 1000, 2),
        }))
        return response

    @app.exception_handler(RequestValidationError)
    async def validation_error(_, exc):
        issues = [{"path": list(item["loc"]), "code": item["type"]} for item in exc.errors()]
        return JSONResponse(status_code=422, content={"detail": "validation_error", "issues": issues})

    @app.exception_handler(OperationalError)
    async def database_error(_, exc):
        if exc.connection_invalidated or getattr(exc.orig, "sqlstate", None) in {None, "57P01", "57P02", "57P03"}:
            return JSONResponse(status_code=503, content={"detail": "database_unavailable"})
        return JSONResponse(status_code=500, content={"detail": "database_operation_failed"})

    def identity(request: Request, db: DB):
        token = request.cookies.get(COOKIE)
        session = db.get(LoginSession, session_digest(token)) if token else None
        user = db.get(User, session.username) if session and session.expires > timestamp() else None
        if not user or not user.active:
            raise HTTPException(401, "authentication_required")
        return user

    Identity = Annotated[User, Depends(identity)]

    def tenant_access(user: Identity, db: DB, x_tenant: Annotated[str, Header(max_length=40)]):
        membership = db.get(Membership, (user.username, x_tenant))
        if membership is None:
            raise HTTPException(403, "tenant_access_denied")
        return membership

    Scope = Annotated[Membership, Depends(tenant_access)]

    def admin(scope: Scope):
        if scope.role != "admin":
            raise HTTPException(403, "permission_denied")
        return scope

    Admin = Annotated[Membership, Depends(admin)]

    @app.get("/api/health")
    def health(db: DB):
        db.execute(text("SELECT 1"))
        return {"status": "ok"}

    @app.get("/api/health/live", include_in_schema=False)
    def liveness():
        return {"status": "ok"}

    @app.post("/api/session", status_code=204)
    def login(body: Credentials, request: Request, response: Response, db: DB):
        user = db.get(User, body.username)
        valid = verify_password(body.password, user.password_hash if user else dummy_password)
        if not valid or not user or not user.active:
            raise HTTPException(401, "invalid_credentials")
        old_token = request.cookies.get(COOKIE)
        if old_token and (old_session := db.get(LoginSession, session_digest(old_token))):
            db.delete(old_session)
        token = secrets.token_urlsafe(32)
        db.add(LoginSession(
            digest=session_digest(token), username=user.username, expires=timestamp() + SESSION_SECONDS,
        ))
        db.commit()
        response.set_cookie(
            COOKIE, token, max_age=SESSION_SECONDS, httponly=True, secure=secure_cookie,
            samesite="strict", path="/api",
        )

    @app.delete("/api/session", status_code=204)
    def logout(request: Request, response: Response, db: DB, _: Identity):
        session = db.get(LoginSession, session_digest(request.cookies[COOKIE]))
        db.delete(session)
        db.commit()
        response.delete_cookie(COOKIE, path="/api", httponly=True, secure=secure_cookie, samesite="strict")

    @app.get("/api/me")
    def me(user: Identity, db: DB):
        query = (select(Tenant, Membership.role).join(Membership)
                 .where(Membership.username == user.username).order_by(Tenant.code))
        return {
            "username": user.username,
            "tenants": [{"code": t.code, "name": t.name, "role": role} for t, role in db.execute(query)],
        }

    def check_kind(kind):
        if kind not in MASTER_KINDS:
            raise HTTPException(404, "master_kind_not_found")

    @app.get("/api/masters/{kind}")
    def list_masters(
        kind: str, scope: Scope, db: DB, q: Annotated[str, Query(max_length=160)] = "",
        offset: Annotated[int, Query(ge=0)] = 0, active: bool | None = None,
    ):
        check_kind(kind)
        query = select(Master).where(Master.tenant == scope.tenant, Master.kind == kind)
        if q:
            query = query.where(Master.code.contains(q, autoescape=True) | Master.name.contains(q, autoescape=True))
        if active is not None:
            query = query.where(Master.active == active)
        rows = list(db.scalars(query.order_by(Master.code, Master.owner_scope).offset(offset).limit(51)))
        return {"items": [master_view(row) for row in rows[:50]], "has_more": len(rows) > 50}

    def write_master(db, scope, kind, record, before):
        try:
            db.flush()
            after = master_view(record)
            db.add(Audit(
                tenant=scope.tenant, actor=scope.username, operation="update" if before else "create",
                target=f"{kind}:{record.id}", before=before, after=after,
            ))
            db.commit()
        except (IntegrityError, StaleDataError) as exc:
            db.rollback()
            raise HTTPException(409, "master_conflict") from exc
        return after

    def master_values(kind, body):
        try:
            encoded = json.dumps(body.attributes, ensure_ascii=False, allow_nan=False).encode()
        except (ValueError, RecursionError) as exc:
            raise HTTPException(422, "invalid_master_attributes") from exc
        if len(encoded) > 8192:
            raise HTTPException(422, "master_attributes_too_large")
        owner = body.attributes.get("owner", "") if kind in OWNER_SCOPED else ""
        if not isinstance(owner, str) or len(owner) > 80 or owner != owner.strip():
            raise HTTPException(422, "invalid_master_owner")
        return {**body.model_dump(exclude={"revision"}), "owner_scope": owner}

    @app.post("/api/masters/{kind}", status_code=201)
    def create_master(kind: str, body: MasterInput, scope: Admin, db: DB):
        check_kind(kind)
        values = master_values(kind, body)
        validate_warehouse_master(db, scope.tenant, kind, values)
        validate_small_lot_master(db, scope.tenant, kind, values)
        record = Master(tenant=scope.tenant, kind=kind, **values)
        db.add(record)
        return write_master(db, scope, kind, record, None)

    @app.put("/api/masters/{kind}/{record_id}")
    def update_master(kind: str, record_id: int, body: MasterUpdate, scope: Admin, db: DB):
        check_kind(kind)
        record = db.scalar(select(Master).where(Master.id == record_id, Master.tenant == scope.tenant, Master.kind == kind))
        if not record:
            raise HTTPException(404, "master_not_found")
        if record.revision != body.revision:
            raise HTTPException(409, "stale_revision")
        before = master_view(record)
        values = master_values(kind, body)
        validate_warehouse_master(db, scope.tenant, kind, values, record)
        validate_small_lot_master(db, scope.tenant, kind, values, record)
        for key, value in values.items():
            setattr(record, key, value)
        return write_master(db, scope, kind, record, before)

    @app.get("/api/audit")
    def audit(scope: Admin, db: DB):
        events = db.scalars(select(Audit).where(Audit.tenant == scope.tenant).order_by(Audit.id.desc()).limit(50))
        return [
            {"actor": row.actor, "operation": row.operation, "target": row.target,
             "before": row.before, "after": row.after, "at": row.at}
            for row in events
        ]

    register_imports(app, database, tenant_access, development)
    register_dispatch(app, database, tenant_access, development)
    register_compatibility(app, database, tenant_access)
    register_warehouse(app, database, tenant_access, development)
    register_warehouse_reporting(app, database, tenant_access, development)
    register_shipment_changes(app, database, tenant_access, development)
    register_shipments(app, database, tenant_access, development)
    register_documents(app, database, tenant_access)
    register_learning(app, database, tenant_access, development)
    register_operations(app, database, tenant_access, development)
    register_shared_resources(app, database, tenant_access, development)
    register_incidents(app, database, tenant_access, development)
    return app


def app_factory():
    environment = os.getenv("APP_ENV")
    local = environment == "development"
    return create_app(secure_cookie=not local, development=environment in {"development", "preview"}, expose_docs=local)
