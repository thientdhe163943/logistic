import sqlalchemy as sa
from alembic import op

revision = "0003_master_owner_scope"
down_revision = "0002_dispatch_drafts"

NAMING = {"uq": "uq_%(table_name)s_%(column_0_N_name)s"}
SCOPED_KINDS = ("product", "store", "vendor", "tariff")


def upgrade():
    op.add_column("masters", sa.Column("owner_scope", sa.String(80), nullable=False, server_default=""))
    bind = op.get_bind()
    if not op.get_context().as_sql:
        masters = sa.table("masters", sa.column("id", sa.Integer()), sa.column("kind", sa.String()),
                           sa.column("attributes", sa.JSON()), sa.column("owner_scope", sa.String()))
        rows = bind.execute(sa.select(masters).where(masters.c.kind.in_(SCOPED_KINDS))).mappings().all()
        for row in rows:
            owner = row["attributes"].get("owner")
            if isinstance(owner, str) and 0 < len(owner) <= 80:
                bind.execute(masters.update().where(masters.c.id == row["id"]).values(owner_scope=owner))
    else:
        op.execute("""
            UPDATE masters SET owner_scope = attributes->>'owner'
            WHERE kind IN ('product', 'store', 'vendor', 'tariff')
            AND json_typeof(attributes->'owner') = 'string'
            AND length(attributes->>'owner') BETWEEN 1 AND 80
        """)
    constraint = "uq_masters_tenant_kind_code" if bind.dialect.name == "sqlite" else "masters_tenant_kind_code_key"
    with op.batch_alter_table("masters", naming_convention=NAMING) as batch:
        batch.drop_constraint(constraint, type_="unique")
        batch.alter_column("owner_scope", existing_type=sa.String(80), server_default=None)
        batch.create_unique_constraint("uq_master_scoped_code", ["tenant", "kind", "owner_scope", "code"])


def downgrade():
    bind = op.get_bind()
    constraint = "uq_masters_tenant_kind_code" if bind.dialect.name == "sqlite" else "masters_tenant_kind_code_key"
    with op.batch_alter_table("masters", naming_convention=NAMING) as batch:
        batch.drop_constraint("uq_master_scoped_code", type_="unique")
        batch.create_unique_constraint(constraint, ["tenant", "kind", "code"])
        batch.drop_column("owner_scope")
