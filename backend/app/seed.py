import os
import secrets
import sys

from app.infrastructure.db import Membership, Tenant, User, database_url, sessions
from app.permissions import ROLE_PERMISSIONS
from app.infrastructure.security import hash_password


def seed(db, password, viewer_password=None, sample_admin_password=None):
    if db.get(User, "dev-admin") is None and len(password) < 12:
        raise ValueError("Development password must have at least 12 characters")
    if (viewer_password is not None and db.get(User, "dev-viewer") is None
            and len(viewer_password) < 12):
        raise ValueError("Development viewer password must have at least 12 characters")
    if (sample_admin_password is not None and db.get(User, "demo-admin") is None
            and len(sample_admin_password) < 12):
        raise ValueError("Development sample admin password must have at least 12 characters")
    for code, name in (("dev-food", "開発用 食品"), ("dev-pharma", "開発用 医薬品")):
        if db.get(Tenant, code) is None:
            db.add(Tenant(code=code, name=name))
    if db.get(User, "dev-admin") is None:
        db.add(User(username="dev-admin", password_hash=hash_password(password)))
    if viewer_password is not None and db.get(User, "dev-viewer") is None:
        db.add(User(username="dev-viewer", password_hash=hash_password(viewer_password)))
    if sample_admin_password is not None and db.get(User, "demo-admin") is None:
        db.add(User(username="demo-admin", password_hash=hash_password(sample_admin_password)))
    db.flush()
    for code in ("dev-food", "dev-pharma"):
        if db.get(Membership, ("dev-admin", code)) is None:
            db.add(Membership(username="dev-admin", tenant=code, role="admin"))
        if viewer_password is not None and db.get(Membership, ("dev-viewer", code)) is None:
            db.add(Membership(username="dev-viewer", tenant=code, role="viewer"))
        if sample_admin_password is not None and db.get(Membership, ("demo-admin", code)) is None:
            db.add(Membership(username="demo-admin", tenant=code, role="admin"))
    db.commit()


def seed_role_demos(db):
    if db.get(Tenant, "dev-food") is None:
        raise SystemExit("Run the development seed before creating role demos")
    created = []
    for role in ("admin", *ROLE_PERMISSIONS, "viewer"):
        username = f"role-demo-{role}"
        if db.get(User, username) is not None:
            continue
        password = secrets.token_urlsafe(18)
        db.add(User(username=username, password_hash=hash_password(password)))
        db.flush()
        db.add(Membership(username=username, tenant="dev-food", role=role))
        created.append((username, password))
    for legacy_role in ("warehouse", "finance"):
        username = f"role-demo-{legacy_role}"
        membership = db.get(Membership, (username, "dev-food"))
        if membership and membership.role == legacy_role:
            membership.role = "office"
            db.get(User, username).active = False
    db.commit()
    return created


if __name__ == "__main__":
    environment = os.getenv("APP_ENV")
    if environment not in {"development", "preview"}:
        raise SystemExit("The development seed requires APP_ENV=development or APP_ENV=preview")
    role_demos = sys.argv[1:] == ["--role-demos"]
    if sys.argv[1:] and not role_demos:
        raise SystemExit("Usage: python -m app.seed [--role-demos]")
    if role_demos and environment != "development":
        raise SystemExit("Role demos can only be created in development")
    with sessions(database_url())() as session:
        if role_demos:
            for username, password in seed_role_demos(session):
                print(f"{username}\t{password}")
        else:
            seed(session, os.environ["DEV_ADMIN_PASSWORD"], os.getenv("DEV_VIEWER_PASSWORD"),
                 os.getenv("DEV_SAMPLE_ADMIN_PASSWORD"))
