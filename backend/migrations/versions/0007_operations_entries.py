import sqlalchemy as sa
from alembic import op

revision = "0007_operations_entries"
down_revision = "0006_shipment_events"


def upgrade():
    op.create_table(
        "operations_entries",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("tenant", sa.String(40), sa.ForeignKey("tenants.code"), nullable=False),
        sa.Column("kind", sa.String(12), nullable=False),
        sa.Column("record_key", sa.String(80), nullable=False),
        sa.Column("day", sa.String(10), nullable=False),
        sa.Column("data", sa.JSON(), nullable=False),
        sa.Column("actor", sa.String(80), nullable=False),
        sa.Column("updated_at", sa.Integer(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.UniqueConstraint("tenant", "kind", "record_key", name="uq_operations_entry"),
    )
    op.create_index("ix_operations_scope_day", "operations_entries", ["tenant", "kind", "day"])


def downgrade():
    op.drop_table("operations_entries")
