from datetime import date
from decimal import Decimal
from io import BytesIO
from typing import Annotated
from xml.sax.saxutils import escape

from fastapi import Depends, HTTPException, Query
from fastapi.responses import Response
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from reportlab.platypus import LongTable, PageBreak, Paragraph, SimpleDocTemplate, TableStyle
from sqlalchemy import func, select

from app.permissions import permits
from app.infrastructure.db import DispatchDraft, Master, Membership, ShipmentEvent, StockMovement, StockReceipt
from app.presentation.dispatch import active_confirmations, document_route_details, draft_shipments, saved_assignments
from app.domain.freight import amount
from app.presentation.warehouse import picking_preview

TEMPLATES = {
    "forklift": ("リフトマン用", "owner"),
    "manufacturer": ("メーカー別明細", "owner"),
    "dispatch": ("車両別配車表", "vehicle"),
    "loading": ("積込明細", "vehicle"),
    "trunk": ("幹線・路線便配車表", "carrier"),
    "headquarters": ("本社共配便配車表", "carrier"),
    "unassigned": ("未配車一覧", None),
    "vehicle-summary": ("車両別集計", None),
    "picking": ("倉庫ピッキングリスト", "location"),
    "otsuka-stock": ("大塚 出荷後在庫一覧", None),
}
PICK_TYPES = {"forklift", "loading", "picking"}
WAREHOUSE_TYPES = PICK_TYPES | {"otsuka-stock"}


def can_render(role, template):
    if template in PICK_TYPES:
        return permits(role, "picking_read")
    return template not in WAREHOUSE_TYPES or permits(role, "warehouse_documents")


FONT = "HeiseiKakuGo-W5"
pdfmetrics.registerFont(UnicodeCIDFont(FONT))


def resolve_lines(db, tenant, day, confirmation_id):
    draft = db.get(DispatchDraft, (tenant, day))
    if confirmation_id is not None:
        event = db.get(ShipmentEvent, confirmation_id)
        if not event or event.tenant != tenant or event.day != day or event.kind != "confirm":
            raise HTTPException(404, "document_source_not_found")
    else:
        event = None
    if event:
        reversed_id = db.scalar(select(ShipmentEvent.id).where(
            ShipmentEvent.tenant == tenant, ShipmentEvent.reverses_id == event.id,
        ))
        return event.actuals, "確定取消済み" if reversed_id else "確定済み", event.id, None

    confirmations = active_confirmations(db, tenant, day)
    actuals = {row["key"]: row for confirmation in confirmations for row in confirmation.actuals}
    if draft and draft.confirmed and confirmations:
        return list(actuals.values()), "確定済み", confirmations[-1].id if len(confirmations) == 1 else None, None
    rows = [row for row in draft_shipments(db, tenant, day) if row["key"] not in actuals]
    assignments = saved_assignments(draft)
    external = {item["key"]: item for item in ((draft.solver_result or {}).get("external_assignments", []) if draft else [])
                if item["key"] not in draft.assignments}
    vehicles = {row.id: row for row in db.scalars(select(Master).where(
        Master.tenant == tenant, Master.kind == "vehicle",
    ))}
    picks = {row["key"]: row for row in picking_preview(db, tenant, day, draft, external_keys=external,
                                                       shipment_keys={row["key"] for row in rows})} if draft else {}
    details = document_route_details(draft)
    return list(actuals.values()) + [
        {**row, **details.get(row["key"], {}), "vehicle": vehicle.name if (vehicle := vehicles.get(assignments.get(row["key"]))) else None,
         "driver": vehicle.attributes.get("driver") if vehicle else None, "vehicle_id": vehicle.id if vehicle else None,
         "external": external.get(row["key"]), "allocation": picks.get(row["key"])}
        for row in rows
    ], "下書き", None, draft.revision if draft else 0


def document_sections(template, rows):
    _, grouping = TEMPLATES[template]
    sections = {}
    ordered = sorted(rows, key=lambda row: (row.get("vehicle") or "", row.get("sequence") or float("inf"))) if template == "dispatch" else rows
    for row in ordered:
        carrier = (row.get("external") or {}).get("target") or ""
        vehicle = row.get("vehicle") or ""
        headquarters = "本社" in carrier or "共配" in carrier
        if template == "unassigned" and (vehicle or carrier):
            continue
        if template in {"dispatch", "vehicle-summary"} and not vehicle:
            continue
        if template == "loading" and not (vehicle or carrier):
            continue
        if template in {"trunk", "headquarters"} and (not carrier or (template == "headquarters") != headquarters):
            continue
        allocation = row.get("allocation") or {}
        picks = allocation.get("picks", []) if template in PICK_TYPES else []
        for pick in picks or [{}]:
            entry = {**row, "vehicle": vehicle, "carrier": carrier, "location": pick.get("location", ""),
                     "lot_display": pick.get("lot", row.get("lot")), "picked": pick.get("quantity"),
                     "shortage": allocation.get("shortage")}
            group = str(entry.get(grouping) or "未設定") if grouping else ""
            sections.setdefault(group, []).append(entry)
    if template == "vehicle-summary":
        totals = {}
        for row in sections.get("", []):
            key = row.get("vehicle_id") or row["vehicle"]
            entry = totals.setdefault(key, {"vehicle": row["vehicle"], "carrier": "", "driver": row.get("driver"),
                                             "line_count": 0, "destinations": set(),
                                             **{field: Decimal(0) for field in ("quantity", "saisu", "kanzan", "weight")}})
            entry["line_count"] += 1
            entry["destinations"].add((row["owner"], row["store_code"], row["store_name"]))
            for field in ("quantity", "saisu", "kanzan", "weight"):
                value = amount(row.get(field))
                entry[field] = entry[field] + value if entry[field] is not None and value is not None else None
        sections[""] = [{**entry, "stop_count": len(entry["destinations"])}
                        for entry in totals.values()]
        for entry in sections[""]:
            del entry["destinations"]
    return [{"group": group, "rows": items} for group, items in sections.items()]


def otsuka_stock(db, tenant, day):
    changes = (
        select(StockMovement.receipt_id, func.sum(StockMovement.delta).label("net"))
        .join(ShipmentEvent, ShipmentEvent.id == StockMovement.event_id)
        .where(ShipmentEvent.tenant == tenant, ShipmentEvent.day <= day)
        .group_by(StockMovement.receipt_id).subquery()
    )
    rows = db.execute(
        select(StockReceipt, Master.code, Master.name, changes.c.net)
        .join(Master, (Master.id == StockReceipt.product_id) & (Master.tenant == tenant))
        .outerjoin(changes, changes.c.receipt_id == StockReceipt.id)
        .where(StockReceipt.tenant == tenant, StockReceipt.owner == "otsuka", StockReceipt.received_on <= day)
        .order_by(Master.code, StockReceipt.lot, StockReceipt.id)
    )
    return [{"group": "", "rows": [
        {"key": str(receipt.id), "owner": receipt.owner, "product_code": code, "product_name": name,
         "lot_display": receipt.lot, "expiration": receipt.expires_on, "quantity": str(receipt.quantity + (delta or 0)),
         "vehicle": "", "carrier": ""}
        for receipt, code, name, delta in rows if receipt.quantity + (delta or 0) > 0
    ]}]


def pdf_document(document):
    output = BytesIO()
    style = ParagraphStyle("Japanese", fontName=FONT, fontSize=8, leading=12, wordWrap="CJK")
    heading = ParagraphStyle("Heading", parent=style, fontSize=14, leading=21, spaceAfter=8)
    fields = [
        ("荷主", "owner"), ("車両・配送先区分", "route_label"), ("運転者", "driver"),
        ("納品先", "store_name"), ("商品コード", "product_code"), ("ケース", "quantity"),
        ("才数", "saisu"), ("換算", "kanzan"), ("重量kg", "weight"),
    ]
    if document["template"] in PICK_TYPES:
        fields.extend([("番地", "location"), ("ロット", "lot_display"), ("引当数", "picked"), ("不足", "shortage")])
    if document["template"] == "dispatch":
        fields.extend([("配送順", "sequence"), ("到着予定", "arrival")])
    if document["template"] == "vehicle-summary":
        fields = [("車両", "vehicle"), ("運転者", "driver"), ("納品先数", "stop_count"), ("明細数", "line_count"),
                  ("ケース", "quantity"), ("才数", "saisu"), ("換算", "kanzan"), ("重量kg", "weight")]
    if document["template"] == "otsuka-stock":
        fields = [("商品コード", "product_code"), ("商品名", "product_name"), ("ロット", "lot_display"),
                  ("有効期限", "expiration"), ("在庫数", "quantity")]

    def paragraph(value, font=style):
        return Paragraph(escape(str(value if value is not None else "—")), font)

    story = []
    for section in document["sections"] or [{"group": "", "rows": []}]:
        if story:
            story.append(PageBreak())
        story.append(paragraph(document["title"], heading))
        story.append(paragraph(f'{document["day"]} · {document["status"]} · PROVISIONAL_TEMPLATE'))
        if section["group"]:
            story.append(paragraph(section["group"], heading))
        if not section["rows"]:
            story.append(paragraph("対象データがありません。"))
            continue
        values = [[paragraph(label) for label, _ in fields]]
        for row in section["rows"]:
            row = {**row, "route_label": row["vehicle"] or row["carrier"]}
            values.append([paragraph(row.get(field)) for _, field in fields])
        table = LongTable(values, colWidths=[780 / len(fields)] * len(fields), repeatRows=1, splitInRow=1, hAlign="LEFT")
        table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#eaf0f7")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LINEBELOW", (0, 0), (-1, -1), 0.25, colors.lightgrey),
        ]))
        story.append(table)
    SimpleDocTemplate(output, pagesize=landscape(A4), leftMargin=25, rightMargin=25,
                      topMargin=28, bottomMargin=28, title=document["title"]).build(story)
    return output.getvalue()


def register_documents(app, database, tenant_access):
    DB = Annotated[object, Depends(database)]
    Scope = Annotated[Membership, Depends(tenant_access)]

    @app.get("/api/documents")
    def catalog(scope: Scope):
        return [{"key": key, "title": title} for key, (title, _) in TEMPLATES.items()
                if can_render(scope.role, key)]

    @app.get("/api/documents/{day}/{template}")
    def render_document(day: date, template: str, scope: Scope, db: DB, pdf: bool = False,
                        confirmation_id: Annotated[int | None, Query(ge=1)] = None,
                        owner: Annotated[str | None, Query(max_length=80)] = None,
                        vehicle_id: Annotated[int | None, Query(ge=1)] = None):
        if template not in TEMPLATES:
            raise HTTPException(404, "document_template_not_found")
        if not can_render(scope.role, template):
            raise HTTPException(403, "permission_denied")
        key = day.isoformat()
        if template == "otsuka-stock":
            if confirmation_id is not None or vehicle_id is not None:
                raise HTTPException(422, "invalid_document_source")
            sections = otsuka_stock(db, scope.tenant, key) if owner in (None, "otsuka") else []
            status, event_id, revision = "台帳残高・棚卸PDF未照合", None, None
        else:
            rows, status, event_id, revision = resolve_lines(db, scope.tenant, key, confirmation_id)
            selected = [row if template in PICK_TYPES else {key: value for key, value in row.items() if key != "allocation"}
                        for row in rows if (owner is None or row["owner"] == owner)
                        and (vehicle_id is None or row.get("vehicle_id") == vehicle_id)]
            sections = document_sections(template, selected)
        doc = {"template": template, "title": TEMPLATES[template][0], "day": key, "status": status,
               "confirmation_id": event_id, "revision": revision, "provisional": True,
               "sections": sections}
        if not pdf:
            return doc
        return Response(pdf_document(doc), media_type="application/pdf", headers={
            "Content-Disposition": f'attachment; filename="{template}-{key}.pdf"',
            "Cache-Control": "no-store",
        })
