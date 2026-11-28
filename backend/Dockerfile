FROM node:22-slim AS solver_runtime
FROM python:3.12-slim
WORKDIR /app
COPY --from=solver_runtime /usr/local/bin/node /usr/local/bin/node
COPY backend/requirements.txt .
RUN pip install --no-cache-dir pip==26.3 \
    && pip install --no-cache-dir -r requirements.txt \
    && pip check \
    && pip uninstall -y pip
COPY backend/app app
COPY backend/alembic.ini .
COPY backend/migrations migrations
COPY prototype/solver.js /prototype/solver.js
ENV LOGISTICS_SOLVER_SOURCE=/prototype/solver.js
RUN useradd --system --uid 10001 logistics
USER logistics
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app_factory --factory --host 0.0.0.0 --no-access-log"]
