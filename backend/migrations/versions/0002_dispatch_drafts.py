import sqlalchemy as sa
from alembic import op

revision = "0002_dispatch_drafts"
down_revision = "0001_foundation"


def upgrade():
    op.create_table(
        "dispatch_drafts",
        sa.Column("tenant", sa.String(40), sa.ForeignKey("tenants.code"), primary_key=True),
        sa.Column("day", sa.String(10), primary_key=True),
        sa.Column("assignments", sa.JSON(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
    )


def downgrade():
    op.drop_table("dispatch_drafts")
