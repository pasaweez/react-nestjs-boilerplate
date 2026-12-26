---
status: accepted
date: 2026-12-26
decision-makers: owner
---

# 0046. An nginx gateway is the way in to the compose stack

## Context and Problem Statement

Compose opened one port each for `web`, `api` and `mcp`. A real deployment has one reverse proxy in front, so the path through a proxy was never tested. The fixed ports and image names also made two copies on one machine collide. How does the stack get one tested way in?

## Decision Drivers

* A test finds a mistake in the proxy rules
* `/internal/*` is not reachable from outside
* Rate limits still count each client, also with a proxy on the host in front
* Two copies run on one machine

## Considered Options

* An nginx gateway in compose
* Only an example nginx file in the docs
* The nginx of the `web` image as the gateway
* Traefik or Caddy

## Decision Outcome

Chosen option: "An nginx gateway in compose". The service `gateway` uses the same nginx image as `web`, with one template, `gateway/default.conf.template`.

* It listens on `127.0.0.1:${GATEWAY_PORT:-8080}`. `web`, `api` and `mcp` publish no port.
* It sends on only the paths of [ADR-0045](0045-one-base-path-for-every-public-path.md), and `/`. Every other path is 404.
* It replaces `X-Forwarded-For` with one address. With `GATEWAY_TRUSTED_PROXY` set, it takes the last address that this proxy wrote. `api` trusts the private address ranges.
* Compose has one public origin, `PUBLIC_URL`. The web app calls the origin of the page.
* It asks Docker DNS again every 5 s, so it finds a service that was created again.
* It writes no access log, and only critical errors: a URL can hold a sign-in code.

### Consequences

* Good, because the browser tests on compose go through a proxy
* Good, because one port is all that a host proxy needs
* Bad, because it is one more container
* Bad, because a response with big headers, such as cookies with a long redirect, gives 502 when it passes 16 KB
* Bad, because a request body over 1 MB gets 413. An app that raises the limit of `api` must raise it here too. No test
* Bad, because a quiet connection is cut after 60 s, so a long, silent MCP call would be cut. Not checked
* Bad, because for up to 5 s after a service is created again, the gateway can send to its old address
* Bad, because a Docker network outside the private ranges makes `api` ignore the header, and all clients share one rate limit count. No test
* Bad, because a 502 leaves no line in the gateway log
* Bad, because the trusted address can change after `docker compose down`, and nothing warns

### Confirmation

`pnpm test:e2e:compose` runs the browser tests through the gateway. `apps/web/e2e/gateway.spec.ts` checks the ports, the 404 paths and the rate limit counts of two clients. `apps/web/e2e/examples/base-path.spec.ts` checks two products behind one front proxy.

## Pros and Cons of the Options

### Only an example nginx file

* Good, because there is less to run
* Bad, because no test finds a mistake in it

### The nginx of the `web` image

* Good, because it is one container less
* Bad, because it mixes static files with the routing of the whole stack

### Traefik or Caddy

* Good, because both can do this
* Bad, because nginx is already in the stack

## More Information

[Deployment](../DEPLOYMENT.md#reverse-proxy) has the host proxy example and how to find the trusted address.
