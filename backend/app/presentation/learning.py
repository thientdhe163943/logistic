from collections import defaultdict
from hashlib import sha256
import json
from typing import Annotated, Literal

from fastapi import Depends, HTTPException, Path
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.infrastructure.db import Audit, Membership, ShipmentEvent, Tenant
from app.domain.route_learning import route_statistics

HISTORY_LIMIT = 100
POLICY = "development-driver-frequency-v1"


class Review(BaseModel):
    decision: Literal["accepted", "rejected"]
    reason: str = Field(default="", max_length=500)


def recommendations(events):
    observations = defaultdict(dict)
    destinations = {}
    for event in events:
        for line in event.actuals:
            driver = line.get("driver")
            if not isinstance(driver, str) or not driver.strip() or not line.get("vehicle_id"):
                continue
            if not line.get("owner") or not line.get("store_code"):
                continue
            key = (line["owner"], line["store_code"], driver)
            observations[key][event.id] = event.day
            destinations.setdefault(key, line.get("store_name") or line["store_code"])
    candidates = defaultdict(list)
    for key, history in observations.items():
        candidates[key[:2]].append((key, history))
    result = []
    for choices in candidates.values():
        choices.sort(key=lambda item: -len(item[1]))
        key, history = choices[0]
        if len(history) < 2 or len(choices) > 1 and len(choices[1][1]) == len(history):
            continue
        evidence = [{"event_id": event, "day": day} for event, day in sorted(history.items())]
        identity = sha256(json.dumps([POLICY, key, evidence], ensure_ascii=False).encode()).hexdigest()
        result.append({"id": identity, "owner": key[0], "store_code": key[1], "driver": key[2],
                       "destination": destinations[key], "observations": len(evidence), "evidence": evidence})
    return sorted(result, key=lambda row: (-row["observations"], row["owner"], row["store_code"]))


def active_history(db, tenant):
    reversal_ids = select(ShipmentEvent.reverses_id).where(
        ShipmentEvent.tenant == tenant, ShipmentEvent.kind == "undo", ShipmentEvent.reverses_id.is_not(None),
    )
    return list(db.scalars(select(ShipmentEvent).where(
        ShipmentEvent.tenant == tenant, ShipmentEvent.kind == "confirm", ShipmentEvent.id.not_in(reversal_ids),
    ).order_by(ShipmentEvent.day.desc(), ShipmentEvent.id.desc()).limit(HISTORY_LIMIT + 1)))


def all_recommendations(events, statistics=None):
    result = recommendations(events)
    statistics = route_statistics(events) if statistics is None else statistics
    for pattern in statistics["patterns"] if not statistics["truncated"] else []:
        kind = pattern["kind"]
        if kind not in {"pair", "sequence"} or pattern["a"][0] != pattern["b"][0]:
            continue
        if kind == "sequence" and pattern["reverse_observations"]:
            continue
        identity = sha256(json.dumps(["route-statistics-v1", kind, pattern["a"], pattern["b"], pattern["evidence"]],
                                     ensure_ascii=False).encode()).hexdigest()
        result.append({**pattern, "id": identity, "owner": pattern["a"][0], "store_code": pattern["a"][1],
                       "destination": f'{pattern["label_a"]} {"↔" if kind == "pair" else "→"} {pattern["label_b"]}'})
    return result


def approved_sequences(db, tenant):
    current = {item["id"]: item for item in all_recommendations(active_history(db, tenant)[:HISTORY_LIMIT])
               if item.get("kind") == "sequence"}
    if not current:
        return []
    reviewed = db.scalars(select(Audit).where(
        Audit.tenant == tenant, Audit.operation == "learning_review", Audit.target.in_(current),
    ).order_by(Audit.id))
    return [{key: current[row.target][key] for key in ("id", "a", "b", "evidence")}
            for row in reviewed if row.after.get("decision") == "accepted"]


def register_learning(app, database, tenant_access, development):
    DB = Annotated[object, Depends(database)]
    Scope = Annotated[Membership, Depends(tenant_access)]

    def authorize(scope):
        if not development or scope.tenant != "dev-food" or scope.role != "admin":
            raise HTTPException(403, "learning_policy_pending")

    @app.get("/api/learning")
    def overview(scope: Scope, db: DB):
        authorize(scope)
        history = active_history(db, scope.tenant)
        sample = history[:HISTORY_LIMIT]
        statistics = route_statistics(sample)
        reviews = db.scalars(select(Audit).where(Audit.tenant == scope.tenant, Audit.operation == "learning_review")
                             .order_by(Audit.id.desc()))
        indexed = {review.target: {**review.after, "actor": review.actor, "at": review.at} for review in reviews}
        changes = db.scalars(select(Audit).where(Audit.tenant == scope.tenant, Audit.operation == "draft_move")
                             .order_by(Audit.id.desc()).limit(20))
        return {"policy": POLICY, "history_limit": HISTORY_LIMIT, "truncated": len(history) > HISTORY_LIMIT,
                "confirmation_count": min(len(history), HISTORY_LIMIT),
                "route_statistics": statistics,
                "recommendations": [{**row, "review": indexed.get(row["id"])}
                                    for row in all_recommendations(sample, statistics)],
                "manual_changes": [{"id": row.id, "target": row.target, "actor": row.actor, "at": row.at,
                                    "before": row.before, "after": row.after} for row in changes]}

    @app.post("/api/learning/recommendations/{recommendation_id}/review")
    def review(recommendation_id: Annotated[str, Path(pattern=r"^[a-f0-9]{64}$")], body: Review, scope: Scope, db: DB):
        authorize(scope)
        db.scalar(select(Tenant).where(Tenant.code == scope.tenant).with_for_update())
        current = next((item for item in all_recommendations(active_history(db, scope.tenant)[:HISTORY_LIMIT])
                        if item["id"] == recommendation_id), None)
        if not current:
            raise HTTPException(404, "learning_recommendation_not_found")
        if db.scalar(select(Audit.id).where(Audit.tenant == scope.tenant, Audit.operation == "learning_review",
                                            Audit.target == recommendation_id)):
            raise HTTPException(409, "learning_already_reviewed")
        decision = {**body.model_dump(), "recommendation": current, "policy": POLICY}
        db.add(Audit(tenant=scope.tenant, actor=scope.username, operation="learning_review",
                     target=recommendation_id, before=None, after=decision))
        db.commit()
        return decision
