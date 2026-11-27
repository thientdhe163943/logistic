FROM node:22-slim
WORKDIR /workspace/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend .
COPY assets/tokens.css /workspace/assets/tokens.css
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
