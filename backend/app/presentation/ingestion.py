import csv
import hashlib
import json
from datetime import date
from pathlib import Path
from typing import Annotated
from uuid import uuid4
from zipfile import BadZipFile
from xml.etree.ElementTree import ParseError

from fastapi import Depends, Form, HTTPException, UploadFile
from openpyxl.utils.exceptions import InvalidFileException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from xlrd.biffh import XLRDError

from app.permissions import permits
from app.infrastructure.db import Audit, DispatchDraft, ImportBatch, Master, Membership, OperationsEntry, Tenant
from app.presentation.dispatch import active_confirmations
from app.domain.address_key import address_key, municipality_from_address
from app.domain.owner_import import MAX_ROWS, OWNERS, parse_rows, read_rows
from app.domain.shipment_units import shipment_units

MAX_BYTES = 5 * 1024 * 1024


class RemoveImportRows(BaseModel):
    rows: list[Annotated[int, Field(strict=True, ge=1, le=MAX_ROWS)]] = Field(min_length=1, max_length=MAX_ROWS)


def resolve_master_rows(db, tenant, owner, rows):
    masters = db.scalars(select(Master).where(
        Master.tenant == tenant, Master.kind.in_(("store", "product")), Master.active, Master.owner_scope == owner,
    ))
    lookup = {
        (record.kind, record.code): record
        for record in masters
    }
    owner_record = db.scalar(select(Master).where(
        Master.kind == "owner", Master.tenant == tenant, Master.code == owner, Master.active,
    ))
    for row in rows:
        store = lookup.get(("store", row["store_code"]))
        product = lookup.get(("product", row["product_code"]))
        municipality = store.attributes.get("municipality") if store else None
        if not isinstance(municipality, str) or not municipality:
            municipality = municipality_from_address(row["address"])
        row["address_key"] = address_key(row["address"], municipality)
        row["store_master_id"] = store.id if store else None
        row["product_master_id"] = product.id if product else None
        row["warnings"] = []
        if not store:
            row["warnings"].append("store_master_missing")
        if not product and owner != "sanyo":
            row["warnings"].append("product_master_missing")
        computed, warnings = shipment_units(
            row, product.attributes if product else {}, owner_record.attributes if owner_record else {},
        )
        row.update(computed)
        row["warnings"].extend(warnings)


def register_imports(app, database, tenant_access, development):
    DB = Annotated[object, Depends(database)]
    Scope = Annotated[Membership, Depends(tenant_access)]

    def require_intake(scope):
        if not development or not permits(scope.role, "import_shipments") or scope.tenant != "dev-food":
            raise HTTPException(403, "intake_policy_pending")

    def prepare(db, scope, file, owner, selected_date):
        require_intake(scope)
        filename = Path((file.filename or "").replace("\\", "/")).name
        if not filename or len(filename) > 255:
            raise HTTPException(422, "invalid_filename")
        if owner and owner not in OWNERS:
            raise HTTPException(422, "unknown_owner")
        content = file.file.read(MAX_BYTES + 1)
        if len(content) > MAX_BYTES:
            raise HTTPException(413, "file_too_large")
        try:
            raw, encoding = read_rows(filename, content)
        except (ValueError, BadZipFile, OSError, KeyError, InvalidFileException, XLRDError, csv.Error, ParseError) as exc:
            raise HTTPException(422, "unreadable_shipment_file") from exc
        if not owner:
            matches = [key for key, (name, *_) in OWNERS.items()
                       if name in filename or key in filename.lower()]
            if len(matches) == 1:
                owner = matches[0]
            elif not matches and raw and len(raw[0]) >= 41 and (
                str(raw[0][12]).strip() == "倉庫取引区分" and str(raw[0][40]).strip() == "物流コード"
            ):
                owner = "otsuka"
            else:
                raise HTTPException(422, "explicit_owner_required")
        rows, errors = parse_rows(owner, raw, selected_date.isoformat())
        resolve_master_rows(db, scope.tenant, owner, rows)
        fingerprint = hashlib.sha256(content).hexdigest()
        return owner, filename, fingerprint, encoding, rows, errors

    @app.post("/api/imports/preview")
    def preview(file: UploadFile, db: DB, scope: Scope, selected_date: Annotated[date, Form()],
                owner: Annotated[str, Form()] = ""):
        owner, filename, _, encoding, rows, errors = prepare(db, scope, file, owner, selected_date)
        return {"owner": owner, "filename": filename, "encoding": encoding, "rows": rows, "errors": errors}

    @app.post("/api/imports", status_code=201)
    def commit(file: UploadFile, db: DB, scope: Scope, selected_date: Annotated[date, Form()],
               owner: Annotated[str, Form()] = "", append: Annotated[bool, Form()] = False,
               excluded_rows: Annotated[str, Form(max_length=60000)] = "[]"):
        require_intake(scope)
        db.scalar(select(Tenant).where(Tenant.code == scope.tenant).with_for_update())
        owner, filename, digest, _, rows, errors = prepare(db, scope, file, owner, selected_date)
        try:
            excluded = json.loads(excluded_rows)
            if not isinstance(excluded, list) or len(excluded) > MAX_ROWS or any(
                type(number) is not int or not 1 <= number <= MAX_ROWS for number in excluded
            ):
                raise ValueError
            excluded = set(excluded)
            if not excluded <= {row["row"] for row in [*rows, *errors]}:
                raise ValueError
        except ValueError as exc:
            raise HTTPException(422, "invalid_import_rows") from exc
        if excluded:
            rows = [row for row in rows if row["row"] not in excluded]
            errors = [error for error in errors if error["row"] not in excluded]
            digest = hashlib.sha256(json.dumps([digest, sorted(excluded)]).encode()).hexdigest()
        if errors or not rows:
            raise HTTPException(422, "invalid_import_rows")
        batches = list(db.scalars(select(ImportBatch).where(
            ImportBatch.tenant == scope.tenant, ImportBatch.owner == owner,
        )))
        target_dates = {row["date"] for row in rows}
        if db.scalar(select(DispatchDraft.day).where(
            DispatchDraft.tenant == scope.tenant, DispatchDraft.day.in_(target_dates), DispatchDraft.confirmed,
        )):
            raise HTTPException(409, "shipment_confirmed")
        previous = [row for batch in batches for row in batch.rows if row["date"] in target_dates]
        if previous and not append:
            raise HTTPException(409, "append_confirmation_required")
        # A fingerprint identifies an import occurrence, including intentional repeats.
        batch_fingerprint = hashlib.sha256(f"{digest}:{uuid4().hex}".encode()).hexdigest()
        batch = ImportBatch(
            tenant=scope.tenant, owner=owner, fingerprint=batch_fingerprint, filename=filename, rows=rows,
        )
        db.add(batch)
        try:
            for day in sorted(target_dates):
                draft = db.scalar(select(DispatchDraft).where(
                    DispatchDraft.tenant == scope.tenant, DispatchDraft.day == day,
                ).with_for_update())
                if draft:
                    draft.revision += 1
                    if draft.solver_result:
                        draft.solver_result = {**draft.solver_result, "stale": True}
            db.flush()
            result = {"id": batch.id, "owner": owner, "filename": filename, "count": len(rows)}
            db.add(Audit(
                tenant=scope.tenant, actor=scope.username, operation="import",
                target=f"batch:{batch.id}", before=None, after=result,
            ))
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise HTTPException(409, "import_conflict") from exc
        return result

    @app.get("/api/imports")
    def history(db: DB, scope: Scope, day: date | None = None):
        if day is not None:
            selected = day.isoformat()
            batches = db.scalars(select(ImportBatch).where(ImportBatch.tenant == scope.tenant)
                                 .order_by(ImportBatch.id.desc()))
            result = []
            for batch in batches:
                count = sum(row["date"] == selected for row in batch.rows)
                if count:
                    result.append({"id": batch.id, "owner": batch.owner, "filename": batch.filename, "count": count})
                if len(result) == 50:
                    break
            return result
        batches = db.scalars(select(ImportBatch).where(ImportBatch.tenant == scope.tenant)
                             .order_by(ImportBatch.id.desc()).limit(50))
        return [{"id": b.id, "owner": b.owner, "filename": b.filename, "count": len(b.rows)}
                for b in batches]

    @app.get("/api/imports/{batch_id}")
    def batch_details(batch_id: int, db: DB, scope: Scope, day: date | None = None):
        require_intake(scope)
        batch = db.scalar(select(ImportBatch).where(ImportBatch.id == batch_id, ImportBatch.tenant == scope.tenant))
        if not batch:
            raise HTTPException(404, "import_batch_missing")
        rows = batch.rows if day is None else [row for row in batch.rows if row["date"] == day.isoformat()]
        return {"id": batch.id, "filename": batch.filename, "rows": rows}

    @app.post("/api/imports/{batch_id}/remove")
    def remove_rows(batch_id: int, body: RemoveImportRows, db: DB, scope: Scope):
        require_intake(scope)
        db.scalar(select(Tenant).where(Tenant.code == scope.tenant).with_for_update())
        batch = db.scalar(select(ImportBatch).where(ImportBatch.id == batch_id, ImportBatch.tenant == scope.tenant)
                          .with_for_update())
        if not batch:
            raise HTTPException(404, "import_batch_missing")
        numbers = set(body.rows)
        removed = [row for row in batch.rows if row["row"] in numbers]
        if len(removed) != len(numbers):
            raise HTTPException(409, "import_rows_changed")
        days = sorted({row["date"] for row in removed})
        keys = {f"{batch.id}:{row['row']}" for row in removed}
        drafts = list(db.scalars(select(DispatchDraft).where(
            DispatchDraft.tenant == scope.tenant, DispatchDraft.day.in_(days),
        ).order_by(DispatchDraft.day).with_for_update()))
        if any(draft.confirmed for draft in drafts) or any(
            line["key"] in keys for day in days
            for event in active_confirmations(db, scope.tenant, day) for line in event.actuals
        ):
            raise HTTPException(409, "shipment_confirmed")
        booking = db.scalar(select(OperationsEntry.id).where(
            OperationsEntry.tenant == scope.tenant, OperationsEntry.kind == "booking",
            OperationsEntry.day.in_(days), OperationsEntry.data["shipment_key"].as_string().in_(keys),
            OperationsEntry.data["status"].as_string() != "cancelled",
        ).limit(1))
        if booking is not None:
            raise HTTPException(409, "import_rows_have_booking")
        for draft in drafts:
            draft.assignments = {key: value for key, value in draft.assignments.items() if key not in keys}
            draft.manual_orders = {vehicle: keep for vehicle, order in draft.manual_orders.items()
                                   if (keep := [key for key in order if key not in keys])}
            if draft.solver_result:
                result = {**draft.solver_result, "stale": True}
                result["routes"] = [{**route, "stops": keep} for route in result.get("routes", [])
                                    if (keep := [stop for stop in route["stops"] if stop["key"] not in keys])]
                result["unassigned"] = [key for key in result.get("unassigned", []) if key not in keys]
                for field in ("points", "warnings", "external_assignments"):
                    result[field] = [item for item in result.get(field, []) if item["key"] not in keys]
                draft.solver_result = result
            draft.revision += 1
        remaining = [row for row in batch.rows if row["row"] not in numbers]
        db.add(Audit(tenant=scope.tenant, actor=scope.username, operation="import_remove",
                     target=f"batch:{batch_id}", before={"filename": batch.filename, "rows": removed},
                     after={"count": len(remaining)}))
        if remaining:
            batch.rows = remaining
            batch.fingerprint = hashlib.sha256(json.dumps([batch.fingerprint, sorted(numbers)]).encode()).hexdigest()
        else:
            db.delete(batch)
        db.commit()
        return {"removed": len(removed), "remaining": len(remaining)}
