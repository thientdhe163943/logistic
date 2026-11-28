import sqlalchemy as sa
from alembic import op

revision = "0001_foundation"
down_revision = None


def upgrade():
    op.create_table("tenants", sa.Column("code", sa.String(40), primary_key=True),
                    sa.Column("name", sa.String(120), nullable=False))
    op.create_table("users", sa.Column("username", sa.String(80), primary_key=True),
                    sa.Column("password_hash", sa.String(160), nullable=False),
                    sa.Column("active", sa.Boolean(), nullable=False))
    op.create_table("memberships",
                    sa.Column("username", sa.String(80), sa.ForeignKey("users.username"), primary_key=True),
                    sa.Column("tenant", sa.String(40), sa.ForeignKey("tenants.code"), primary_key=True),
                    sa.Column("role", sa.String(24), nullable=False))
    op.create_table("login_sessions", sa.Column("digest", sa.String(64), primary_key=True),
                    sa.Column("username", sa.String(80), sa.ForeignKey("users.username"), nullable=False),
                    sa.Column("expires", sa.Integer(), nullable=False))
    op.create_index("ix_login_sessions_username", "login_sessions", ["username"])
    op.create_index("ix_login_sessions_expires", "login_sessions", ["expires"])
    op.create_table("masters", sa.Column("id", sa.Integer(), primary_key=True),
                    sa.Column("tenant", sa.String(40), sa.ForeignKey("tenants.code"), nullable=False),
                    sa.Column("kind", sa.String(40), nullable=False),
                    sa.Column("code", sa.String(80), nullable=False),
                    sa.Column("name", sa.String(160), nullable=False),
                    sa.Column("attributes", sa.JSON(), nullable=False),
                    sa.Column("active", sa.Boolean(), nullable=False),
                    sa.Column("revision", sa.Integer(), nullable=False),
                    sa.UniqueConstraint("tenant", "kind", "code"))
    op.create_table("audit_events", sa.Column("id", sa.Integer(), primary_key=True),
                    sa.Column("tenant", sa.String(40), sa.ForeignKey("tenants.code"), nullable=False),
                    sa.Column("actor", sa.String(80), nullable=False),
                    sa.Column("operation", sa.String(40), nullable=False),
                    sa.Column("target", sa.String(160), nullable=False),
                    sa.Column("before", sa.JSON()), sa.Column("after", sa.JSON()),
                    sa.Column("at", sa.Integer(), nullable=False))
    op.create_index("ix_audit_events_tenant", "audit_events", ["tenant"])
    op.create_table("import_batches", sa.Column("id", sa.Integer(), primary_key=True),
                    sa.Column("tenant", sa.String(40), sa.ForeignKey("tenants.code"), nullable=False),
                    sa.Column("owner", sa.String(20), nullable=False),
                    sa.Column("fingerprint", sa.String(64), nullable=False),
                    sa.Column("filename", sa.String(255), nullable=False),
                    sa.Column("rows", sa.JSON(), nullable=False),
                    sa.Column("created_at", sa.Integer(), nullable=False),
                    sa.UniqueConstraint("tenant", "owner", "fingerprint"))


def downgrade():
    for table in ("import_batches", "audit_events", "masters", "login_sessions", "memberships", "users", "tenants"):
        op.drop_table(table)
