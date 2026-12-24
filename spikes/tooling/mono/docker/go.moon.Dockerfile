# syntax=docker/dockerfile:1
# moon scaffold keeps go.work and the go.mod of api-go and its dependencies; the Go toolchain comes from the golang image (system go).
FROM golang:1.27-alpine AS base
RUN apk add --no-cache nodejs npm && npm install -g @moonrepo/cli@2.6.10 pnpm@11.25.0
WORKDIR /app

FROM base AS skeleton
COPY . .
RUN moon docker scaffold api-go

FROM base AS build
COPY --from=skeleton /app/.moon/docker/configs .
COPY --from=skeleton /app/.moon/docker/sources .
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build \
    cd apps/api-go && CGO_ENABLED=0 go build -trimpath -ldflags='-s -w' -o /out/api ./cmd/api

FROM gcr.io/distroless/static-debian13 AS run
COPY --from=build /out/api /api
USER nonroot
ENTRYPOINT ["/api"]
