# syntax=docker/dockerfile:1
# Go service: turbo prune keeps apps/api-go and the contracts package it generates from.
FROM node:24-alpine AS prune
RUN npm install -g turbo@2.11.17
WORKDIR /app
COPY . .
RUN turbo prune @rnb/api-go --docker

FROM golang:1.27-alpine AS build
WORKDIR /src
COPY --from=prune /app/out/full/ .
COPY go.work ./go.work
WORKDIR /src/apps/api-go
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 go build -trimpath -ldflags='-s -w' -o /out/api ./cmd/api

FROM gcr.io/distroless/static-debian13 AS run
COPY --from=build /out/api /api
USER nonroot
ENTRYPOINT ["/api"]
