from fastapi import HTTPException
from sqlalchemy import select

from app.infrastructure.db import Master, StockReceipt, Tenant


LEVELS = ("floor", "area", "aisle", "column", "rack", "tier")
KINDS = ("warehouse", "warehouse-group", "warehouse-location")


def warehouse_nodes(db, tenant):
    return list(db.scalars(select(Master).where(Master.tenant == tenant, Master.kind.in_(KINDS))
                           .order_by(Master.code, Master.id)))


def integer_id(value):
    return value if type(value) is int and value > 0 else None


def parent_id(record):
    if record.kind == "warehouse":
        return None
    return integer_id(record.attributes.get("parent_id", record.attributes.get("warehouse_id")))


def validate_warehouse_master(db, tenant, kind, values, record=None):
    if kind not in KINDS:
        return
    db.scalar(select(Tenant).where(Tenant.code == tenant).with_for_update())
    nodes = {item.id: item for item in warehouse_nodes(db, tenant)}
    attributes = values["attributes"]
    children = [node for node in nodes.values() if record and parent_id(node) == record.id]
    if not values["active"] and any(node.active for node in children):
        raise HTTPException(409, "warehouse_active_children")
    if kind == "warehouse":
        return
    root = nodes.get(integer_id(attributes.get("warehouse_id")))
    parent = nodes.get(integer_id(attributes.get("parent_id", attributes.get("warehouse_id"))))
    if not root or root.kind != "warehouse" or not parent or parent.kind == "warehouse-location" or (
        record and record.id == parent.id
    ):
        raise HTTPException(422, "warehouse_invalid_parent")
    if values["active"] and (not parent.active or not root.active):
        raise HTTPException(422, "warehouse_invalid_parent")
    if parent.kind == "warehouse" and parent.id != root.id or (
        parent.kind == "warehouse-group" and parent.attributes.get("warehouse_id") != root.id
    ):
        raise HTTPException(422, "warehouse_invalid_parent")
    if kind == "warehouse-group":
        level = attributes.get("level")
        if level not in LEVELS or (parent.kind == "warehouse-group" and (
            parent.attributes.get("level") not in LEVELS or LEVELS.index(parent.attributes["level"]) >= LEVELS.index(level)
        )):
            raise HTTPException(422, "warehouse_invalid_level")
        if any(node.kind == "warehouse-group" and LEVELS.index(node.attributes["level"]) <= LEVELS.index(level)
               for node in children):
            raise HTTPException(409, "warehouse_invalid_level")
    if record and root.id != record.attributes.get("warehouse_id"):
        if children or db.scalar(select(StockReceipt.id).where(
            StockReceipt.tenant == tenant, StockReceipt.location_id == record.id
        ).limit(1)):
            raise HTTPException(409, "warehouse_location_in_use")


def hierarchy(db, tenant):
    records = warehouse_nodes(db, tenant)
    nodes = {record.id: {"id": record.id, "code": record.code, "name": record.name, "kind": record.kind,
                        "level": record.attributes.get("level"), "active": record.active,
                        "attributes": record.attributes, "children": []} for record in records}
    roots = []
    for record in records:
        parent = nodes.get(parent_id(record))
        if parent and record.kind != "warehouse" and (
            parent["kind"] == "warehouse" or (parent["kind"] == "warehouse-group" and parent["level"] in LEVELS
                and (record.kind == "warehouse-location" or record.attributes.get("level") in LEVELS
                     and LEVELS.index(parent["level"]) < LEVELS.index(record.attributes["level"])))
        ):
            parent["children"].append(nodes[record.id])
        else:
            roots.append(nodes[record.id])
    return roots
