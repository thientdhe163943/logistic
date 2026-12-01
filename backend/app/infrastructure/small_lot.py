from sqlalchemy import select

from app.infrastructure.db import Master, Tenant


def load_small_lot(db, tenant):
    return list(db.scalars(select(Master).where(
        Master.tenant == tenant, Master.active, Master.kind.in_(("store", "tariff", "business-config")),
    )))


def overlapping_rate_candidates(db, tenant, values, record):
    db.scalar(select(Tenant).where(Tenant.code == tenant).with_for_update())
    return db.scalars(select(Master).where(
        Master.tenant == tenant, Master.kind == "tariff", Master.active, Master.code.startswith("small-lot"),
        Master.owner_scope == values["owner_scope"], Master.id != (record.id if record else 0),
    ))
