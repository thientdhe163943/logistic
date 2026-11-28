FROM golang:1.26-alpine@sha256:ecb67f987aa1a57794c91d19ade7ae0209f2f0f5496aaef9e6ae85ddf92d02ab AS esbuild_compiler
ARG ESBUILD_VERSION=0.25.12
RUN CGO_ENABLED=0 go install github.com/evanw/esbuild/cmd/esbuild@v${ESBUILD_VERSION}

FROM node:22-slim
WORKDIR /workspace/frontend
COPY frontend/package*.json ./
# Replace the bundled executable in the install layer to keep it out of the image.
COPY --from=esbuild_compiler /go/bin/esbuild /usr/local/bin/esbuild
RUN npm ci \
    && test "$(esbuild --version)" = "$(node -p "require('esbuild/package.json').version")" \
    && esbuild_dir="$(dirname "$(node -p "require.resolve('@esbuild/linux-' + process.arch + '/package.json')")")" \
    && cp /usr/local/bin/esbuild "$esbuild_dir/bin/esbuild" \
    && cp /usr/local/bin/esbuild node_modules/esbuild/bin/esbuild
COPY frontend .
COPY assets/tokens.css /workspace/assets/tokens.css
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
