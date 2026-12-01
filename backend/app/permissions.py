ROLE_PERMISSIONS = {
    "dispatcher": frozenset({"dispatch_plan", "import_shipments", "operations_write", "shipment_confirm", "picking_read"}),
    "office": frozenset({"stock_receive", "warehouse_documents", "picking_read", "incidents_write", "billing_read"}),
}


def permits(role: str, permission: str) -> bool:
    return role == "admin" or permission in ROLE_PERMISSIONS.get(role, ())
