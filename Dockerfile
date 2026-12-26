# Two images: `server` for api, events, worker and mcp (compose picks the command), `web` for the
# web files. Names and tags: docs/RELEASING.md.
FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS base
# Prisma 6 (events) needs OpenSSL, which the slim image does not have.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
ENV TURBO_TELEMETRY_DISABLED=1 CHECKPOINT_DISABLE=1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# The version comes from `packageManager`. Node 26 images have no corepack.
RUN npm install -g "$(node -p 'require("./package.json").packageManager')" && pnpm fetch
COPY . .
# Not --offline: pnpm may need package metadata for its supply-chain check, and `fetch` does not keep it.
RUN pnpm install --prefer-offline --frozen-lockfile
# Public, and built into the browser bundle.
ARG VITE_API_URL=http://localhost:3000
ARG VITE_BASE_PATH=
# The web build refuses a bad VITE_BASE_PATH, so sed only gets a good one.
RUN VITE_API_URL="$VITE_API_URL" VITE_BASE_PATH="$VITE_BASE_PATH" pnpm build \
  && sed -i "s|@BASE_PATH@|$VITE_BASE_PATH|g" apps/web/nginx.conf

# Installs again without dev dependencies, web and the tests.
FROM build AS server-files
RUN rm -rf node_modules apps/*/node_modules packages/*/node_modules scripts/test/cross/node_modules \
  && CI=true pnpm install --prefer-offline --frozen-lockfile --prod \
    --filter '@repo/api...' --filter '@repo/events...' --filter '@repo/mcp...' \
  && rm -rf apps/web apps/*/.turbo

FROM base AS server
ENV NODE_ENV=production CHECKPOINT_DISABLE=1
# By name: the release builds from the git URL, where .dockerignore does not apply.
COPY --from=server-files /app/LICENSE ./
COPY --from=server-files /app/node_modules ./node_modules
COPY --from=server-files /app/packages ./packages
COPY --from=server-files /app/apps ./apps
# api keeps its SQLite file here. A new named volume copies this owner.
RUN mkdir /data && chown node:node /data
USER node

FROM nginxinc/nginx-unprivileged:1.29-alpine@sha256:0c79d56aee561a1d81c63f00eee5fb5fe29279560cdc55e91425133104c7fbe6 AS web
ARG VITE_BASE_PATH=
COPY --from=build /app/apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html$VITE_BASE_PATH/app
