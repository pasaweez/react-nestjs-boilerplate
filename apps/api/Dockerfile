# The image of `api`. Build it from the repo root: docker build -f apps/api/Dockerfile .
FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS base
# The Prisma CLI needs OpenSSL, which the slim image does not have.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
ENV TURBO_TELEMETRY_DISABLED=1 CHECKPOINT_DISABLE=1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# The version comes from `packageManager`. Node 26 images have no corepack.
RUN npm install -g "$(node -p 'require("./package.json").packageManager')"
# Only the package.json files first, so a change in the code keeps the installed packages.
COPY apps/api/package.json apps/api/
COPY packages/nest-common/package.json packages/nest-common/
COPY packages/schemas/package.json packages/schemas/
# `.` is the repo root: it has typescript and turbo.
RUN pnpm install --frozen-lockfile --filter . --filter '@repo/api...'
COPY LICENSE turbo.json tsconfig.base.json ./
COPY packages/nest-common packages/nest-common
COPY packages/schemas packages/schemas
COPY apps/api apps/api
RUN pnpm build --filter=@repo/api
# Installs again without the dev dependencies.
RUN rm -rf node_modules apps/*/node_modules packages/*/node_modules apps/*/.turbo \
  && CI=true pnpm install --prefer-offline --frozen-lockfile --prod --filter '@repo/api...'

FROM base
ENV NODE_ENV=production CHECKPOINT_DISABLE=1
# By name: the release builds from the git URL, where .dockerignore does not apply.
COPY --from=build /app/LICENSE ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/packages packages
COPY --from=build /app/apps/api/package.json /app/apps/api/prisma.config.ts /app/apps/api/openapi.json /app/apps/api/asyncapi.yaml apps/api/
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/api/node_modules apps/api/node_modules
COPY --from=build /app/apps/api/prisma apps/api/prisma
COPY --from=build /app/apps/api/scripts apps/api/scripts
COPY --from=build /app/apps/api/src apps/api/src
# api keeps its SQLite file here. A new named volume copies this owner.
RUN mkdir /data && chown node:node /data
USER node
