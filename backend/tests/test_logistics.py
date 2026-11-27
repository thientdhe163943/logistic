import csv
import io
from decimal import Decimal

import openpyxl
import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import event, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db import LoginSession, Membership, ShipmentEvent, StockMovement, User, sessions
from app.domain.owner_import import parse_rows, read_rows
from app.domain.shipment_units import shipment_units
from app.main import create_app
from app.security import hash_password
from app.seed import seed

PASSWORD = "local-test-password"
HEADERS = {"X-Tenant": "dev-food"}


@pytest.fixture
def client(tmp_path, monkeypatch):
    url = f"sqlite:///{tmp_path / 'integration.db'}"
    monkeypatch.setenv("DATABASE_URL", url)
    command.upgrade(Config("backend/alembic.ini"), "head")
    factory = sessions(url)
    with factory() as db:
        seed(db, PASSWORD)
        db.add(User(username="viewer", password_hash=hash_password(PASSWORD)))
        db.flush()
        db.add(Membership(username="viewer", tenant="dev-food", role="viewer"))
        db.commit()
    with TestClient(create_app(url, development=True), base_url="https://testserver") as browser:
        yield browser, factory


def login(browser, user="dev-admin"):
    return browser.post("/api/session", json={"username": user, "password": PASSWORD})


def test_driver_schedules_and_bookings(client):
    browser, _ = client
    day = "2050-04-01"
    base = "/api/operations"
    query = f"?start={day}&end={day}"
    assert browser.get(f"{base}/schedules{query}", headers=HEADERS).status_code == 401
    assert login(browser).status_code == 204

    def add_master(kind, code, attributes=None):
        response = browser.post(f"/api/masters/{kind}", headers=HEADERS,
                                json={"code": code, "name": code, "attributes": attributes or {}})
        assert response.status_code == 201, response.text
        return response.json()["id"]

    driver = add_master("driver", "Driver-A")
    second = add_master("driver", "Driver-B")
    vehicle = add_master("vehicle", "Truck-A")
    store = add_master("store", "Destination", {"owner": "sanko"})
    schedule = {"driver_id": driver, "vehicle_id": vehicle, "day": day, "status": "assigned",
                "window": {"start": 480, "end": 1020}, "breaks": [{"start": 720, "end": 750}]}
    response = browser.post(f"{base}/schedules", headers=HEADERS, json=schedule)
    assert response.status_code == 201, response.text
    first = response.json()
    assert first["summary"]["work_minutes"] == 510
    conflict = browser.post(f"{base}/schedules", headers=HEADERS, json={**schedule, "driver_id": second})
    assert conflict.status_code == 409
    invalid = browser.post(f"{base}/schedules", headers=HEADERS, json={
        **schedule, "driver_id": second, "breaks": [{"start": 600, "end": 660}, {"start": 620, "end": 680}],
    })
    assert invalid.status_code == 422
    url = f"{base}/schedules/{first['id']}"
    day_off = {"driver_id": driver, "day": day, "status": "day_off", "revision": first["revision"]}
    assert browser.put(url, headers=HEADERS, json=day_off).json()["status"] == "day_off"
    assert browser.put(url, headers=HEADERS, json=day_off).status_code == 409
    assert len(browser.get(f"{url}/history", headers=HEADERS).json()) == 2

    booking = {"destination_id": store, "day": day, "reference": "Reserved-1", "window": schedule["window"]}
    response = browser.post(f"{base}/bookings", headers=HEADERS, json=booking)
    assert response.status_code == 201, response.text
    saved = response.json()
    assert saved["owner"] == "sanko"
    assert browser.post(f"{base}/bookings", headers=HEADERS,
                        json={**booking, "reference": "reserved-1"}).status_code == 409
    assert browser.post(f"{base}/bookings", headers=HEADERS,
                        json={**booking, "reference": "Reserved-2", "shipment_key": "1:99"}).status_code == 422
    assert browser.post(f"{base}/bookings", headers=HEADERS,
                        json={**booking, "reference": "Reserved-2"}).status_code == 201
    assert all(row["warnings"] == ["operations_booking_overlap"]
               for row in browser.get(f"{base}/bookings{query}", headers=HEADERS).json())
    url = f"{base}/bookings/{saved['id']}"
    assert browser.put(url, headers=HEADERS,
                       json={**booking, "status": "cancelled", "revision": saved["revision"]}).status_code == 200
    assert all(not row["warnings"] for row in browser.get(f"{base}/bookings{query}", headers=HEADERS).json())
    other = {"X-Tenant": "dev-pharma"}
    assert browser.get(f"{base}/bookings{query}", headers=other).json() == []
    assert browser.get(f"{url}/history", headers=other).status_code == 404
    assert browser.post(f"{base}/bookings", headers=other, json=booking).status_code == 422
    assert login(browser, "viewer").status_code == 204
    assert browser.get(f"{base}/bookings{query}", headers=HEADERS).status_code == 200
    assert browser.post(f"{base}/bookings", headers=HEADERS, json=booking).status_code == 403


def test_learning_review_is_scoped_and_reversed_evidence_expires(client):
    browser, factory = client
    assert login(browser).status_code == 204
    example = {"owner": "sanko", "store_code": "A", "store_name": "Destination",
               "driver": "Driver", "vehicle_id": 42}
    with factory() as db:
        for day in ("2050-01-02", "2050-01-03"):
            db.add(ShipmentEvent(tenant="dev-food", day=day, source_revision=1, kind="confirm",
                                 actor="dev-admin", actuals=[example, example]))
        db.commit()
    result = browser.get("/api/learning", headers=HEADERS).json()
    suggestion, = result["recommendations"]
    assert result["confirmation_count"] == suggestion["observations"] == 2
    assert suggestion["review"] is None
    path = f"/api/learning/recommendations/{suggestion['id']}/review"
    body = {"decision": "accepted", "reason": "Synthetic test"}
    assert browser.post(path, headers={"X-Tenant": "dev-pharma"}, json=body).status_code == 403
    assert browser.post(path, headers=HEADERS, json=body).status_code == 200
    assert browser.post(path, headers=HEADERS, json=body).status_code == 409
    assert browser.get("/api/learning", headers=HEADERS).json()["recommendations"][0]["review"]["decision"] == "accepted"
    with factory() as db:
        db.add(ShipmentEvent(tenant="dev-food", day="2050-01-03", source_revision=2, kind="undo",
                             actor="dev-admin", actuals=[], reverses_id=suggestion["evidence"][-1]["event_id"]))
        db.commit()
    assert browser.get("/api/learning", headers=HEADERS).json()["recommendations"] == []
    assert browser.post(path, headers=HEADERS, json=body).status_code == 404
    assert login(browser, "viewer").status_code == 204
    assert browser.get("/api/learning", headers=HEADERS).status_code == 403


def test_session_and_tenant(client):
    browser, factory = client
    assert browser.get("/api/health").json() == {"status": "ok"}
    assert browser.get("/api/me").status_code == 401
    result = login(browser)
    assert result.status_code == 204
    assert all(flag in result.headers["set-cookie"] for flag in ["HttpOnly", "Secure", "SameSite=strict"])
    assert {t["code"] for t in browser.get("/api/me").json()["tenants"]} == {"dev-food", "dev-pharma"}
    assert browser.get("/api/masters/product", headers={"X-Tenant": "forged"}).status_code == 403
    assert browser.delete("/api/session").status_code == 204
    assert browser.get("/api/me").status_code == 401
    assert login(browser).status_code == 204
    with factory() as db:
        db.scalar(select(LoginSession)).expires = 0
        db.commit()
    assert browser.get("/api/me").status_code == 401


def test_master_revision_and_isolation(client):
    browser, _ = client
    assert login(browser).status_code == 204
    path = "/api/masters/product"
    body = {"code": "0001", "name": "検証商品", "attributes": {"owner": "sanko"}}
    response = browser.post(path, headers=HEADERS, json=body)
    assert response.status_code == 201, response.text
    created = response.json()
    assert browser.post(path, headers=HEADERS, json=body).status_code == 409
    assert browser.get(path, headers={"X-Tenant": "dev-pharma"}).json()["items"] == []
    record_url = f"{path}/{created['id']}"
    update = {**body, "active": False, "revision": created["revision"]}
    assert browser.put(record_url, headers={"X-Tenant": "dev-pharma"}, json=update).status_code == 404
    assert browser.put(record_url, headers=HEADERS, json=update).json()["revision"] == 2
    assert browser.put(record_url, headers=HEADERS, json=update).status_code == 409
    assert len(browser.get("/api/audit", headers=HEADERS).json()) == 2
    assert browser.post(path, headers=HEADERS, json={**body, "attributes": {"owner": "ace"}}).status_code == 201
    assert len(browser.get(path, headers=HEADERS).json()["items"]) == 2
    assert login(browser, "viewer").status_code == 204
    assert browser.get(path, headers=HEADERS).status_code == 200
    assert browser.post(path, headers=HEADERS, json=body).status_code == 403


def row_at(columns, size=73):
    row = [""] * size
    for index, value in columns.items():
        row[index - 1] = value
    return row


@pytest.mark.parametrize(("owner", "headers", "values", "codes"), [
    ("sanko", 1, {8: "0012", 24: "00034", 26: "1"}, ("0012", "00034")),
    ("sanyo", 2, {4: "2026年11月9日", 6: "01", 11: "2", 13: "1.72"}, ("01", "(合計)")),
    ("ace", 1, {1: "売上", 6: "01", 34: "02", 39: "4"}, ("01", "02")),
    ("otsuka", 1, {8: "20261109", 13: "11", 28: "12", 41: "23", 48: "4", 52: "ラック千秋レトルト"},
     ("0000012", "00000023")),
])
def test_owner_column_mapping(owner, headers, values, codes):
    rows, errors = parse_rows(owner, [[]] * headers + [row_at(values)], "2026-11-09")
    assert not errors
    assert (rows[0]["store_code"], rows[0]["product_code"]) == codes
    assert rows[0]["date"] == "2026-11-09"


def test_import_preview_commit_repeat_and_address(client):
    browser, _ = client
    assert login(browser).status_code == 204
    store = {"code": "0012", "name": "検証店", "attributes": {"owner": "sanko", "municipality": "一宮市"}}
    assert browser.post("/api/masters/store", headers=HEADERS, json=store).status_code == 201
    data = {"selected_date": "2026-11-09"}

    def upload(path, quantity, filename="sanko.csv", append=False):
        document = io.StringIO()
        csv.writer(document).writerows([["header"], row_at({
            8: "0012", 9: "仮納品先", 24: "00034", 26: quantity, 62: "愛知県一宮市丹陽町", 64: "１２－３",
        })])
        return browser.post(path, headers=HEADERS, data={**data, "append": str(append).lower()},
                            files={"file": (filename, document.getvalue().encode("cp932"), "text/csv")})

    preview = upload("/api/imports/preview", "2")
    assert preview.status_code == 200, preview.text
    assert preview.json()["encoding"] == "cp932"
    assert preview.json()["rows"][0]["address_key"] == "一宮市|丹陽12-3"
    assert upload("/api/imports", "2").status_code == 201
    assert upload("/api/imports", "2").status_code == 409
    assert upload("/api/imports", "3", "sanko2.csv").json()["detail"] == "append_confirmation_required"
    assert upload("/api/imports", "3", "sanko2.csv", True).status_code == 201
    assert len(browser.get("/api/imports", headers=HEADERS).json()) == 2
    assert browser.get("/api/imports", headers={"X-Tenant": "dev-pharma"}).json() == []
    vehicle = browser.post("/api/masters/vehicle", headers=HEADERS,
                           json={"code": "DEV-01", "name": "検証車両"}).json()
    dispatch = "/api/dispatch/2026-11-09"
    initial = browser.get(dispatch, headers=HEADERS).json()
    assert len(initial["shipments"]) == 2
    move = {"shipment_id": initial["shipments"][0]["key"], "vehicle_id": vehicle["id"], "revision": 0}
    assert browser.put(dispatch, headers=HEADERS, json=move).json()["revision"] == 1
    assert browser.put(dispatch, headers=HEADERS, json=move).status_code == 409
    assert browser.get(dispatch, headers=HEADERS).json()["assignments"] == {move["shipment_id"]: vehicle["id"]}
    assert browser.get(dispatch, headers={"X-Tenant": "dev-pharma"}).json()["assignments"] == {}


def test_tsv_utf8_bom():
    assert read_rows("fixture.tsv", "コード\t数量\n001\t3".encode("utf-8-sig")) == (
        [["コード", "数量"], ["001", "3"]], "utf-8-sig",
    )


def test_dispatch_solver_preview_save_and_manual_override(client):
    browser, factory = client
    assert login(browser).status_code == 204
    records = [
        ("business-config", "dispatch", {"depotLat": 35, "depotLng": 136, "start": "07:00",
         "end": "16:00", "speed": 30, "road": 1.3, "svcBase": 5, "svcPer": 0}),
        ("vehicle", "TRUCK", {"cap_saisu": 100, "cap_kg": 1000, "tons": 2}),
        ("store", "STORE", {"owner": "sanko", "lat": 35.01, "lng": 136}),
        ("product", "ITEM", {"owner": "sanko", "saisu": 2, "unit_weight": 5}),
    ]
    for kind, code, attributes in records:
        response = browser.post(f"/api/masters/{kind}", headers=HEADERS,
                                json={"code": code, "name": code, "attributes": attributes})
        assert response.status_code == 201
    data = io.StringIO()
    csv.writer(data).writerows([["header"], row_at({8: "STORE", 9: "Destination", 24: "ITEM", 26: "2"})])
    imported = browser.post("/api/imports", headers=HEADERS, data={"selected_date": "2026-11-09"},
                            files={"file": ("sanko.csv", data.getvalue(), "text/csv")})
    assert imported.status_code == 201
    path = "/api/dispatch/2026-11-09"
    preview = browser.post(f"{path}/solve", headers=HEADERS, json={"revision": 0})
    assert preview.status_code == 200, preview.text
    stop = preview.json()["routes"][0]["stops"][0]
    assert stop["kind"] == "automatic"
    assert browser.get(path, headers=HEADERS).json()["assignments"] == {}
    assert browser.post(f"{path}/solve?save=true", headers=HEADERS, json={"revision": 0}).status_code == 200
    saved = browser.get(path, headers=HEADERS).json()
    shadow = browser.post(f"{path}/shadow", headers=HEADERS, json={"revision": saved["revision"]})
    assert shadow.status_code == 200, shadow.text
    comparison = shadow.json()
    assert comparison["baseline"] == comparison["assisted"]
    assert len(comparison["input_hash"]) == 64
    advanced = browser.post(f"{path}/shadow", headers=HEADERS, json={
        "revision": saved["revision"],
        "strategies": ["REGULAR_FIRST", "HOME_BOUND", "REGIONAL_OPTIMIZATION", "COMBINED_ADVANCED"],
    })
    assert advanced.status_code == 200, advanced.text
    result = advanced.json()
    assert len(result["advanced"]) == 4
    assert result["fleet"]["UNCLASSIFIED"]["used"] == 1
    for strategy in result["advanced"].values():
        assert strategy["metrics"] == comparison["baseline"]
        assert strategy["route_changes"] == []
    assert browser.get(path, headers=HEADERS).json() == saved
    assert browser.post(f"{path}/shadow", headers=HEADERS, json={"revision": 0}).status_code == 409
    assert browser.post(f"{path}/shadow", headers={"X-Tenant": "dev-pharma"},
                        json={"revision": saved["revision"]}).status_code == 403
    actuals = [{"owner": "sanko", "store_code": code, "sequence": order, "vehicle_id": 42}
               for order, code in enumerate(("STORE", "SECOND"), 1)]
    with factory() as db:
        for day in ("2026-11-06", "2026-11-07"):
            db.add(ShipmentEvent(tenant="dev-food", day=day, source_revision=1, kind="confirm",
                                 actor="dev-admin", actuals=actuals))
        db.commit()
    sequence, = [item for item in browser.get("/api/learning", headers=HEADERS).json()["recommendations"]
                 if item.get("kind") == "sequence"]
    review = f"/api/learning/recommendations/{sequence['id']}/review"
    assert browser.post(review, headers=HEADERS, json={"decision": "accepted"}).status_code == 200
    observed = browser.post(f"{path}/shadow", headers=HEADERS, json={"revision": saved["revision"]}).json()
    trace, = observed["trace"]
    assert trace["id"] == sequence["id"] and trace["reason"] == "not_adjacent"
    with factory() as db:
        db.add(ShipmentEvent(tenant="dev-food", day="2026-11-07", source_revision=2, kind="undo",
                             actor="dev-admin", actuals=[], reverses_id=sequence["evidence"][-1]["event_id"]))
        db.commit()
    expired = browser.post(f"{path}/shadow", headers=HEADERS, json={"revision": saved["revision"]}).json()
    assert expired["trace"] == []
    assert browser.get(path, headers=HEADERS).json() == saved
    assert saved["assignments"][stop["key"]] == preview.json()["routes"][0]["vehicle_id"]
    assert browser.post(f"{path}/solve?save=true", headers=HEADERS, json={"revision": 0}).status_code == 409
    assert browser.put(path, headers=HEADERS, json={
        "shipment_id": stop["key"], "vehicle_id": None, "revision": saved["revision"],
    }).status_code == 200
    changed = browser.get(path, headers=HEADERS).json()
    assert changed["assignments"] == {} and changed["solver_result"]["stale"]
    assert browser.post(f"{path}/solve", headers=HEADERS, json={
        "revision": changed["revision"],
    }).json()["unassigned"] == [stop["key"]]

    trunk = browser.post("/api/masters/trunk-rule", headers=HEADERS, json={
        "code": "TRUNK", "name": "TRUNK", "attributes": {"name": "Destination", "trunk": "External"},
    })
    assert trunk.status_code == 201
    # The prior explicit unassignment still takes precedence over the new trunk rule.
    preview = browser.post(f"{path}/solve", headers=HEADERS, json={"revision": changed["revision"]}).json()
    assert preview["external_assignments"] == []
    assert preview["unassigned"] == [stop["key"]]

    day = "2026-11-10"
    assert browser.post("/api/imports", headers=HEADERS, data={"selected_date": day},
                        files={"file": ("sanko.csv", data.getvalue().replace("Destination", "Destination 2"),
                                        "text/csv")}).status_code == 201
    trunk_path = f"/api/dispatch/{day}"
    result = browser.post(f"{trunk_path}/solve?save=true", headers=HEADERS, json={"revision": 0})
    assert result.status_code == 200, result.text
    external = result.json()["external_assignments"]
    assert [(row["kind"], row["target"]) for row in external] == [("trunk", "External")]
    assert result.json()["routes"] == [] and result.json()["unassigned"] == []
    assert browser.get(trunk_path, headers=HEADERS).json()["external_assignments"] == external


def test_manual_inbound_is_scoped_deduplicated_and_reported_by_day(client):
    browser, _ = client
    assert login(browser).status_code == 204

    def master(kind, code, attributes):
        response = browser.post(f"/api/masters/{kind}", headers=HEADERS,
                                json={"code": code, "name": code, "attributes": attributes})
        assert response.status_code == 201
        return response.json()["id"]

    warehouse = master("warehouse", "W", {})
    floor = master("warehouse-group", "2F", {"warehouse_id": warehouse, "level": "floor"})
    location = master("warehouse-location", "A01", {
        "warehouse_id": warehouse, "parent_id": floor, "stock_kind": "loose", "picking_sequence": 1,
        "storage_class": "C", "temperature_zone": "ambient",
    })
    assert browser.get("/api/warehouse/hierarchy", headers=HEADERS).json()[0]["children"][0]["children"][0]["id"] == location
    assert browser.get("/api/warehouse/hierarchy", headers={"X-Tenant": "dev-pharma"}).json() == []
    bad_parent = browser.post("/api/masters/warehouse-group", headers=HEADERS, json={
        "code": "BAD", "name": "Invalid parent", "attributes": {"warehouse_id": warehouse, "parent_id": location,
                                                                "level": "rack"},
    })
    assert bad_parent.status_code == 422
    product = master("product", "ITEM", {"owner": "sanko"})
    master("business-config", "storage-recommendations", {"policy": "development-unit-capacity-v1"})
    master("warehouse-location", "A02", {
        "warehouse_id": warehouse, "parent_id": floor, "capacity_units": 1, "storage_class": "A",
        "allowed_owner": "sanko", "allowed_product_id": product, "allowed_lot": "LOT",
        "temperature_zone": "ambient", "available": True,
    })
    sanyo = master("product", "OTHER", {"owner": "sanyo"})
    body = {"reference": "I1", "product_id": product, "location_id": location,
            "received_on": "2026-11-09", "lot": "LOT", "quantity": "10.125"}
    url = "/api/warehouse/receipts"
    assert browser.post(url, headers=HEADERS, json={**body, "product_id": sanyo}).status_code == 422
    assert browser.post(url, headers=HEADERS, json=body).status_code == 201
    assert browser.post(url, headers=HEADERS, json=body).status_code == 409
    assert browser.get("/api/warehouse?q=LOT", headers=HEADERS).json()["items"][0]["quantity"] == "10.125"
    assert len(browser.get(f"/api/warehouse?node_id={floor}", headers=HEADERS).json()["items"]) == 1
    assert browser.get(f"/api/warehouse?node_id={floor}", headers={"X-Tenant": "dev-pharma"}).status_code == 404
    assert browser.get("/api/warehouse", headers={"X-Tenant": "dev-pharma"}).json()["items"] == []
    current = browser.get("/api/warehouse/daily/2026-11-09", headers=HEADERS).json()[0]
    next_day = browser.get("/api/warehouse/daily/2026-11-10", headers=HEADERS).json()[0]
    assert Decimal(current["inbound"]) == Decimal(next_day["opening"]) == Decimal("10.125")

    data = io.StringIO()
    csv.writer(data).writerows([["header"], *[
        row_at({8: store, 9: store, 24: "ITEM", 26: "8"}) for store in ("STORE1", "STORE2")
    ]])
    assert browser.post("/api/imports", headers=HEADERS, data={"selected_date": body["received_on"]},
                        files={"file": ("sanko.csv", data.getvalue(), "text/csv")}).status_code == 201
    vehicle = master("vehicle", "TRUCK", {})
    master("store", "STORE1", {"owner": "sanko", "area": "Aichi"})
    master("tariff", "freight", {"owner": "sanko", "region_prices": {"Aichi": "2.125"}})
    dispatch = f"/api/dispatch/{body['received_on']}"
    draft = browser.get(dispatch, headers=HEADERS).json()
    for revision, line in enumerate(draft["shipments"]):
        assert browser.put(dispatch, headers=HEADERS, json={
            "shipment_id": line["key"], "vehicle_id": vehicle, "revision": revision,
        }).status_code == 200
    preview = f"/api/warehouse/picking-preview/{body['received_on']}"
    assert browser.get(f"{preview}?revision=1", headers=HEADERS).status_code == 409
    assert browser.get(f"{preview}?revision=2", headers={"X-Tenant": "dev-pharma"}).status_code == 403
    response = browser.get(f"{preview}?revision=2", headers=HEADERS)
    assert response.status_code == 200, response.text
    first, second = response.json()
    assert Decimal(first["picks"][0]["quantity"]) == 8
    assert Decimal(second["picks"][0]["quantity"]) == Decimal("2.125")
    assert Decimal(second["shortage"]) == Decimal("5.875")
    assert browser.get("/api/warehouse?q=LOT", headers=HEADERS).json()["items"][0]["quantity"] == "10.125"

    day = body["received_on"]
    confirm = f"/api/shipments/{day}/confirm"
    undo = f"/api/shipments/{day}/undo"
    actuals = f"/api/shipments/actuals/{day}"
    daily = f"/api/warehouse/daily/{day}"
    billing = f"/api/shipments/billing-preview/{day[:7]}"
    assert browser.post(confirm, headers=HEADERS, json={"revision": 2}).json()["detail"] == "shipment_stock_invalid"
    assert browser.get(actuals, headers=HEADERS).json() == []
    assert browser.post(url, headers=HEADERS, json={**body, "reference": "I2", "quantity": "6"}).status_code == 201
    def fail_stock_flush(session, *_):
        if any(isinstance(row, StockMovement) for row in session.new):
            raise IntegrityError("test stock failure", {}, RuntimeError("fixture"))

    event.listen(Session, "before_flush", fail_stock_flush)
    try:
        assert browser.post(confirm, headers=HEADERS, json={"revision": 2}).status_code == 409
    finally:
        event.remove(Session, "before_flush", fail_stock_flush)
    assert browser.get(actuals, headers=HEADERS).json() == []
    assert browser.get(dispatch, headers=HEADERS).json()["revision"] == 2
    assert Decimal(browser.get(daily, headers=HEADERS).json()[0]["closing"]) == Decimal("16.125")
    first_confirmation = browser.post(confirm, headers=HEADERS, json={"revision": 2})
    assert first_confirmation.status_code == 200, first_confirmation.text
    period = f"start={day}&end={day}&owner=sanko"
    abc = browser.get(f"/api/warehouse/abc?{period}", headers=HEADERS).json()
    assert abc["total"] == 2 and abc["items"][0]["class"] == "A"
    recommend = f"/api/warehouse/storage-recommendations?{period}&warehouse_id={warehouse}"
    proposed = browser.get(recommend, headers=HEADERS).json()
    assert [row["proposed_location"] for row in proposed["items"]] == ["A02"]
    report = browser.get(f"/api/warehouse/movements?{period}", headers=HEADERS).json()["items"]
    assert {row["kind"] for row in report} == {"inbound", "outbound"}
    assert all(row["actor"] == "dev-admin" for row in report)
    assert browser.get(f"/api/warehouse/movements?{period}&export=true", headers=HEADERS).content.startswith(b"\xef\xbb\xbf")
    event_id = first_confirmation.json()["event_id"]
    document = f"/api/documents/{day}/loading?confirmation_id={event_id}"
    assert browser.get(document, headers={"X-Tenant": "dev-pharma"}).status_code == 404
    preview_doc = browser.get(document, headers=HEADERS).json()
    assert preview_doc["confirmation_id"] == event_id
    assert preview_doc["sections"][0]["rows"][0]["location"] == "A01"
    pdf = browser.get(document + "&pdf=true", headers=HEADERS)
    assert pdf.status_code == 200 and pdf.headers["content-type"] == "application/pdf"
    assert pdf.content.startswith(b"%PDF-")
    assert browser.post(confirm, headers=HEADERS, json={"revision": 2}).json() == first_confirmation.json()
    assert browser.post(confirm, headers=HEADERS, json={"revision": 3}).status_code == 409
    assert browser.post(undo, headers={"X-Tenant": "dev-pharma"}, json={"revision": 3}).status_code == 403
    assert browser.get(actuals, headers={"X-Tenant": "dev-pharma"}).json() == []
    assert len(browser.get(actuals, headers=HEADERS).json()[0]["lines"]) == 2
    estimated = browser.get(billing, headers=HEADERS).json()[0]
    assert estimated["priced_lines"] == estimated["unpriced_lines"] == 1
    assert Decimal(estimated["estimated"]) == 17
    summary = browser.get(daily, headers=HEADERS).json()[0]
    assert Decimal(summary["outbound"]) == 16 and Decimal(summary["closing"]) == Decimal("0.125")
    assert browser.get(f"{preview}?revision=3", headers=HEADERS).json()[0]["shortage"] == "0"
    assert browser.put(dispatch, headers=HEADERS, json={
        "shipment_id": draft["shipments"][0]["key"], "vehicle_id": None, "revision": 3,
    }).json()["detail"] == "shipment_confirmed"
    assert browser.post(f"{dispatch}/solve?save=true", headers=HEADERS, json={
        "revision": 3,
    }).json()["detail"] == "shipment_confirmed"
    added = data.getvalue().replace("STORE2", "STORE3")
    assert browser.post("/api/imports", headers=HEADERS, data={"selected_date": day, "append": "true"},
                        files={"file": ("sanko2.csv", added, "text/csv")}).json()["detail"] == "shipment_confirmed"
    reversed_event = browser.post(undo, headers=HEADERS, json={"revision": 3})
    assert reversed_event.status_code == 200
    assert browser.get(f"/api/warehouse/abc?{period}", headers=HEADERS).json()["total"] == 0
    assert browser.get(f"/api/warehouse/movements?{period}&kind=reversal",
                       headers={"X-Tenant": "dev-pharma"}).json()["items"] == []
    assert browser.post(undo, headers=HEADERS, json={"revision": 3}).json() == reversed_event.json()
    assert browser.get(actuals, headers=HEADERS).json()[0]["reversed"]
    assert browser.get(document, headers=HEADERS).json()["status"] == "確定取消済み"
    after_undo = browser.get(billing, headers=HEADERS).json()[0]
    assert after_undo["priced_lines"] == after_undo["unpriced_lines"] == 0
    assert after_undo["estimated"] is None
    assert Decimal(browser.get(daily, headers=HEADERS).json()[0]["closing"]) == Decimal("16.125")
    for receipt in browser.get("/api/warehouse", headers=HEADERS).json()["items"]:
        history_url = f"/api/warehouse/receipts/{receipt['id']}/movements"
        assert browser.get(history_url, headers={"X-Tenant": "dev-pharma"}).status_code == 404
        ledger = browser.get(history_url, headers=HEADERS).json()
        items = ledger["items"]
        assert ledger["receipt"]["reference"] == receipt["reference"]
        assert {row["kind"] for row in items} == {"confirm", "undo"}
        assert sum(Decimal(row["quantity"]) for row in items) == 0
    assert browser.post(confirm, headers=HEADERS, json={"revision": 4}).status_code == 200
    history = browser.get(actuals, headers=HEADERS).json()
    assert [record["reversed"] for record in history] == [False, True]
    assert Decimal(browser.get(daily, headers=HEADERS).json()[0]["closing"]) == Decimal("0.125")


def test_xlsx_retains_zero_padded_codes():
    book = openpyxl.Workbook()
    sheet = book.active
    sheet.cell(1, 1, 12).number_format = "00000"
    buffer = io.BytesIO()
    book.save(buffer)
    book.close()
    assert read_rows("fixture.xlsx", buffer.getvalue()) == ([["00012"]], "xlsx")


def test_unit_calculation_and_unapproved_precedence():
    row = {"quantity": "2", "dimensions_raw": [], "kanzan": None, "weight": None}
    product = {"dimensions_mm": [278, 100, 100], "unit_weight": "3"}
    result, warnings = shipment_units(row, product, {})
    assert not warnings
    assert Decimal(result["saisu"]) == Decimal("0.2")
    assert Decimal(result["computed_weight"]) == 6
    row["dimensions_raw"] = [556, 100, 100]
    result, warnings = shipment_units(row, product, {})
    assert result["saisu"] is None
    assert warnings == ["saisu_precedence_pending"]
    row.update(kanzan="2", weight="9", dimensions_raw=[])
    result, warnings = shipment_units(row, {}, {})
    assert result == {"saisu": "3.44", "computed_kanzan": "2", "computed_weight": "9"}
    assert not warnings
