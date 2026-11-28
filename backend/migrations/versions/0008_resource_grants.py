import sqlalchemy as sa
from alembic import op

revision = "0008_resource_grants"
down_revision = "0007_operations_entries"


def upgrade():
    op.create_table(
        "resource_grants",
        sa.Column("resource_id", sa.Integer(), sa.ForeignKey("masters.id"), primary_key=True),
        sa.Column("tenant", sa.String(40), sa.ForeignKey("tenants.code"), primary_key=True),
        sa.Column("permission", sa.String(8), nullable=False),
        sa.Column("actor", sa.String(80), nullable=False),
        sa.Column("updated_at", sa.Integer(), nullable=False),
        sa.CheckConstraint("permission IN ('view', 'use', 'revoked')", name="ck_shared_resource_permission"),
    )
    op.create_index("ix_resource_grants_tenant", "resource_grants", ["tenant"])
    op.create_index("ix_operations_kind_day", "operations_entries", ["kind", "day"])


def downgrade():
    op.drop_index("ix_operations_kind_day", table_name="operations_entries")
    op.drop_table("resource_grants")
