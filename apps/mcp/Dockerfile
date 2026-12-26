# The image of `mcp`. Build it from the repo root: docker build -f apps/mcp/Dockerfile .
FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS base
WORKDIR /app

FROM base AS build
ENV TURBO_TELEMETRY_DISABLED=1 CHECKPOINT_DISABLE=1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# The version comes from `packageManager`. Node 26 images have no corepack.
RUN npm install -g "$(node -p 'require("./package.json").packageManager')"
# Only the package.json files first, so a change in the code keeps the installed packages.
COPY apps/mcp/package.json apps/mcp/
COPY packages/schemas/package.json packages/schemas/
# `.` is the repo root: it has typescript and turbo.
RUN pnpm install --frozen-lockfile --filter . --filter '@repo/mcp...'
COPY LICENSE turbo.json tsconfig.base.json ./
COPY packages/schemas packages/schemas
COPY apps/mcp apps/mcp
RUN pnpm build --filter=@repo/mcp
# Installs again without the dev dependencies.
RUN rm -rf node_modules apps/*/node_modules packages/*/node_modules apps/*/.turbo \
  && CI=true pnpm install --prefer-offline --frozen-lockfile --prod --filter '@repo/mcp...'

FROM base
ENV NODE_ENV=production CHECKPOINT_DISABLE=1
# By name: the release builds from the git URL, where .dockerignore does not apply.
COPY --from=build /app/LICENSE ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/packages packages
COPY --from=build /app/apps/mcp/package.json apps/mcp/
COPY --from=build /app/apps/mcp/dist apps/mcp/dist
COPY --from=build /app/apps/mcp/node_modules apps/mcp/node_modules
USER node
