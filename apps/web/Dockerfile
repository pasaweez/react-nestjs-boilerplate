# The image of `web`. Build it from the repo root: docker build -f apps/web/Dockerfile .
FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS build
WORKDIR /app
ENV TURBO_TELEMETRY_DISABLED=1 CHECKPOINT_DISABLE=1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# The version comes from `packageManager`. Node 26 images have no corepack.
RUN npm install -g "$(node -p 'require("./package.json").packageManager')"
# Only the package.json files first, so a change in the code keeps the installed packages.
COPY apps/web/package.json apps/web/
COPY packages/schemas/package.json packages/schemas/
# `.` is the repo root: it has typescript and turbo.
RUN pnpm install --frozen-lockfile --filter . --filter '@repo/web...'
COPY turbo.json tsconfig.base.json ./
COPY packages/schemas packages/schemas
# The API client is made from this file.
COPY apps/api/openapi.json apps/api/
COPY apps/web apps/web
# Public, and built into the browser bundle.
ARG VITE_API_URL=
ARG VITE_BASE_PATH=
# The web build refuses a bad VITE_BASE_PATH, so sed only gets a good one.
RUN VITE_API_URL="$VITE_API_URL" VITE_BASE_PATH="$VITE_BASE_PATH" pnpm build --filter=@repo/web \
  && sed -i "s|@BASE_PATH@|$VITE_BASE_PATH|g" apps/web/nginx.conf

FROM nginxinc/nginx-unprivileged:1.29-alpine@sha256:0c79d56aee561a1d81c63f00eee5fb5fe29279560cdc55e91425133104c7fbe6
ARG VITE_BASE_PATH=
COPY --from=build /app/apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html$VITE_BASE_PATH/app
