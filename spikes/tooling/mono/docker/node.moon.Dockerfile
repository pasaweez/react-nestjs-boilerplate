# syntax=docker/dockerfile:1
# Node service image, scaffolded with `moon docker scaffold` (moon docker guide, staged variant).
# docker build -f docker/node.moon.Dockerfile --build-arg PROJECT=api --build-arg PKG=@rnb/api -t tool-api-moon .
ARG RUNTIME=node:24-alpine
FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /app

FROM base AS skeleton
ARG PROJECT=api
RUN npm install -g @moonrepo/cli@2.6.10
COPY . .
RUN moon docker scaffold ${PROJECT}

FROM base AS build
ARG PROJECT=api
ARG PKG=@rnb/api
RUN npm install -g @moonrepo/cli@2.6.10
COPY --from=skeleton /app/.moon/docker/configs .
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile
COPY --from=skeleton /app/.moon/docker/sources .
COPY tsconfig.base.json ./
RUN moon run ${PROJECT}:build
RUN pnpm --filter=${PKG} deploy --prod --legacy /deploy

FROM ${RUNTIME} AS run
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 DB_URL=/tmp/api.sqlite
COPY --from=build /deploy .
USER node
CMD ["node", "dist/main.js"]
