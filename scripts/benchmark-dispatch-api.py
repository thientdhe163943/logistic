"""Run the development dispatch API against a disposable PostgreSQL schema."""
import json
import os
import socket
import threading
from http.cookiejar import CookieJar
from time import perf_counter, sleep
from urllib.error import HTTPError
from urllib.request import HTTPCookieProcessor, Request, build_opener
from uuid import uuid4

import uvicorn
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from app.db import Base, DispatchDraft, ImportBatch, Master, sessions
from app.main import create_app
from app.seed import seed


TENANT = "dev-food"
DAY = "2050-02-01"


def populate(db, password, lines):
    seed(db, password)

    def master(kind, code, attributes, owner=""):
        return Master(tenant=TENANT, kind=kind, code=code, name=code, owner_scope=owner, attributes=attributes)

    db.add(master("business-config", "dispatch", {
        "depotLat": 35, "depotLng": 136, "start": "07:00", "end": "18:00",
        "speed": 30, "road": 1.3, "svcBase": 0.2, "svcPer": 0.1,
    }))
    for index in range(20):
        db.add(master("vehicle", f"fixture-{index}", {
            "cap_saisu": 50, "cap_kg": 500, "tons": 2,
            "driver": f"fixture-driver-{index}", "fleet_category": "REGULAR" if index < 15 else "SPOT",
        }))
    for index in range(150):
        db.add(master("store", str(index), {
            "lat": 35 + index // 15 * 0.006, "lng": 136 + index % 15 * 0.006,
            "we": 1020 if index % 10 == 0 else 1080, "region": f"fixture-region-{index // 30}",
        }, "sanko"))
    db.add(ImportBatch(tenant=TENANT, owner="sanko", filename="synthetic.csv", fingerprint="fixture", rows=[
        {"row": index, "date": DAY, "store_code": str(index % 150), "store_name": f"Fixture {index % 150}",
         "quantity": 1, "weight": 5, "saisu": 1, "product_code": "fixture", "district": ""}
        for index in range(lines)
    ]))
    db.add(DispatchDraft(tenant=TENANT, day=DAY, assignments={}, solver_result=None))
    db.commit()


def measure(url, lines):
    app = create_app(url, development=True, secure_cookie=False)
    server = uvicorn.Server(uvicorn.Config(app, log_level="warning", access_log=False))
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
        thread = threading.Thread(target=server.run, kwargs={"sockets": [listener]})
        thread.start()
        client = build_opener(HTTPCookieProcessor(CookieJar()))

        def request(path, payload=None):
            return client.open(Request(f"http://127.0.0.1:{port}{path}",
                                       None if payload is None else json.dumps(payload).encode(),
                                       {"Content-Type": "application/json", "X-Tenant": TENANT}), timeout=20)

        try:
            for _ in range(100):
                if server.started:
                    break
                sleep(0.05)
            request("/api/session", {"username": "dev-admin", "password": os.environ["DEV_ADMIN_PASSWORD"]}).close()
            path = f"/api/dispatch/{DAY}"
            before = json.load(request(path))
            started = perf_counter()
            payload = {"revision": before["revision"],
                       "strategies": ["REGULAR_FIRST", "HOME_BOUND", "REGIONAL_OPTIMIZATION", "COMBINED_ADVANCED"]}
            try:
                result = json.load(request(f"{path}/shadow", payload))
            except HTTPError as error:
                result = {"status": error.code, "error": json.load(error)}
            elapsed_ms = round((perf_counter() - started) * 1000)
            assert json.load(request(path)) == before
            report = {key: result[key] for key in ("status", "error", "baseline", "assisted", "strategy_timing_ms")
                      if key in result}
            report["advanced"] = {name: candidate["metrics"] for name, candidate in result.get("advanced", {}).items()}
            print(json.dumps({"api_ms": elapsed_ms, "lines": lines, "destinations": 150, **report}, indent=2))
        finally:
            server.should_exit = True
            thread.join(timeout=5)


def main():
    if os.environ.get("APP_ENV") != "development":
        raise SystemExit("Use the development Compose stack")
    lines = int(os.getenv("BENCHMARK_LINES", "1000"))
    if not 150 <= lines <= 1000:
        raise SystemExit("BENCHMARK_LINES must be between 150 and 1000")
    schema = f"benchmark_{uuid4().hex}"
    source = make_url(os.environ["DATABASE_URL"])
    if source.get_backend_name() != "postgresql":
        raise SystemExit("Benchmark requires PostgreSQL")
    admin = create_engine(source)
    scoped = source.update_query_dict({"options": f"-csearch_path={schema}"})
    engine = create_engine(scoped)
    url = scoped.render_as_string(hide_password=False)
    with admin.begin() as connection:
        connection.execute(text(f"CREATE SCHEMA {schema}"))
    try:
        Base.metadata.create_all(engine)
        with sessions(url)() as db:
            populate(db, os.environ["DEV_ADMIN_PASSWORD"], lines)
        measure(url, lines)
    finally:
        engine.dispose()
        with admin.begin() as connection:
            connection.execute(text(f"DROP SCHEMA {schema} CASCADE"))
        admin.dispose()


if __name__ == "__main__":
    main()
