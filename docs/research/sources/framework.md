# Sources: backend framework (docs claims)

Fetch date for every entry: 2026-12-19. Each quote below was checked by `spikes/framework/bench/claims.py` against the raw file (whitespace-normalized); the script aborts if a quote is not found. Raw files came from `gh api -H "Accept: application/vnd.github.raw"` on the repos named in each URL, and from `curl` for go.dev and pkg.go.dev (tags stripped). Where the page says nothing, the entry says NOT FOUND with what was searched; that is an absence, not a quote. Versions measured are in `docs/research/framework.md`.


## nestjs

- layout: "The CLI creates a `project-name` directory, installs the dependencies, generates a few boilerplate files, and populates a `src/` directory with several core files."  
  URL: https://github.com/nestjs/docs.nestjs.com/blob/HEAD/content/first-steps.md (fetched 2026-12-19)
- modules: "A module is a class annotated with the `@Module()` decorator."  
  URL: https://github.com/nestjs/docs.nestjs.com/blob/HEAD/content/modules.md (fetched 2026-12-19)
- modules: "The CLI asks which module system to use: ESM (the default), which uses Vitest as the test runner, or CommonJS, which uses Jest."  
  URL: https://github.com/nestjs/docs.nestjs.com/blob/HEAD/content/first-steps.md (fetched 2026-12-19)  
  Note: JS module format, not Nest modules
- di: "technique in which you delegate the instantiation of dependencies to the IoC container (in our case, the NestJS runtime system) instead of instantiating them imperatively in your own code."  
  URL: https://github.com/nestjs/docs.nestjs.com/blob/HEAD/content/fundamentals/dependency-injection.md (fetched 2026-12-19)
- testing: "The `@nestjs/testing` package provides a set of utilities for a more robust testing process."  
  URL: https://github.com/nestjs/docs.nestjs.com/blob/HEAD/content/fundamentals/unit-testing.md (fetched 2026-12-19)
- openapi: "that generates such a specification from decorators in your code."  
  URL: https://github.com/nestjs/docs.nestjs.com/blob/HEAD/content/openapi/introduction.md (fetched 2026-12-19)
- websocket: "Nest supports two WebSocket platforms out of the box:"  
  URL: https://github.com/nestjs/docs.nestjs.com/blob/HEAD/content/websockets/gateways.md (fetched 2026-12-19)
- socketio: "$ npm i --save @nestjs/websockets @nestjs/platform-socket.io"  
  URL: https://github.com/nestjs/docs.nestjs.com/blob/HEAD/content/websockets/gateways.md (fetched 2026-12-19)  
  Note: install line for the socket.io platform
- ratelimit: "`ttl`, the time to live in milliseconds, and `limit`, the maximum number of requests within the `ttl`."  
  URL: https://github.com/nestjs/docs.nestjs.com/blob/HEAD/content/security/rate-limiting.md (fetched 2026-12-19)
- validation: "`ValidationPipe` validates classes decorated with [class-validator](https://github.com/typestack/class-validator) rules."  
  URL: https://github.com/nestjs/docs.nestjs.com/blob/HEAD/content/application/validation.md (fetched 2026-12-19)

## fastify

- layout: "a separate tool for scaffolding and managing Fastify projects."  
  URL: https://github.com/fastify/fastify/blob/HEAD/docs/Guides/Getting-Started.md (fetched 2026-12-19)  
  Note: NOT FOUND: no folder layout is defined in the core docs; closest is the separate fastify-cli scaffolder
- modules: "As with JavaScript, where everything is an object, with Fastify everything is a plugin."  
  URL: https://github.com/fastify/fastify/blob/HEAD/docs/Guides/Getting-Started.md (fetched 2026-12-19)
- modules: "A fundamental feature of Fastify is the "encapsulation context.""  
  URL: https://github.com/fastify/fastify/blob/HEAD/docs/Reference/Encapsulation.md (fetched 2026-12-19)
- di: "This feature enables plugin *encapsulation* and *inheritance*, creating a *directed acyclic graph* (DAG) and avoiding cross-dependency issues."  
  URL: https://github.com/fastify/fastify/blob/HEAD/docs/Reference/Plugins.md (fetched 2026-12-19)  
  Note: NOT FOUND: no DI container in the core docs; closest is plugin encapsulation plus decorators
- testing: "Fastify comes with built-in support for fake HTTP injection thanks to"  
  URL: https://github.com/fastify/fastify/blob/HEAD/docs/Guides/Testing.md (fetched 2026-12-19)
- openapi: "Plugin for serving Swagger/OpenAPI documentation for Fastify, supporting dynamic generation."  
  URL: https://github.com/fastify/fastify/blob/HEAD/docs/Guides/Ecosystem.md (fetched 2026-12-19)  
  Note: core plugin list, separate package @fastify/swagger
- websocket: "WebSocket support for Fastify."  
  URL: https://github.com/fastify/fastify/blob/HEAD/docs/Guides/Ecosystem.md (fetched 2026-12-19)  
  Note: core plugin list, separate package @fastify/websocket
- socketio: not found. NOT FOUND: the word "socket.io" does not appear in docs/Guides/Ecosystem.md  
  URL searched: https://github.com/fastify/fastify/blob/HEAD/docs/Guides/Ecosystem.md (fetched 2026-12-19)
- ratelimit: "A low overhead rate limiter for your routes."  
  URL: https://github.com/fastify/fastify/blob/HEAD/docs/Guides/Ecosystem.md (fetched 2026-12-19)  
  Note: core plugin list, separate package @fastify/rate-limit
- validation: "to validate routes and serialize outputs."  
  URL: https://github.com/fastify/fastify/blob/HEAD/docs/Reference/Validation-and-Serialization.md (fetched 2026-12-19)

## hono

- layout: "Use `app.route()` to build a larger application."  
  URL: https://github.com/honojs/website/blob/HEAD/docs/guides/best-practices.md (fetched 2026-12-19)  
  Note: no fixed folder layout found; app.route() composition
- modules: "Then, import them and mount on the paths `/authors` and `/books` with `app.route()`."  
  URL: https://github.com/honojs/website/blob/HEAD/docs/guides/best-practices.md (fetched 2026-12-19)
- di: not found. NOT FOUND: no DI container in the docs read (best-practices, stacks, testing)  
  URL searched: https://github.com/honojs/website/blob/HEAD/docs/concepts/stacks.md (fetched 2026-12-19)
- testing: "You can then use the useful `app.request` method."  
  URL: https://github.com/honojs/website/blob/HEAD/docs/guides/testing.md (fetched 2026-12-19)
- openapi: "### OpenAPI"  
  URL: https://github.com/honojs/website/blob/HEAD/docs/middleware/third-party.md (fetched 2026-12-19)  
  Note: third-party list heading; first entry Zod OpenAPI (honojs/middleware)
- websocket: "WebSocket Helper is a helper for server-side WebSockets in Hono applications."  
  URL: https://github.com/honojs/website/blob/HEAD/docs/helpers/websocket.md (fetched 2026-12-19)
- socketio: not found. NOT FOUND: Socket.IO is not mentioned in docs/helpers/websocket.md  
  URL searched: https://github.com/honojs/website/blob/HEAD/docs/helpers/websocket.md (fetched 2026-12-19)
- ratelimit: "[Hono Rate Limiter](https://github.com/rhinobase/hono-rate-limiter)"  
  URL: https://github.com/honojs/website/blob/HEAD/docs/middleware/third-party.md (fetched 2026-12-19)  
  Note: third-party only; not in docs/middleware/builtin (listing checked 2026-12-19)
- validation: "Hono provides only a very thin Validator."  
  URL: https://github.com/honojs/website/blob/HEAD/docs/guides/validation.md (fetched 2026-12-19)

## express

- layout: "Use the application generator tool, `express-generator`, to quickly create an application skeleton."  
  URL: https://github.com/expressjs/expressjs.com/blob/HEAD/src/content/docs/en/5x/starter/generator.mdx (fetched 2026-12-19)
- modules: "Use the `express.Router` class to create modular, mountable route handlers."  
  URL: https://github.com/expressjs/expressjs.com/blob/HEAD/src/content/docs/en/5x/guide/routing.mdx (fetched 2026-12-19)
- di: "Express is a routing and middleware web framework with minimal functionality of its own"  
  URL: https://github.com/expressjs/expressjs.com/blob/HEAD/src/content/docs/en/5x/guide/using-middleware.mdx (fetched 2026-12-19)  
  Note: NOT FOUND: no DI in docs; quote shows the minimal scope
- testing: not found. NOT FOUND: no testing helpers in the 5x docs tree (guide, starter, advanced listing)  
  URL searched: https://github.com/expressjs/expressjs.com/blob/HEAD/src/content/docs/en/5x/starter/faq.mdx (fetched 2026-12-19)
- openapi: not found. NOT FOUND: no OpenAPI or Swagger entry in the middleware list  
  URL searched: https://github.com/expressjs/expressjs.com/blob/HEAD/src/content/pages/en/resources/middleware/index.mdx (fetched 2026-12-19)
- websocket: not found. NOT FOUND: no WebSocket or Socket.IO entry in the middleware list  
  URL searched: https://github.com/expressjs/expressjs.com/blob/HEAD/src/content/pages/en/resources/middleware/index.mdx (fetched 2026-12-19)
- ratelimit: "package provides tools to make this technique easy and fast."  
  URL: https://github.com/expressjs/expressjs.com/blob/HEAD/src/content/pages/en/advanced/best-practice-security.mdx (fetched 2026-12-19)  
  Note: third-party package rate-limiter-flexible recommended; no built-in limiter
- validation: not found. NOT FOUND: no validator in the Express middleware list; validation is user-supplied  
  URL searched: https://github.com/expressjs/expressjs.com/blob/HEAD/src/content/pages/en/resources/middleware/index.mdx (fetched 2026-12-19)

## adonisjs

- layout: "When you create a new AdonisJS application, it comes with a thoughtful default folder structure designed to keep projects tidy, predictable, and easy to refactor."  
  URL: https://github.com/adonisjs/v7-docs/blob/HEAD/content/start/folder_structure.md (fetched 2026-12-19)
- modules: "description: Learn about service providers in AdonisJS and how to use lifecycle hooks to execute code during application startup and shutdown."  
  URL: https://github.com/adonisjs/v7-docs/blob/HEAD/content/guides/concepts/service_providers.md (fetched 2026-12-19)
- di: "description: Learn how dependency injection works in AdonisJS and how to use the IoC container to manage class dependencies automatically."  
  URL: https://github.com/adonisjs/v7-docs/blob/HEAD/content/guides/concepts/dependency_injection.md (fetched 2026-12-19)
- testing: "description: Learn how to test JSON API endpoints in AdonisJS using Japa's API client."  
  URL: https://github.com/adonisjs/v7-docs/blob/HEAD/content/guides/testing/api_tests.md (fetched 2026-12-19)
- openapi: not found. NOT FOUND: no OpenAPI or Swagger page in the v7-docs file tree (grep of all paths, 2026-12-19)  
  URL searched: https://github.com/adonisjs/v7-docs/blob/HEAD/content/ (fetched 2026-12-19)
- websocket: not found. NOT FOUND: no WebSocket or Socket.IO page in the v7-docs file tree (grep of all paths, 2026-12-19)  
  URL searched: https://github.com/adonisjs/v7-docs/blob/HEAD/content/ (fetched 2026-12-19)
- ratelimit: "description: Protect your web application or API server from abuse by implementing rate limits using the @adonisjs/limiter package."  
  URL: https://github.com/adonisjs/v7-docs/blob/HEAD/content/guides/security/rate_limiting.md (fetched 2026-12-19)
- validation: "description: Learn how to validate user input in AdonisJS using VineJS validators at the controller level."  
  URL: https://github.com/adonisjs/v7-docs/blob/HEAD/content/guides/basics/validation.md (fetched 2026-12-19)

## net/http

- layout: "Server projects typically won’t have packages for export, since a server is usually a self-contained binary (or a group of binaries)."  
  URL: https://go.dev/doc/modules/layout (fetched 2026-12-19)  
  Note: Go module layout guide; not net/http specific
- modules: "This pattern matches a GET request whose path begins “/posts/” and has two segments."  
  URL: https://go.dev/blog/routing-enhancements (fetched 2026-12-19)  
  Note: routing patterns (Go 1.22)
- di: not found. NOT FOUND: no DI in package net/http docs  
  URL searched: https://pkg.go.dev/net/http (fetched 2026-12-19)
- testing: "Package httptest provides utilities for HTTP testing."  
  URL: https://pkg.go.dev/net/http/httptest (fetched 2026-12-19)
- openapi: not found. NOT FOUND: not part of net/http  
  URL searched: https://pkg.go.dev/net/http (fetched 2026-12-19)
- websocket: "This package currently lacks some features found in an alternative and more actively maintained WebSocket packages:"  
  URL: https://pkg.go.dev/golang.org/x/net/websocket (fetched 2026-12-19)  
  Note: stdlib has none; x/net/websocket is a supplementary module that points to gorilla and coder/websocket
- ratelimit: "Package rate provides a rate limiter."  
  URL: https://pkg.go.dev/golang.org/x/time/rate (fetched 2026-12-19)  
  Note: supplementary x/ module, not net/http
- validation: not found. NOT FOUND: no request validation in net/http  
  URL searched: https://pkg.go.dev/net/http (fetched 2026-12-19)

## chi

- layout: "middlewares, inline middlewares, route groups and sub-router mounting"  
  URL: https://github.com/go-chi/chi (fetched 2026-12-19)  
  Note: no folder layout defined; README describes modular routers
- modules: "// Mount attaches another http.Handler along ./pattern/*"  
  URL: https://github.com/go-chi/chi (fetched 2026-12-19)
- di: "`chi` is built on the new `context` package introduced in Go 1.7 to handle signaling, cancelation and request-scoped values across a handler chain."  
  URL: https://github.com/go-chi/chi (fetched 2026-12-19)  
  Note: NOT FOUND: no DI; request-scoped values via context
- testing: not found. NOT FOUND: no testing helpers in the README; net/http httptest applies (100% compatible with net/http)  
  URL searched: https://github.com/go-chi/chi (fetched 2026-12-19)
- openapi: "`docgen` auto-generates routing documentation from your source to JSON or Markdown"  
  URL: https://github.com/go-chi/chi (fetched 2026-12-19)  
  Note: route docs only, not OpenAPI
- websocket: not found. NOT FOUND: no WebSocket or Socket.IO mention in README  
  URL searched: https://github.com/go-chi/chi (fetched 2026-12-19)
- ratelimit: "request rate limiter based on the Sliding Window Counter pattern inspired by CloudFlare"  
  URL: https://github.com/go-chi/httprate (fetched 2026-12-19)  
  Note: separate repo go-chi/httprate
- validation: not found. NOT FOUND: no validation in chi; subpackage render exists (README lists middleware, render, docgen)  
  URL searched: https://github.com/go-chi/chi (fetched 2026-12-19)

## echo

- layout: "description: Build a production-ready Echo API in under five minutes."  
  URL: https://github.com/labstack/echox/blob/HEAD/site/src/content/docs/guide/quickstart.md (fetched 2026-12-19)  
  Note: NOT FOUND: no folder layout defined in the guide pages read
- modules: "Group routes that share a prefix and middleware with `e.Group()`:"  
  URL: https://github.com/labstack/echox/blob/HEAD/site/src/content/docs/guide/routing.md (fetched 2026-12-19)
- di: "description: Customize Echo's logger, validator, binder, renderer, serializer, and error handling."  
  URL: https://github.com/labstack/echox/blob/HEAD/site/src/content/docs/guide/customization.md (fetched 2026-12-19)  
  Note: NOT FOUND: no DI container; replaceable parts via customization
- testing: "The `echotest` package provides helpers that cut down on boilerplate."  
  URL: https://github.com/labstack/echox/blob/HEAD/site/src/content/docs/guide/testing.md (fetched 2026-12-19)
- openapi: not found. NOT FOUND: no OpenAPI or Swagger page in the echox docs file tree (grep of paths, 2026-12-19)  
  URL searched: https://github.com/labstack/echox/blob/HEAD/site/src/content/docs/guide/quickstart.md (fetched 2026-12-19)
- websocket: "description: Handle WebSocket connections in Echo using golang.org/x/net/websocket or gorilla/websocket."  
  URL: https://github.com/labstack/echox/blob/HEAD/site/src/content/docs/cookbook/websocket.md (fetched 2026-12-19)
- ratelimit: "`RateLimiter` provides a rate limiter middleware that limits the number of requests sent to the server from a particular IP or identifier within a time period."  
  URL: https://github.com/labstack/echox/blob/HEAD/site/src/content/docs/middleware/rate-limiter.mdx (fetched 2026-12-19)
- validation: "Echo has no built-in data validation."  
  URL: https://github.com/labstack/echox/blob/HEAD/site/src/content/docs/guide/request.md (fetched 2026-12-19)

## gin

- layout: not found. NOT FOUND: no folder layout defined in the quickstart  
  URL searched: https://github.com/gin-gonic/website/blob/HEAD/src/content/docs/en/docs/quickstart/index.md (fetched 2026-12-19)
- modules: not found. Route groups exist (routing/grouping-routes.md in docs tree); no module system  
  URL searched: https://github.com/gin-gonic/website/blob/HEAD/src/content/docs/en/docs/routing/grouping-routes.md (fetched 2026-12-19)
- di: "As your Gin application grows, you need a clean way to share dependencies like database connections, configuration, and services across handlers."  
  URL: https://github.com/gin-gonic/website/blob/HEAD/src/content/docs/en/docs/middleware/dependency-injection.md (fetched 2026-12-19)  
  Note: pattern guide, no container
- testing: "The `net/http/httptest` package is the preferred way for HTTP testing."  
  URL: https://github.com/gin-gonic/website/blob/HEAD/src/content/docs/en/docs/testing/index.md (fetched 2026-12-19)
- openapi: not found. NOT FOUND: no swagger or OpenAPI path in the gin-gonic/website tree (grep of paths, 2026-12-19)  
  URL searched: https://github.com/gin-gonic/website/blob/HEAD/src/content/docs/en/docs/quickstart/index.md (fetched 2026-12-19)
- websocket: "Gin does not include a built-in WebSocket implementation, but it integrates seamlessly with the"  
  URL: https://github.com/gin-gonic/website/blob/HEAD/src/content/docs/en/docs/server-config/websocket.md (fetched 2026-12-19)
- ratelimit: "You can use the standard library's `golang.org/x/time/rate` package to build a simple per-client rate limiter as middleware."  
  URL: https://github.com/gin-gonic/website/blob/HEAD/src/content/docs/en/docs/middleware/security-guide.md (fetched 2026-12-19)  
  Note: no built-in limiter
- validation: "Gin uses [**go-playground/validator/v10**](https://github.com/go-playground/validator) for validation."  
  URL: https://github.com/gin-gonic/website/blob/HEAD/src/content/docs/en/docs/binding/binding-and-validation.md (fetched 2026-12-19)

## fiber

- layout: not found. NOT FOUND: no folder layout defined in docs/guide/routing.md  
  URL searched: https://github.com/gofiber/fiber/blob/HEAD/docs/guide/routing.md (fetched 2026-12-19)
- modules: not found. Route groups exist (docs/guide/grouping.md in tree); no module system  
  URL searched: https://github.com/gofiber/fiber/blob/HEAD/docs/guide/grouping.md (fetched 2026-12-19)
- di: not found. NOT FOUND: no DI in docs read  
  URL searched: https://github.com/gofiber/fiber/blob/HEAD/docs/guide/validation.md (fetched 2026-12-19)
- testing: "Testing your application is done with the `Test` method."  
  URL: https://github.com/gofiber/fiber/blob/HEAD/docs/api/app.md (fetched 2026-12-19)
- openapi: "OpenAPI middleware for [Fiber](https://github.com/gofiber/fiber) that generates an OpenAPI specification from the routes registered in your application."  
  URL: https://github.com/gofiber/fiber/blob/HEAD/docs/middleware/openapi.md (fetched 2026-12-19)  
  Note: marked [Beta] in the page title
- websocket: not found. contrib package v3/websocket exists (README fetched); quote not verified here  
  URL searched: https://github.com/gofiber/contrib/blob/HEAD/v3/websocket/README.md (fetched 2026-12-19)
- socketio: "WebSocket wrapper for [Fiber](https://github.com/gofiber/fiber) that implements the [Engine.IO v4](https://github.com/socketio/engine.io-protocol) / [Socket.IO v5]"  
  URL: https://github.com/gofiber/contrib/blob/HEAD/v3/socketio/README.md (fetched 2026-12-19)  
  Note: contrib package; protocol versions as stated in the README
- ratelimit: "throttles repeated requests to public APIs or endpoints such as password resets."  
  URL: https://github.com/gofiber/fiber/blob/HEAD/docs/middleware/limiter.md (fetched 2026-12-19)
- validation: "Fiber does not bundle a validation library."  
  URL: https://github.com/gofiber/fiber/blob/HEAD/docs/guide/validation.md (fetched 2026-12-19)
- core: "built on top of <a href="https://github.com/valyala/fasthttp">Fasthttp</a>"  
  URL: https://github.com/gofiber/fiber/blob/HEAD/README.md (fetched 2026-12-19)  
  Note: README html; Fiber runs on fasthttp, not net/http
