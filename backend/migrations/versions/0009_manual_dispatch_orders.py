import sqlalchemy as sa
from alembic import op

revision = "0009_manual_dispatch_orders"
down_revision = "0008_resource_grants"


def upgrade():
    op.add_column("dispatch_drafts", sa.Column("manual_orders", sa.JSON(), nullable=False, server_default="{}"))


def downgrade():
    op.drop_column("dispatch_drafts", "manual_orders")
