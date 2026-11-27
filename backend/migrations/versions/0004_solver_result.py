import sqlalchemy as sa
from alembic import op

revision = "0004_solver_result"
down_revision = "0003_master_owner_scope"


def upgrade():
    op.add_column("dispatch_drafts", sa.Column("solver_result", sa.JSON(), nullable=True))


def downgrade():
    op.drop_column("dispatch_drafts", "solver_result")
