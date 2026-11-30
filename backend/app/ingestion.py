import csv
import hashlib
import json
from datetime import date
from pathlib import Path
from typing import Annotated
from zipfile import BadZipFile
from xml.etree.ElementTree import ParseError

from fastapi import Depends, Form, HTTPException, UploadFile
from openpyxl.utils.exceptions import InvalidFileException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from xlrd.biffh import XLRDError

from app.permissions import permits
from app.db import Audit, DispatchDraft, ImportBatch, Master, Membership, Tenant
from app.domain.address_key import address_key, municipality_from_address
from app.domain.owner_import import OWNERS, parse_rows, read_rows
from app.domain.shipment_units import shipment_units

MAX_BYTES = 5 * 1024 * 1024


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


def raw_key(row):
    derived = {
        "row", "warnings", "address_key", "store_master_id", "product_master_id",
        "saisu", "computed_kanzan", "computed_weight", "lot_expiry",
    }
    return json.dumps({key: value for key, value in row.items() if key not in derived}, sort_keys=True)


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
               owner: Annotated[str, Form()] = "", append: Annotated[bool, Form()] = False):
        require_intake(scope)
        db.scalar(select(Tenant).where(Tenant.code == scope.tenant).with_for_update())
        owner, filename, digest, _, rows, errors = prepare(db, scope, file, owner, selected_date)
        if errors or not rows:
            raise HTTPException(422, "invalid_import_rows")
        batches = list(db.scalars(select(ImportBatch).where(
            ImportBatch.tenant == scope.tenant, ImportBatch.owner == owner,
        )))
        if any(batch.fingerprint == digest for batch in batches):
            raise HTTPException(409, "file_already_imported")
        target_dates = {row["date"] for row in rows}
        if db.scalar(select(DispatchDraft.day).where(
            DispatchDraft.tenant == scope.tenant, DispatchDraft.day.in_(target_dates), DispatchDraft.confirmed,
        )):
            raise HTTPException(409, "shipment_confirmed")
        previous = [row for batch in batches for row in batch.rows if row["date"] in target_dates]
        if previous and not append:
            raise HTTPException(409, "append_confirmation_required")
        seen = {raw_key(row) for row in previous}
        additions = []
        for row in rows:
            key = raw_key(row)
            if key not in seen:
                seen.add(key)
                additions.append(row)
        if not additions:
            raise HTTPException(409, "all_rows_already_imported")
        batch = ImportBatch(
            tenant=scope.tenant, owner=owner, fingerprint=digest, filename=filename, rows=additions,
        )
        db.add(batch)
        try:
            for day in sorted({row["date"] for row in additions}):
                draft = db.scalar(select(DispatchDraft).where(
                    DispatchDraft.tenant == scope.tenant, DispatchDraft.day == day,
                ).with_for_update())
                if draft:
                    draft.revision += 1
                    if draft.solver_result:
                        draft.solver_result = {**draft.solver_result, "stale": True}
            db.flush()
            result = {"id": batch.id, "owner": owner, "filename": filename, "count": len(additions)}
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
    def history(db: DB, scope: Scope):
        batches = db.scalars(select(ImportBatch).where(ImportBatch.tenant == scope.tenant)
                             .order_by(ImportBatch.id.desc()).limit(50))
        return [{"id": b.id, "owner": b.owner, "filename": b.filename, "count": len(b.rows)}
                for b in batches]
