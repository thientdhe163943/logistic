import os
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import JSON, Boolean, ForeignKey, Index, Numeric, String, UniqueConstraint, create_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker


def timestamp():
    return int(datetime.now(timezone.utc).timestamp())


def database_url():
    url = os.environ["DATABASE_URL"]
    scheme, separator, address = url.partition("://")
    if separator and scheme in {"postgres", "postgresql"}:
        return "postgresql+psycopg://" + address
    return url


class Base(DeclarativeBase):
    pass


class Tenant(Base):
    __tablename__ = "tenants"
    code: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))


class User(Base):
    __tablename__ = "users"
    username: Mapped[str] = mapped_column(String(80), primary_key=True)
    password_hash: Mapped[str] = mapped_column(String(160))
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class Membership(Base):
    __tablename__ = "memberships"
    username: Mapped[str] = mapped_column(ForeignKey("users.username"), primary_key=True)
    tenant: Mapped[str] = mapped_column(ForeignKey("tenants.code"), primary_key=True)
    role: Mapped[str] = mapped_column(String(24))


class LoginSession(Base):
    __tablename__ = "login_sessions"
    digest: Mapped[str] = mapped_column(String(64), primary_key=True)
    username: Mapped[str] = mapped_column(ForeignKey("users.username"), index=True)
    expires: Mapped[int] = mapped_column(index=True)


class Master(Base):
    __tablename__ = "masters"
    __table_args__ = (UniqueConstraint("tenant", "kind", "owner_scope", "code", name="uq_master_scoped_code"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    tenant: Mapped[str] = mapped_column(ForeignKey("tenants.code"))
    kind: Mapped[str] = mapped_column(String(40))
    owner_scope: Mapped[str] = mapped_column(String(80), default="")
    code: Mapped[str] = mapped_column(String(80))
    name: Mapped[str] = mapped_column(String(160))
    attributes: Mapped[dict] = mapped_column(JSON)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    revision: Mapped[int] = mapped_column(default=1)
    __mapper_args__ = {"version_id_col": revision}


class Audit(Base):
    __tablename__ = "audit_events"
    id: Mapped[int] = mapped_column(primary_key=True)
    tenant: Mapped[str] = mapped_column(ForeignKey("tenants.code"), index=True)
    actor: Mapped[str] = mapped_column(String(80))
    operation: Mapped[str] = mapped_column(String(40))
    target: Mapped[str] = mapped_column(String(160))
    before: Mapped[dict | None] = mapped_column(JSON)
    after: Mapped[dict | None] = mapped_column(JSON)
    at: Mapped[int] = mapped_column(default=timestamp)


class ImportBatch(Base):
    __tablename__ = "import_batches"
    __table_args__ = (UniqueConstraint("tenant", "owner", "fingerprint"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    tenant: Mapped[str] = mapped_column(ForeignKey("tenants.code"))
    owner: Mapped[str] = mapped_column(String(20))
    fingerprint: Mapped[str] = mapped_column(String(64))
    filename: Mapped[str] = mapped_column(String(255))
    rows: Mapped[list] = mapped_column(JSON)
    created_at: Mapped[int] = mapped_column(default=timestamp)


class DispatchDraft(Base):
    __tablename__ = "dispatch_drafts"
    tenant: Mapped[str] = mapped_column(ForeignKey("tenants.code"), primary_key=True)
    day: Mapped[str] = mapped_column(String(10), primary_key=True)
    assignments: Mapped[dict] = mapped_column(JSON)
    manual_orders: Mapped[dict[str, list[str]]] = mapped_column(JSON, default=dict, server_default="{}")
    solver_result: Mapped[dict | None] = mapped_column(JSON)
    confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    revision: Mapped[int] = mapped_column(default=1)
    __mapper_args__ = {"version_id_col": revision}


class OperationsEntry(Base):
    __tablename__ = "operations_entries"
    __table_args__ = (
        UniqueConstraint("tenant", "kind", "record_key", name="uq_operations_entry"),
        Index("ix_operations_kind_day", "kind", "day"),
        Index("ix_operations_scope_day", "tenant", "kind", "day"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    tenant: Mapped[str] = mapped_column(ForeignKey("tenants.code"))
    kind: Mapped[str] = mapped_column(String(12))
    record_key: Mapped[str] = mapped_column(String(80))
    day: Mapped[str] = mapped_column(String(10))
    data: Mapped[dict] = mapped_column(JSON)
    actor: Mapped[str] = mapped_column(String(80))
    updated_at: Mapped[int] = mapped_column(default=timestamp)
    revision: Mapped[int] = mapped_column(default=1)
    __mapper_args__ = {"version_id_col": revision}


class ResourceGrant(Base):
    __tablename__ = "resource_grants"
    __table_args__ = (Index("ix_resource_grants_tenant", "tenant"),)
    resource_id: Mapped[int] = mapped_column(ForeignKey("masters.id"), primary_key=True)
    tenant: Mapped[str] = mapped_column(ForeignKey("tenants.code"), primary_key=True)
    permission: Mapped[str] = mapped_column(String(8))
    actor: Mapped[str] = mapped_column(String(80))
    updated_at: Mapped[int] = mapped_column(default=timestamp)


class StockReceipt(Base):
    __tablename__ = "stock_receipts"
    __table_args__ = (UniqueConstraint("tenant", "reference", name="uq_stock_receipt_reference"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    tenant: Mapped[str] = mapped_column(ForeignKey("tenants.code"), index=True)
    reference: Mapped[str] = mapped_column(String(80))
    product_id: Mapped[int] = mapped_column(ForeignKey("masters.id"))
    location_id: Mapped[int] = mapped_column(ForeignKey("masters.id"))
    warehouse_id: Mapped[int] = mapped_column(ForeignKey("masters.id"))
    owner: Mapped[str] = mapped_column(String(80))
    lot: Mapped[str] = mapped_column(String(100))
    expires_on: Mapped[str | None] = mapped_column(String(10))
    received_on: Mapped[str] = mapped_column(String(10))
    quantity: Mapped[Decimal] = mapped_column(Numeric(18, 3))


class ShipmentEvent(Base):
    __tablename__ = "shipment_events"
    __table_args__ = (UniqueConstraint("tenant", "day", "source_revision", name="uq_shipment_event_revision"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    tenant: Mapped[str] = mapped_column(ForeignKey("tenants.code"))
    day: Mapped[str] = mapped_column(String(10))
    source_revision: Mapped[int]
    kind: Mapped[str] = mapped_column(String(12))
    reverses_id: Mapped[int | None] = mapped_column(ForeignKey("shipment_events.id"), unique=True)
    actor: Mapped[str] = mapped_column(String(80))
    created_at: Mapped[int] = mapped_column(default=timestamp)
    actuals: Mapped[list] = mapped_column(JSON)


class StockMovement(Base):
    __tablename__ = "stock_movements"
    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("shipment_events.id"), index=True)
    receipt_id: Mapped[int] = mapped_column(ForeignKey("stock_receipts.id"), index=True)
    shipment_key: Mapped[str] = mapped_column(String(48))
    delta: Mapped[Decimal] = mapped_column(Numeric(18, 3))
    reverses_id: Mapped[int | None] = mapped_column(ForeignKey("stock_movements.id"), unique=True)


def sessions(url):
    return sessionmaker(create_engine(url, pool_pre_ping=True), expire_on_commit=False)
