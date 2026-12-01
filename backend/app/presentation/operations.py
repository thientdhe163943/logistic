import csv
import io
from datetime import date
from typing import Annotated, Literal

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select

from app.permissions import permits
from app.infrastructure.db import Audit, DispatchDraft, Master, Membership, OperationsEntry, Tenant, timestamp
from app.presentation.dispatch import draft_shipments
from app.presentation.shared_resources import lock_resources, schedule_conflict, usable


Minute = Annotated[int, Field(ge=0, le=1440)]
Kind = Literal["schedules", "bookings"]


class Window(BaseModel):
    start: Minute
    end: Minute


class Entry(BaseModel):
    day: date
    window: Window | None = None
    notes: str = Field(default="", max_length=500)
    revision: int | None = Field(default=None, ge=1)


class Schedule(Entry):
    driver_id: int = Field(gt=0)
    vehicle_id: int | None = Field(default=None, gt=0)
    status: Literal["available", "unavailable", "assigned", "day_off", "leave"]
    breaks: list[Window] = Field(default_factory=list, max_length=12)


class Booking(Entry):
    destination_id: int = Field(gt=0)
    reference: str = Field(min_length=1, max_length=80)
    shipment_key: str | None = Field(default=None, pattern=r"^[0-9]+:[0-9]+$")
    status: Literal["reserved", "cancelled"] = "reserved"


class BookingCsvColumns(BaseModel):
    destination_id: str
    day: str
    reference: str
    start: str
    end: str
    shipment_key: str | None = None


class BookingCsv(BaseModel):
    content: str = Field(min_length=1, max_length=250_000)
    columns: BookingCsvColumns
    delimiter: Literal[",", ";", "\t"] = ","


def csv_minutes(value):
    hour, minute = value.split(":")
    if len(hour) != 2 or len(minute) != 2 or not hour.isascii() or not minute.isascii():
        raise ValueError
    if not hour.isdecimal() or not minute.isdecimal() or int(minute) >= 60:
        raise ValueError
    return int(hour) * 60 + int(minute)


def overlaps(left, right):
    return left and right and left["start"] < right["end"] and right["start"] < left["end"]


def booking_warnings(data, destination, others):
    if data["status"] != "reserved":
        return []
    warnings = []
    if any(other["day"] == data["day"] and other["status"] == "reserved"
           and other["destination_id"] == data["destination_id"] and overlaps(data["window"], other["window"])
           for other in others):
        warnings.append("operations_booking_overlap")
    limits = destination.attributes if destination else {}
    start, end = limits.get("ws"), limits.get("we")
    if (type(start) is int and data["window"]["start"] < start
            or type(end) is int and data["window"]["end"] > end):
        warnings.append("operations_booking_window")
    return warnings


def view(row):
    data = row.data
    result = {"id": row.id, **data, "revision": row.revision, "actor": row.actor, "updated_at": row.updated_at}
    if row.kind == "schedules":
        window = data["window"]
        binding = window["end"] - window["start"] if window else 0
        rests = sum(item["end"] - item["start"] for item in data["breaks"])
        result["summary"] = {"binding_minutes": binding, "break_minutes": rests, "work_minutes": binding - rests,
                             "source": "planned_manual"}
    return result


def register_operations(app, database, tenant_access, development):
    DB = Annotated[object, Depends(database)]
    Scope = Annotated[Membership, Depends(tenant_access)]

    def scoped(scope, kind):
        return select(OperationsEntry).where(OperationsEntry.tenant == scope.tenant, OperationsEntry.kind == kind)

    def read(scope, db, kind, entry_id):
        record = db.scalar(scoped(scope, kind).where(OperationsEntry.id == entry_id))
        if not record:
            raise HTTPException(404, "operations_entry_missing")
        return record

    def master(db, tenant, kind, key):
        return db.scalar(select(Master).where(Master.tenant == tenant, Master.kind == kind,
                                             Master.id == key, Master.active))

    def save(kind, payload, scope, db, entry_id=None, *, commit=True):
        if not development or not permits(scope.role, "operations_write"):
            raise HTTPException(403, "operations_write_denied")
        try:
            form = (Schedule if kind == "schedules" else Booking).model_validate(payload)
        except ValidationError as exc:
            raise HTTPException(422, "operations_invalid_fields") from exc
        data = form.model_dump(mode="json", exclude={"revision"})
        window = data["window"]
        if window and window["start"] >= window["end"]:
            raise HTTPException(422, "operations_invalid_window")
        db.scalar(select(Tenant).where(Tenant.code == scope.tenant).with_for_update())
        record = read(scope, db, kind, entry_id) if entry_id is not None else None
        if record and form.revision != record.revision:
            raise HTTPException(409, "stale_revision")
        day = data["day"]
        previous_day = record.day if record else day
        others = [row for row in db.scalars(scoped(scope, kind).where(OperationsEntry.day == day))
                  if row.id != entry_id]
        if isinstance(form, Schedule):
            ids = {form.driver_id}
            if form.vehicle_id:
                ids.add(form.vehicle_id)
            previous_ids = {record.data.get("driver_id"), record.data.get("vehicle_id")} - {None} if record else set()
            resources = lock_resources(db, ids | previous_ids)
            driver = resources.get(form.driver_id)
            if not usable(db, driver, scope.tenant, "driver", day) or (
                form.vehicle_id and not usable(db, resources.get(form.vehicle_id), scope.tenant, "vehicle", day)
            ):
                raise HTTPException(422, "operations_invalid_master")
            working = form.status in ("available", "assigned")
            if working != bool(window) or (form.status == "assigned" and not form.vehicle_id) or (
                not working and (form.breaks or form.vehicle_id)
            ):
                raise HTTPException(422, "operations_invalid_window")
            if driver.tenant != scope.tenant and not working:
                raise HTTPException(422, "operations_invalid_master")
            position = window["start"] if window else 0
            for rest in sorted(form.breaks, key=lambda item: item.start):
                if rest.start < position or rest.start >= rest.end or rest.end > window["end"]:
                    raise HTTPException(422, "operations_invalid_break")
                position = rest.end
            if any(row.data["driver_id"] == form.driver_id or (
                form.vehicle_id and row.data["vehicle_id"] == form.vehicle_id and overlaps(window, row.data["window"])
            ) for row in others):
                raise HTTPException(409, "operations_schedule_conflict")
            if schedule_conflict(db, scope.tenant, day, data, ids, resources):
                raise HTTPException(409, "shared_resource_conflict")
            key = f"{day}:{form.driver_id}"
        else:
            destination = master(db, scope.tenant, "store", form.destination_id)
            key = form.reference.strip().casefold()
            if not destination or not window or not key or len(key) > 80:
                raise HTTPException(422, "operations_invalid_booking")
            if form.shipment_key and not any(
                row["key"] == form.shipment_key and row["owner"] == destination.owner_scope
                and row["store_code"] == destination.code for row in draft_shipments(db, scope.tenant, day)
            ):
                raise HTTPException(422, "operations_invalid_shipment")
            if db.scalar(scoped(scope, kind).where(
                OperationsEntry.record_key == key, OperationsEntry.id != (entry_id or 0)
            )):
                raise HTTPException(409, "operations_booking_duplicate")
            data["owner"] = destination.owner_scope
            data["warnings"] = booking_warnings(data, destination, (row.data for row in others))
        before = view(record) if record else None
        if record is None:
            record = OperationsEntry(tenant=scope.tenant, kind=kind)
            db.add(record)
        else:
            record.revision += 1
        record.record_key, record.day, record.data = key, day, data
        record.actor, record.updated_at = scope.username, timestamp()
        db.flush()
        after = view(record)
        db.add(Audit(tenant=scope.tenant, actor=scope.username, operation=f"operations_{kind}",
                     target=str(record.id), before=before, after=after))
        if kind == "bookings":
            for changed_day in {day, previous_day}:
                draft = db.get(DispatchDraft, (scope.tenant, changed_day))
                if draft and not draft.confirmed and draft.solver_result and not draft.solver_result.get("stale"):
                    draft.solver_result = {**draft.solver_result, "stale": True}
        if commit:
            db.commit()
        return after

    @app.get("/api/operations/{kind}")
    def list_entries(kind: Kind, start: date, end: date, scope: Scope, db: DB):
        if not 0 <= (end - start).days <= 62:
            raise HTTPException(422, "operations_invalid_range")
        records = db.scalars(scoped(scope, kind).where(
            OperationsEntry.day.between(start.isoformat(), end.isoformat())
        ).order_by(OperationsEntry.day, OperationsEntry.id))
        results = [view(row) for row in records]
        if kind == "bookings":
            destinations = {row.id: row for row in db.scalars(select(Master).where(
                Master.tenant == scope.tenant, Master.kind == "store",
                Master.id.in_({row["destination_id"] for row in results}),
            ))}
            for row in results:
                row["warnings"] = booking_warnings(row, destinations.get(row["destination_id"]),
                                                   (other for other in results if other["id"] != row["id"]))
                if not row["shipment_key"] or row["status"] == "cancelled":
                    continue
                draft = db.get(DispatchDraft, (scope.tenant, row["day"]))
                solution = (draft.solver_result or {}) if draft else {}
                if solution.get("stale"):
                    continue
                for route in solution.get("routes", []):
                    for stop in route["stops"]:
                        if stop["key"] == row["shipment_key"] and route["feasible"]:
                            row.update(vehicle_id=route["vehicle_id"], estimated_arrival=stop["arrival_minute"])
                            if stop["arrival_minute"] > row["window"]["end"]:
                                row["warnings"].append("operations_booking_late")
        return results

    @app.post("/api/operations/{kind}", status_code=201)
    def create_entry(kind: Kind, payload: dict, scope: Scope, db: DB):
        return save(kind, payload, scope, db)

    @app.post("/api/operations/bookings/import", status_code=201)
    def import_bookings(body: BookingCsv, scope: Scope, db: DB):
        if not development or not permits(scope.role, "operations_write"):
            raise HTTPException(403, "operations_write_denied")
        columns = body.columns.model_dump(exclude_none=True)
        reader = csv.DictReader(io.StringIO(body.content.removeprefix("\ufeff")), delimiter=body.delimiter, strict=True)
        imported = []
        try:
            headers = reader.fieldnames or []
            if (len(set(columns.values())) != len(columns) or len(set(headers)) != len(headers)
                    or any(not header or header not in headers for header in columns.values())):
                raise HTTPException(422, "operations_booking_csv_columns")
            for row in reader:
                if len(imported) >= 250 or None in row or None in row.values():
                    raise HTTPException(422, "operations_booking_csv_row")
                data = {field: row[header].strip() for field, header in columns.items()}
                data["window"] = {"start": csv_minutes(data.pop("start")), "end": csv_minutes(data.pop("end"))}
                data["shipment_key"] = data.get("shipment_key") or None
                imported.append(save("bookings", data, scope, db, commit=False))
            if not imported:
                raise HTTPException(422, "operations_booking_csv_empty")
        except (ValueError, csv.Error) as exc:
            db.rollback()
            raise HTTPException(422, {"code": "operations_booking_csv_row", "line": reader.line_num}) from exc
        except HTTPException as exc:
            db.rollback()
            raise HTTPException(exc.status_code, {"code": exc.detail, "line": reader.line_num}) from exc
        db.commit()
        return {"imported": imported}

    @app.put("/api/operations/{kind}/{entry_id}")
    def update_entry(kind: Kind, entry_id: int, payload: dict, scope: Scope, db: DB):
        return save(kind, payload, scope, db, entry_id)

    @app.get("/api/operations/{kind}/{entry_id}")
    def entry_detail(kind: Kind, entry_id: int, scope: Scope, db: DB):
        return view(read(scope, db, kind, entry_id))

    @app.get("/api/operations/{kind}/{entry_id}/history")
    def history(kind: Kind, entry_id: int, scope: Scope, db: DB):
        read(scope, db, kind, entry_id)
        return [row.after for row in db.scalars(select(Audit).where(
            Audit.tenant == scope.tenant, Audit.operation == f"operations_{kind}", Audit.target == str(entry_id)
        ).order_by(Audit.id))]
