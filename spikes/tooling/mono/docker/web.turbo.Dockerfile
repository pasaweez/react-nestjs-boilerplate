# syntax=docker/dockerfile:1
FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /app

FROM base AS prune
RUN npm install -g turbo@2.11.17
COPY . .
RUN turbo prune @rnb/web --docker

FROM base AS build
COPY --from=prune /app/out/json/ .
COPY --from=prune /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile
COPY --from=prune /app/out/full/ .
# turbo prune only copies workspaces: root files that workspaces extend must be copied by hand
COPY tsconfig.base.json ./
RUN pnpm exec turbo run build --filter=@rnb/web

FROM nginx:alpine AS run
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
