# syntax=docker/dockerfile:1
# Node service image, pruned with `turbo prune --docker`.
# Build from the repo root: docker build -f docker/node.turbo.Dockerfile --build-arg PKG=@rnb/api -t tool-api-turbo .
ARG RUNTIME=node:24-alpine
FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /app

FROM base AS prune
ARG PKG=@rnb/api
RUN npm install -g turbo@2.11.17
COPY . .
RUN turbo prune ${PKG} --docker

FROM base AS build
ARG PKG=@rnb/api
COPY --from=prune /app/out/json/ .
COPY --from=prune /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile
COPY --from=prune /app/out/full/ .
# turbo prune only copies workspaces: root files that workspaces extend must be copied by hand
COPY tsconfig.base.json ./
RUN pnpm exec turbo run build --filter=${PKG}
RUN pnpm --filter=${PKG} deploy --prod --legacy /deploy

# Slim runtime: only a stripped node binary on plain alpine (drops npm, corepack, yarn from the node image).
FROM alpine:3.22 AS nodebin
RUN apk add --no-cache binutils
COPY --from=node:24-alpine /usr/local/bin/node /node
RUN strip --strip-unneeded /node

FROM alpine:3.22 AS run-slim
RUN apk add --no-cache libstdc++ && adduser -D -u 1000 node
COPY --from=nodebin /node /usr/local/bin/node
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 DB_URL=/tmp/api.sqlite
COPY --from=build /deploy .
USER node
CMD ["node", "dist/main.js"]

FROM ${RUNTIME} AS run
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 DB_URL=/tmp/api.sqlite
COPY --from=build /deploy .
USER node
CMD ["node", "dist/main.js"]
