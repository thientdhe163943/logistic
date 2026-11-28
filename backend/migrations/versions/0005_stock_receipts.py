import sqlalchemy as sa
from alembic import op

revision = "0005_stock_receipts"
down_revision = "0004_solver_result"


def upgrade():
    op.create_table(
        "stock_receipts", sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("tenant", sa.String(40), sa.ForeignKey("tenants.code"), nullable=False),
        sa.Column("reference", sa.String(80), nullable=False),
        sa.Column("product_id", sa.Integer(), sa.ForeignKey("masters.id"), nullable=False),
        sa.Column("location_id", sa.Integer(), sa.ForeignKey("masters.id"), nullable=False),
        sa.Column("warehouse_id", sa.Integer(), sa.ForeignKey("masters.id"), nullable=False),
        sa.Column("owner", sa.String(80), nullable=False),
        sa.Column("lot", sa.String(100), nullable=False),
        sa.Column("expires_on", sa.String(10)),
        sa.Column("received_on", sa.String(10), nullable=False),
        sa.Column("quantity", sa.Numeric(18, 3), nullable=False),
        sa.UniqueConstraint("tenant", "reference", name="uq_stock_receipt_reference"),
    )
    op.create_index("ix_stock_receipts_tenant", "stock_receipts", ["tenant"])


def downgrade():
    op.drop_table("stock_receipts")
