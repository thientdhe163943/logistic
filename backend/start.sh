#!/bin/sh
set -eu

alembic upgrade head
if [ "${APP_ENV:-}" = preview ]; then
    python -m app.seed
fi
exec uvicorn app.main:app_factory --factory --host 0.0.0.0 --port "${PORT:-8000}" --no-access-log
