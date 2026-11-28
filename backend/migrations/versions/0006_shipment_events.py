import sqlalchemy as sa
from alembic import op

revision = "0006_shipment_events"
down_revision = "0005_stock_receipts"


def upgrade():
    op.add_column("dispatch_drafts", sa.Column("confirmed", sa.Boolean(), server_default=sa.false(), nullable=False))
    op.create_table(
        "shipment_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("tenant", sa.String(40), sa.ForeignKey("tenants.code"), nullable=False),
        sa.Column("day", sa.String(10), nullable=False),
        sa.Column("source_revision", sa.Integer(), nullable=False),
        sa.Column("kind", sa.String(12), nullable=False),
        sa.Column("reverses_id", sa.Integer(), sa.ForeignKey("shipment_events.id"), unique=True),
        sa.Column("actor", sa.String(80), nullable=False),
        sa.Column("created_at", sa.Integer(), nullable=False),
        sa.Column("actuals", sa.JSON(), nullable=False),
        sa.UniqueConstraint("tenant", "day", "source_revision", name="uq_shipment_event_revision"),
    )
    op.create_table(
        "stock_movements",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("event_id", sa.Integer(), sa.ForeignKey("shipment_events.id"), nullable=False),
        sa.Column("receipt_id", sa.Integer(), sa.ForeignKey("stock_receipts.id"), nullable=False),
        sa.Column("shipment_key", sa.String(48), nullable=False),
        sa.Column("delta", sa.Numeric(18, 3), nullable=False),
        sa.Column("reverses_id", sa.Integer(), sa.ForeignKey("stock_movements.id"), unique=True),
    )
    for column in ("event_id", "receipt_id"):
        op.create_index(f"ix_stock_movements_{column}", "stock_movements", [column])


def downgrade():
    op.drop_table("stock_movements")
    op.drop_table("shipment_events")
    op.drop_column("dispatch_drafts", "confirmed")
