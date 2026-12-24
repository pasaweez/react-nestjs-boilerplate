# syntax=docker/dockerfile:1
FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /app

FROM base AS skeleton
RUN npm install -g @moonrepo/cli@2.6.10
COPY . .
RUN moon docker scaffold web

FROM base AS build
RUN npm install -g @moonrepo/cli@2.6.10
COPY --from=skeleton /app/.moon/docker/configs .
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile
COPY --from=skeleton /app/.moon/docker/sources .
COPY tsconfig.base.json ./
RUN moon run web:build

FROM nginx:alpine AS run
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
