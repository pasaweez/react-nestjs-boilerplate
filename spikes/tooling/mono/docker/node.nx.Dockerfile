# syntax=docker/dockerfile:1
# Node service image, pruned with Nx prune targets (nx.dev "Pruning Projects for Deployment").
# Nx has no source-pruning step: the build stage copies the whole workspace. Only the run stage is small.
# docker build -f docker/node.nx.Dockerfile --build-arg PKG=@rnb/api --build-arg APP=api -t tool-api-nx .
ARG RUNTIME=node:24-alpine
FROM node:24-alpine AS build
ARG PKG=@rnb/api
ARG APP=api
RUN corepack enable
WORKDIR /app
ENV NX_DAEMON=false NX_NO_CLOUD=true NX_TUI=false
COPY . .
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile
RUN pnpm exec nx prune ${PKG}

FROM node:24-alpine AS deps
ARG APP=api
RUN corepack enable
WORKDIR /app
COPY --from=build /app/apps/${APP}/dist/ .
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store pnpm install --prod --frozen-lockfile

FROM ${RUNTIME} AS run
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 DB_URL=/tmp/api.sqlite
COPY --from=deps /app .
USER node
CMD ["node", "main.js"]
