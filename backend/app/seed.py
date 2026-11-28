import os

from app.db import Membership, Tenant, User, database_url, sessions
from app.security import hash_password


def seed(db, password):
    if len(password) < 12:
        raise ValueError("Development password must have at least 12 characters")
    for code, name in (("dev-food", "開発用 食品"), ("dev-pharma", "開発用 医薬品")):
        if db.get(Tenant, code) is None:
            db.add(Tenant(code=code, name=name))
    if db.get(User, "dev-admin") is None:
        db.add(User(username="dev-admin", password_hash=hash_password(password)))
    db.flush()
    for code in ("dev-food", "dev-pharma"):
        if db.get(Membership, ("dev-admin", code)) is None:
            db.add(Membership(username="dev-admin", tenant=code, role="admin"))
    db.commit()


if __name__ == "__main__":
    if os.getenv("APP_ENV") not in {"development", "preview"}:
        raise SystemExit("The development seed requires APP_ENV=development or APP_ENV=preview")
    with sessions(database_url())() as session:
        seed(session, os.environ["DEV_ADMIN_PASSWORD"])
