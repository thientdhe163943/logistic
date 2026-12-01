import csv
import io
from decimal import Decimal
from zipfile import ZIP_DEFLATED, ZipFile

import openpyxl
import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import event, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.infrastructure.db import DispatchDraft, LoginSession, Master, Membership, ShipmentEvent, StockMovement, User, sessions
from app.domain.address_key import address_key
from app.presentation.dispatch import document_route_details
from app.domain.owner_import import parse_rows, read_rows
from app.domain.shipment_units import shipment_units
from app.presentation.http import create_app
from app.infrastructure.security import hash_password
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
    csv_path = f"{base}/bookings/import"
    columns = {"destination_id": "Store", "day": "Date", "reference": "Ref", "start": "From", "end": "Until"}
    content = f"Store;Date;Ref;From;Until\n{store};{day};CSV-01;09:00;10:00\n"
    settings = {"columns": columns, "delimiter": ";"}
    duplicate = browser.post(csv_path, headers=HEADERS, json={**settings, "content":
                             content + f"{store};{day};csv-01;10:00;11:00\n"})
    assert duplicate.status_code == 409 and duplicate.json()["detail"]["line"] == 3
    imported = browser.post(csv_path, headers=HEADERS, json={**settings, "content": content})
    assert imported.status_code == 201, imported.text
    entry, = imported.json()["imported"]
    assert entry["window"] == {"start": 540, "end": 600}
    assert len(browser.get(f"{base}/bookings/{entry['id']}/history", headers=HEADERS).json()) == 1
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



def test_response_security_and_request_correlation(client):
    browser, _ = client
    live = browser.get("/api/health/live")
    denied = browser.get("/api/me")
    assert live.status_code == 200
    assert denied.status_code == 401
    assert live.headers["x-request-id"] != denied.headers["x-request-id"]
    assert denied.headers["cache-control"] == "no-store"
    assert denied.headers["x-content-type-options"] == "nosniff"
    assert denied.headers["x-frame-options"] == "DENY"
    assert denied.headers["referrer-policy"] == "same-origin"
    wrong = browser.post("/api/session", json={"username": "dev-admin", "password": "incorrect"})
    assert wrong.json() == {"detail": "invalid_credentials"}
    assert "set-cookie" not in wrong.headers


def test_import_rejects_invalid_files_without_writes(client):
    browser, _ = client
    assert login(browser).status_code == 204
    archive = io.BytesIO()
    with ZipFile(archive, "w", ZIP_DEFLATED) as book:
        book.writestr("xl/worksheet.xml", b" " * (32 * 1024 * 1024 + 1))
    for name, content, status in [
        ("fixture.exe", b"unsupported", 422),
        ("fixture.xlsx", b"invalid workbook", 422),
        ("fixture.xlsx", archive.getvalue(), 422),
        ("fixture.csv", b" " * (5 * 1024 * 1024 + 1), 413),
    ]:
        response = browser.post("/api/imports", headers=HEADERS,
                                data={"owner": "sanko", "selected_date": "2050-04-01"},
                                files={"file": (name, content)})
        assert response.status_code == status
    assert browser.get("/api/imports", headers=HEADERS).json() == []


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


def test_manual_vehicle_size_policy(client):
    browser, factory = client
    assert login(browser).status_code == 204

    def master(kind, code, **attributes):
        response = browser.post(f"/api/masters/{kind}", headers=HEADERS,
                                json={"code": code, "name": code, "attributes": attributes})
        assert response.status_code == 201, response.text
        return response.json()["id"]

    master("business-config", "dispatch", depotLat=35, depotLng=136, start="10:01",
           end="10:02", speed=30, road=1.3, svcBase=5, svcPer=0)
    small = master("vehicle", "Small", tons=2, cap_saisu=1, cap_kg=1)
    large = master("vehicle", "Large", tons=4, cap_saisu=100, cap_kg=100)
    unlimited = master("vehicle", "Unlimited", no_limit=True)
    master("map-pin", "PIN", description="08:00〜10:00 2t以下", lat=35.01, lng=136)
    master("store", "STORE", owner="sanko", map_pin_code="PIN")
    master("product", "ITEM", owner="sanko", saisu=10, unit_weight=10)
    day = "2051-02-03"
    document = io.StringIO()
    csv.writer(document).writerows([["header"], row_at({8: "STORE", 24: "ITEM", 26: "2"})])
    response = browser.post("/api/imports", headers=HEADERS, data={"selected_date": day},
                            files={"file": ("sanko.csv", document.getvalue(), "text/csv")})
    assert response.status_code == 201, response.text
    key = f"{response.json()['id']}:2"
    path = f"/api/dispatch/{day}"

    def move(vehicle, revision):
        return browser.put(path, headers=HEADERS, json={"shipment_id": key, "vehicle_id": vehicle,
                                                       "revision": revision})

    response = move(small, 0)
    assert response.status_code == 200, response.text
    revision = response.json()["revision"]
    rejected = move(large, revision)
    assert rejected.status_code == 422 and rejected.json()["detail"] == "vehicle_size_incompatible"
    saved = browser.get(path, headers=HEADERS).json()
    assert saved["revision"] == revision and saved["assignments"][key] == small
    route, = saved["route_evaluation"]["routes"]
    assert route["violations"] == {"late": 1, "overTime": True, "overLoad": True, "overKg": True}
    duplicate = browser.post("/api/masters/vehicle", headers=HEADERS,
                             json={"code": "Small", "name": "Duplicate", "attributes": {}})
    assert duplicate.status_code == 409
    added = master("vehicle", "Additional", tons=2, cap_saisu=100, cap_kg=100)
    after_creation = browser.get(path, headers=HEADERS).json()
    assert added in {vehicle["id"] for vehicle in after_creation["vehicles"]}
    assert after_creation["revision"] == revision and after_creation["assignments"][key] == small
    response = move(unlimited, revision)
    assert response.status_code == 200, response.text
    reevaluated = browser.get(path, headers=HEADERS).json()
    route, = reevaluated["route_evaluation"]["routes"]
    assert route["vehicle_id"] == unlimited
    assert route["violations"] == {"late": 1, "overTime": True}
    with factory() as db:
        draft = db.get(DispatchDraft, ("dev-food", day))
        draft.confirmed = True
        db.commit()
        locked_revision = draft.revision
    assert move(small, locked_revision).json()["detail"] == "shipment_confirmed"
    assert login(browser, "viewer").status_code == 204
    assert move(small, locked_revision).status_code == 403


@pytest.mark.parametrize(("enabled", "policy", "grouped", "coordinate_source"), [
    (False, {}, False, "store"), (True, {}, True, "district"),
    (True, {"off": True}, False, "pin"), (True, {"split": True}, False, "region"),
])
def test_nayose_preserves_api_shipments_and_document_rows(client, enabled, policy, grouped, coordinate_source):
    browser, factory = client
    assert login(browser).status_code == 204
    address = "東京都新宿区西新宿2-8-1"
    city = "新宿区"
    location = {"lat": 35.01001, "lng": 136}
    b_store = {
        "store": {**location, "district": "DIST", "map_pin_code": "PIN"},
        "district": {"district": "DIST", "map_pin_code": "PIN"},
        "pin": {"district": "MISSING", "map_pin_code": "PIN"},
        "region": {},
    }[coordinate_source]
    records = [
        ("business-config", "dispatch", {"depotLat": 35, "depotLng": 136, "start": "07:00",
         "end": "16:00", "speed": 30, "road": 1.3, "svcBase": 5, "svcPer": 0,
         "nayoseMerge": enabled, "nayose": {address_key(address, city): policy}}),
        ("vehicle", "TRUCK", {"cap_saisu": 100, "cap_kg": 1000, "tons": 2}),
        ("vehicle", "TRUCK-2", {"cap_saisu": 100, "cap_kg": 1000, "tons": 2}),
        ("district", "DIST", location if coordinate_source == "district" else {"lat": 35.05, "lng": 136}),
        ("map-pin", "PIN", location if coordinate_source == "pin" else {"lat": 35.05, "lng": 136}),
        ("region", city, location if coordinate_source == "region" else {"lat": 35.05, "lng": 136}),
        ("store", "A", {"owner": "sanko", "lat": 35.01, "lng": 136, "address": address,
                        "city": city, "delivery_company": "Company A"}),
        ("store", "B", {"owner": "sanko", "address": address,
                        "city": city, "delivery_company": "Company B", **b_store}),
        ("product", "ITEM", {"owner": "sanko", "saisu": 2, "unit_weight": 5}),
    ]
    ids = {}
    for kind, code, attributes in records:
        response = browser.post(f"/api/masters/{kind}", headers=HEADERS,
                                json={"code": code, "name": code, "attributes": attributes})
        assert response.status_code == 201, response.text
        ids[code] = response.json()["id"]
    data = io.StringIO()
    csv.writer(data).writerows([["header"], *[
        row_at({8: code, 9: f"Destination {code}", 24: "ITEM", 26: str(quantity)})
        for code, quantity in [("A", 2), ("B", 3)]
    ]])
    day = "2051-02-12"
    imported = browser.post("/api/imports", headers=HEADERS, data={"selected_date": day},
                            files={"file": ("sanko.csv", data.getvalue(), "text/csv")})
    assert imported.status_code == 201, imported.text
    path = f"/api/dispatch/{day}"
    keys = {f"{imported.json()['id']}:{index}" for index in (2, 3)}
    solved = browser.post(f"{path}/solve?save=true", headers=HEADERS, json={"revision": 0})
    assert solved.status_code == 200, solved.text
    route, = solved.json()["routes"]
    assert next(point for point in solved.json()["points"] if point["key"].endswith(":3"))["lat"] == location["lat"]
    assert {stop["key"] for stop in route["stops"]} == keys
    assert ("physical_stop_key" in route["stops"][0]) is grouped
    assert route["weight"] == 25 and route["saisu"] == 10
    state = browser.get(path, headers=HEADERS).json()
    assert set(state["assignments"]) == keys
    assert all(row["depot_distance_km"] > 0 for row in state["shipments"])
    assert [(row["store_name"], int(row["quantity"]), row["owner"]) for row in state["shipments"]] == [
        ("Destination A", 2, "sanko"), ("Destination B", 3, "sanko"),
    ]
    with factory() as db:
        details = document_route_details(db.get(DispatchDraft, ("dev-food", day)))
    assert set(details) == keys
    assert sorted(row["sequence"] for row in details.values()) == [1, 2]
    if grouped:
        document_path = f"/api/documents/{day}/dispatch"
        document = browser.get(document_path, headers=HEADERS)
        assert document.status_code == 200, document.text
        document_rows = [row for section in document.json()["sections"] for row in section["rows"]]
        assert {row["key"] for row in document_rows} == keys
        assert [(row["store_name"], Decimal(row["quantity"]), row["owner"]) for row in document_rows] == [
            ("Destination A", Decimal(2), "sanko"), ("Destination B", Decimal(3), "sanko"),
        ]
        assert len({row["arrival"] for row in document_rows}) == 1
        pdf = browser.get(document_path + "?pdf=true", headers=HEADERS)
        assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF-")
    compared = browser.post(f"{path}/solve", headers=HEADERS,
                            json={"revision": state["revision"], "comparison_keys": sorted(keys)})
    assert compared.status_code == 200, compared.text
    comparison = compared.json()["comparison"]
    assert comparison["combined"]["distance_km"] < comparison["separate"]["distance_km"]
    assert len(set(comparison["separate"]["vehicle_ids"])) == 2
    assert browser.get(path, headers=HEADERS).json() == state
    if grouped:
        reversed_keys = [stop["key"] for stop in reversed(route["stops"])]
        order_path = f"{path}/order"
        body = {"revision": state["revision"], "vehicle_id": route["vehicle_id"], "shipment_ids": reversed_keys}
        changed = browser.put(order_path, headers=HEADERS, json=body)
        assert changed.status_code == 200, changed.text
        ordered = browser.get(path, headers=HEADERS).json()
        assert ordered["manual_orders"][str(route["vehicle_id"])] == reversed_keys
        assert [stop["key"] for stop in ordered["route_evaluation"]["routes"][0]["stops"]] == reversed_keys
        reset = browser.put(order_path, headers=HEADERS,
                            json={**body, "revision": ordered["revision"], "shipment_ids": []})
        assert reset.status_code == 200, reset.text
        reset_state = browser.get(path, headers=HEADERS).json()
        assert reset_state["manual_orders"] == {} and reset_state["assignments"] == state["assignments"]
        other_vehicle = next(vehicle["id"] for vehicle in reset_state["vehicles"] if vehicle["id"] != route["vehicle_id"])
        moved = browser.put(path, headers=HEADERS, json={"revision": reset_state["revision"],
                            "shipment_id": reversed_keys[0], "vehicle_id": other_vehicle})
        assert moved.status_code == 200, moved.text
        recalculated = browser.get(path, headers=HEADERS).json()["route_evaluation"]["routes"]
        assert {item["vehicle_id"]: [stop["key"] for stop in item["stops"]] for item in recalculated} == {
            route["vehicle_id"]: [reversed_keys[1]], other_vehicle: [reversed_keys[0]],
        }

    if not enabled:
        key = f"{imported.json()['id']}:2"
        booking = {"destination_id": ids["A"], "shipment_key": key, "day": day,
                   "reference": "Nayose-appointment", "window": {"start": 540, "end": 600}}
        created = browser.post("/api/operations/bookings", headers=HEADERS, json=booking)
        assert created.status_code == 201, created.text
        current = browser.get(path, headers=HEADERS).json()
        assert current["assignments"] == state["assignments"]
        assert current["solver_result"]["stale"] and current["revision"] > state["revision"]
        assert next(stop for stop in current["route_evaluation"]["routes"][0]["stops"]
                    if stop["key"] == key)["window_start"] == 540
        assert next(row for row in current["shipments"] if row["key"] == key)["appointment_window"] == booking["window"]
        solved = browser.post(f"{path}/solve", headers=HEADERS, json={"revision": current["revision"]})
        assert solved.status_code == 200, solved.text
        assert next(stop for stop in solved.json()["routes"][0]["stops"]
                    if stop["key"] == key)["window_end"] == 600
        with factory() as db:
            store = db.get(Master, ids["A"])
            assert "ws" not in store.attributes and "we" not in store.attributes


def test_dispatch_solver_preview_save_and_manual_override(client):
    browser, factory = client
    assert login(browser).status_code == 204
    records = [
        ("business-config", "dispatch", {"depotLat": 35, "depotLng": 136, "start": "07:00",
         "end": "16:00", "speed": 30, "road": 1.3, "svcBase": 5, "svcPer": 0}),
        ("vehicle", "TRUCK", {"cap_saisu": 100, "cap_kg": 1000, "tons": 2}),
        ("map-pin", "PIN", {"lat": 35.01, "lng": 136, "description": "08:00〜10:00 2t以下"}),
        ("store", "STORE", {"owner": "sanko", "map_pin_code": "PIN"}),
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
    assert stop["window_start"] == 480 and stop["window_end"] == 600
    assert stop["waiting_minutes"] > 0
    before_save = browser.get(path, headers=HEADERS).json()
    assert before_save["assignments"] == {}
    assert before_save["shipments"][0]["map_window"] == {"start": 480, "end": 600}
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
    with factory() as db:
        dispatch_config = db.scalar(select(Master).where(Master.kind == "business-config", Master.code == "dispatch"))
        dispatch_config.attributes = {**dispatch_config.attributes, "road": 1.5}
        db.commit()
    assert browser.get(trunk_path, headers=HEADERS).json()["operation_config_changed"] is True


def test_manual_inbound_is_scoped_deduplicated_and_reported_by_day(client):
    browser, factory = client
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
    receipt_id = browser.get("/api/warehouse?q=LOT", headers=HEADERS).json()["items"][0]["id"]
    damage_path = "/api/incidents/damage"
    damage_input = {"day": body["received_on"], "product_id": product, "lot": "LOT", "quantity": "1.125",
                    "origin": "warehouse", "category": "damage", "cause": "handling", "receipt_id": receipt_id}
    damage = browser.post(damage_path, headers=HEADERS, json=damage_input)
    assert damage.status_code == 201, damage.text
    assert damage.json()["valuation_status"] == "MISSING_PRICE"
    assert browser.post(damage_path, headers=HEADERS, json={**damage_input, "lot": "WRONG"}).status_code == 422
    claim_path = "/api/incidents/insurance"
    claim_input = {"day": body["received_on"], "damage_id": damage.json()["id"], "reference": "CLAIM1",
                   "insurer": "Fixture", "requested_amount": "50"}
    claim = browser.post(claim_path, headers=HEADERS, json=claim_input)
    assert claim.status_code == 201, claim.text
    assert browser.post(claim_path, headers={"X-Tenant": "dev-pharma"}, json=claim_input).status_code == 404
    claim_id = claim.json()["id"]
    assert browser.put(f"{claim_path}/{claim_id}", headers=HEADERS, json={
        **claim_input, "status": "approved", "approved_amount": "25", "revision": claim.json()["revision"],
    }).status_code == 200
    assert len(browser.get(f"{claim_path}/{claim_id}/history", headers=HEADERS).json()) == 2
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
    pair = {"items": [{"tenant": "dev-food", "owner": "sanko", "category": "dry",
                       "temperature": "ambient", "hygiene": "standard"}] * 2, "vehicle_id": vehicle}
    compatibility = "/api/loading/compatibility/validate"
    assert browser.post(compatibility, headers=HEADERS, json=pair).json()["status"] == "MISSING_DATA"
    assert browser.post(compatibility, headers={"X-Tenant": "dev-pharma"}, json=pair).json() == {
        "status": "PENDING_APPROVAL", "reasons": ["cross_tenant_policy_pending"],
    }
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
    pharma = {"X-Tenant": "dev-pharma"}
    pharma_driver = browser.post("/api/masters/driver", headers=pharma, json={"code": "PD", "name": "PD"}).json()["id"]
    grant = f"/api/shared-resources/{vehicle}/permissions/dev-pharma"
    assert browser.put(grant, headers=HEADERS, json={"permission": "use"}).status_code == 200
    overlap = browser.post("/api/operations/schedules", headers=pharma, json={
        "driver_id": pharma_driver, "vehicle_id": vehicle, "day": day,
        "window": {"start": 480, "end": 540}, "status": "assigned",
    })
    assert overlap.status_code == 409 and overlap.json() == {"detail": "shared_resource_conflict"}
    period = f"start={day}&end={day}&owner=sanko"
    abc = browser.get(f"/api/warehouse/abc?{period}", headers=HEADERS).json()
    assert abc["total"] == 2 and abc["items"][0]["class"] == "A"
    recommend = f"/api/warehouse/storage-recommendations?{period}&warehouse_id={warehouse}"
    proposed = browser.get(recommend, headers=HEADERS).json()
    assert [row["proposed_location"] for row in proposed["items"]] == ["A02"]
    parameters = {"start": day, "end": day, "owner": "sanko", "warehouse_id": warehouse}
    snapshot = browser.post("/api/warehouse/abc-history", headers=HEADERS, json=parameters)
    assert snapshot.status_code == 201, snapshot.text
    assert len(snapshot.json()["result"]["items"][0]["evidence"]) == 2
    proposal_url = "/api/warehouse/recommendation-history"
    proposal_data = {**parameters, "receipt_id": proposed["items"][0]["receipt_id"]}
    proposal = browser.post(proposal_url, headers=HEADERS, json=proposal_data).json()
    second_proposal = browser.post(proposal_url, headers=HEADERS, json=proposal_data).json()
    assert browser.post(f"{proposal_url}/{proposal['id']}/review", headers=HEADERS,
                        json={"decision": "approved", "reason": "Fixture"}).json()["status"] == "approved"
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
    master("business-config", "small-lot-sanko", {"operator": "all", "max_cases": "8",
                                                 "replace_normal_in_preview": True})
    rate = {"owner": "sanko", "method": "per_case", "price": "1.25", "region": "Aichi", "payer": "owner"}
    master("tariff", "small-lot-aichi", rate)
    assert browser.post("/api/masters/tariff", headers=HEADERS,
                        json={"code": "small-lot-duplicate", "name": "duplicate", "attributes": rate}).status_code == 409
    candidates = browser.get(f"/api/shipments/small-lot/{day}", headers=HEADERS).json()
    assert {item["freight_status"] for item in candidates} == {"ESTIMATED", "MISSING_TARIFF"}
    scenario = browser.get(billing + "?include_small_lot=true", headers=HEADERS).json()[0]
    assert Decimal(scenario["estimated"]) == 10 and scenario["small_lot_replacements"] == 1
    assert Decimal(browser.get(billing, headers=HEADERS).json()[0]["estimated"]) == 17
    assert browser.get(f"/api/shipments/small-lot/{day}", headers={"X-Tenant": "dev-pharma"}).json() == []
    changes = "/api/shipments/changes"
    request = {"day": day, "key": draft["shipments"][0]["key"], "slip": "000023", "line": "01",
               "action": "cancellation", "reason": "Synthetic review"}
    before_change = browser.get(dispatch, headers=HEADERS).json()
    correction = browser.post(changes + "/preview", headers=HEADERS,
                              json={**request, "action": "correction", "quantity": "9"})
    assert correction.status_code == 200, correction.text
    assert correction.json()["updated"]["quantity"] == "9"
    proposal = browser.post(changes, headers=HEADERS, json=request)
    assert proposal.status_code == 201, proposal.text
    change = proposal.json()
    assert change["slip"] == "000023" and change["impacts"] == ["dispatch", "inventory", "billing"]
    review_url = f"{changes}/{change['id']}/review"
    decision = {"decision": "accepted", "reason": "Synthetic approval"}
    assert browser.post(review_url, headers={"X-Tenant": "dev-pharma"}, json=decision).status_code == 404
    assert browser.post(review_url, headers=HEADERS, json=decision).status_code == 200
    assert browser.post(review_url, headers=HEADERS, json=decision).status_code == 409
    assert browser.get(dispatch, headers=HEADERS).json() == before_change
    assert browser.get(changes, headers=HEADERS).json()[0]["review"]["decision"] == "accepted"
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
    assert browser.post(f"{proposal_url}/{second_proposal['id']}/review", headers=HEADERS,
                        json={"decision": "approved", "reason": "Fixture"}).json()["status"] == "stale"
    assert browser.get("/api/warehouse/abc-history?owner=sanko", headers=HEADERS).json()[0] == snapshot.json()
    assert browser.get("/api/warehouse/abc-history", headers={"X-Tenant": "dev-pharma"}).json() == []
    recon = f"/api/warehouse/reconciliation?{period}&warehouse_id={warehouse}&location_id={location}&lot=LOT"
    balances = browser.get(recon, headers=HEADERS).json()
    assert balances["comparison_status"] == "INDEPENDENT_BALANCE_UNAVAILABLE"
    assert sum(Decimal(row["expected_closing"]) for row in balances["items"]) == Decimal("16.125")
    assert all(row["recorded_closing"] is None and row["difference"] is None for row in balances["items"])
    assert {source["kind"] for row in balances["items"] for source in row["sources"]} == {"confirm", "undo"}
    assert browser.get(recon, headers={"X-Tenant": "dev-pharma"}).json()["items"] == []
    assert browser.get(f"/api/warehouse/abc?{period}", headers=HEADERS).json()["total"] == 0
    assert browser.get(f"/api/warehouse/movements?{period}&kind=reversal",
                       headers={"X-Tenant": "dev-pharma"}).json()["items"] == []
    assert browser.post(undo, headers=HEADERS, json={"revision": 3}).json() == reversed_event.json()
    assert browser.get(actuals, headers=HEADERS).json()[0]["reversed"]
    assert browser.get(document, headers=HEADERS).json()["status"] == "確定取消済み"
    after_undo = browser.get(billing, headers=HEADERS).json()[0]
    assert after_undo["priced_lines"] == after_undo["unpriced_lines"] == 0
    assert after_undo["estimated"] is None
    assert browser.get(billing + "?include_small_lot=true", headers=HEADERS).json()[0]["estimated"] is None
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
    next_period = "start=2026-11-10&end=2026-11-10"
    opening = browser.get(f"/api/warehouse/reconciliation?{next_period}", headers=HEADERS).json()["items"]
    assert sum(Decimal(row["opening"]) for row in opening) == Decimal("0.125")
    with factory() as db:
        prior = ShipmentEvent(tenant="dev-food", day="2026-11-08", source_revision=1,
                              kind="confirm", actor="fixture", actuals=[])
        other = ShipmentEvent(tenant="dev-pharma", day=day, source_revision=1,
                              kind="confirm", actor="fixture", actuals=[])
        db.add_all([prior, other])
        db.flush()
        db.add_all([StockMovement(event_id=item.id, receipt_id=receipt_id, shipment_key="1:1", delta=Decimal("-0.125"))
                    for item in (prior, other)])
        db.commit()
    warning = browser.get(recon + "&mismatches_only=true", headers=HEADERS).json()["items"][0]
    assert warning["opening"] is None and warning["expected_closing"] is None
    assert "unknown_opening_balance" in warning["warnings"]
    unavailable = browser.get(f"/api/warehouse/reconciliation?start={day}&end={day}",
                              headers={"X-Tenant": "dev-pharma"}).json()
    assert unavailable["items"] == [] and len(unavailable["missing_receipt_sources"]) == 1
    assert "receipt_id" not in unavailable["missing_receipt_sources"][0]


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


@pytest.mark.parametrize(("product", "owner", "saisu", "weight"), [
    ({"saisu": "3", "dimensions_mm": [100, 100, 100], "unit_weight": "5"}, {}, "6", "10"),
    ({"dimensions_mm": [100, 100, 100], "kanzan": "8"}, {"saisu_divisor": "1000000", "kg_per_saisu": "2"}, "2", "4"),
    ({"kanzan": "2", "unit_weight": "3"}, {"saisu_per_kg": "2"}, "6.88", "6"),
    ({"unit_weight": "3"}, {"saisu_per_kg": "2", "default_saisu": "7"}, "12", "6"),
    ({}, {"default_saisu": "7", "kg_per_saisu": "2"}, "14", "28"),
])
def test_shipment_units_fallbacks(product, owner, saisu, weight):
    row = {"quantity": "2", "dimensions_raw": [], "kanzan": None, "weight": None}
    result, warnings = shipment_units(row, product, owner)
    assert not warnings
    assert Decimal(result["saisu"]) == Decimal(saisu)
    assert Decimal(result["computed_weight"]) == Decimal(weight)
