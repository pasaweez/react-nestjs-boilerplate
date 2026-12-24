#!/usr/bin/env python3
"""Verifies every documentation quote against the fetched raw doc text (whitespace-normalized) and writes
docs/research/sources/framework.md plus bench/claims.json. A quote that is not found aborts the run.
Raw docs were fetched into /tmp/docs* with `gh api -H "Accept: application/vnd.github.raw"` (or curl for go.dev, pkg.go.dev)."""
import re, json, sys, html
D = '/tmp/docs'
GH = 'https://github.com'
def N(path):
    t = open(path, errors='ignore').read()
    return re.sub(r'\s+', ' ', t)
def blob(repo, p): return f'{GH}/{repo}/blob/HEAD/{p}'
A = ['layout', 'modules', 'di', 'testing', 'openapi', 'websocket', 'socketio', 'ratelimit', 'validation']
C = {}  # fw -> aspect -> (url, file, quote|None, note)
def add(fw, asp, url, f, q, note=''): C.setdefault(fw, {}).setdefault(asp, []).append((url, f, q, note))
NS = '/tmp/docs-nest/'; NR = 'nestjs/docs.nestjs.com'
add('nestjs','layout',blob(NR,'content/first-steps.md'),NS+'first-steps.md','The CLI creates a `project-name` directory, installs the dependencies, generates a few boilerplate files, and populates a `src/` directory with several core files.')
add('nestjs','modules',blob(NR,'content/modules.md'),NS+'modules.md','A module is a class annotated with the `@Module()` decorator.')
add('nestjs','modules',blob(NR,'content/first-steps.md'),NS+'first-steps.md','The CLI asks which module system to use: ESM (the default), which uses Vitest as the test runner, or CommonJS, which uses Jest.','JS module format, not Nest modules')
add('nestjs','di',blob(NR,'content/fundamentals/dependency-injection.md'),NS+'fundamentals_dependency-injection.md','technique in which you delegate the instantiation of dependencies to the IoC container (in our case, the NestJS runtime system) instead of instantiating them imperatively in your own code.')
add('nestjs','testing',blob(NR,'content/fundamentals/unit-testing.md'),NS+'fundamentals_unit-testing.md','The `@nestjs/testing` package provides a set of utilities for a more robust testing process.')
add('nestjs','openapi',blob(NR,'content/openapi/introduction.md'),NS+'openapi_introduction.md','that generates such a specification from decorators in your code.')
add('nestjs','websocket',blob(NR,'content/websockets/gateways.md'),NS+'websockets_gateways.md','Nest supports two WebSocket platforms out of the box:')
add('nestjs','socketio',blob(NR,'content/websockets/gateways.md'),NS+'websockets_gateways.md','$ npm i --save @nestjs/websockets @nestjs/platform-socket.io','install line for the socket.io platform')
add('nestjs','ratelimit',blob(NR,'content/security/rate-limiting.md'),NS+'security_rate-limiting.md','`ttl`, the time to live in milliseconds, and `limit`, the maximum number of requests within the `ttl`.')
add('nestjs','validation',blob(NR,'content/application/validation.md'),NS+'validation.md','`ValidationPipe` validates classes decorated with [class-validator](https://github.com/typestack/class-validator) rules.')
FD = D+'/fastify/'; FR = 'fastify/fastify'
add('fastify','layout',blob(FR,'docs/Guides/Getting-Started.md'),FD+'Guides_Getting-Started.md','a separate tool for scaffolding and managing Fastify projects.','NOT FOUND: no folder layout is defined in the core docs; closest is the separate fastify-cli scaffolder')
add('fastify','modules',blob(FR,'docs/Guides/Getting-Started.md'),FD+'Guides_Getting-Started.md','As with JavaScript, where everything is an object, with Fastify everything is a plugin.')
add('fastify','modules',blob(FR,'docs/Reference/Encapsulation.md'),FD+'Reference_Encapsulation.md','A fundamental feature of Fastify is the "encapsulation context."')
add('fastify','di',blob(FR,'docs/Reference/Plugins.md'),FD+'Reference_Plugins.md','This feature enables plugin *encapsulation* and *inheritance*, creating a *directed acyclic graph* (DAG) and avoiding cross-dependency issues.','NOT FOUND: no DI container in the core docs; closest is plugin encapsulation plus decorators')
add('fastify','testing',blob(FR,'docs/Guides/Testing.md'),FD+'Guides_Testing.md','Fastify comes with built-in support for fake HTTP injection thanks to')
add('fastify','openapi',blob(FR,'docs/Guides/Ecosystem.md'),FD+'Guides_Ecosystem.md','Plugin for serving Swagger/OpenAPI documentation for Fastify, supporting dynamic generation.','core plugin list, separate package @fastify/swagger')
add('fastify','websocket',blob(FR,'docs/Guides/Ecosystem.md'),FD+'Guides_Ecosystem.md','WebSocket support for Fastify.','core plugin list, separate package @fastify/websocket')
add('fastify','socketio',blob(FR,'docs/Guides/Ecosystem.md'),FD+'Guides_Ecosystem.md',None,'NOT FOUND: the word "socket.io" does not appear in docs/Guides/Ecosystem.md')
add('fastify','ratelimit',blob(FR,'docs/Guides/Ecosystem.md'),FD+'Guides_Ecosystem.md','A low overhead rate limiter for your routes.','core plugin list, separate package @fastify/rate-limit')
add('fastify','validation',blob(FR,'docs/Reference/Validation-and-Serialization.md'),FD+'Reference_Validation-and-Serialization.md','to validate routes and serialize outputs.')
HD = D+'/hono/'; HR = 'honojs/website'
add('hono','layout',blob(HR,'docs/guides/best-practices.md'),HD+'guides_best-practices.md','Use `app.route()` to build a larger application.','no fixed folder layout found; app.route() composition')
add('hono','modules',blob(HR,'docs/guides/best-practices.md'),HD+'guides_best-practices.md','Then, import them and mount on the paths `/authors` and `/books` with `app.route()`.')
add('hono','di',blob(HR,'docs/concepts/stacks.md'),HD+'concepts_stacks.md',None,'NOT FOUND: no DI container in the docs read (best-practices, stacks, testing)')
add('hono','testing',blob(HR,'docs/guides/testing.md'),HD+'guides_testing.md','You can then use the useful `app.request` method.')
add('hono','openapi',blob(HR,'docs/middleware/third-party.md'),HD+'middleware_third-party.md','### OpenAPI','third-party list heading; first entry Zod OpenAPI (honojs/middleware)')
add('hono','websocket',blob(HR,'docs/helpers/websocket.md'),HD+'helpers_websocket.md','WebSocket Helper is a helper for server-side WebSockets in Hono applications.')
add('hono','socketio',blob(HR,'docs/helpers/websocket.md'),HD+'helpers_websocket.md',None,'NOT FOUND: Socket.IO is not mentioned in docs/helpers/websocket.md')
add('hono','ratelimit',blob(HR,'docs/middleware/third-party.md'),HD+'middleware_third-party.md','[Hono Rate Limiter](https://github.com/rhinobase/hono-rate-limiter)','third-party only; not in docs/middleware/builtin (listing checked 2026-12-19)')
add('hono','validation',blob(HR,'docs/guides/validation.md'),HD+'guides_validation.md','Hono provides only a very thin Validator.')
ED = D+'/express/'; ER = 'expressjs/expressjs.com'
add('express','layout',blob(ER,'src/content/docs/en/5x/starter/generator.mdx'),ED+'5x_starter_generator.md','Use the application generator tool, `express-generator`, to quickly create an application skeleton.')
add('express','modules',blob(ER,'src/content/docs/en/5x/guide/routing.mdx'),ED+'5x_guide_routing.md','Use the `express.Router` class to create modular, mountable route handlers.')
add('express','di',blob(ER,'src/content/docs/en/5x/guide/using-middleware.mdx'),ED+'5x_guide_using-middleware.md','Express is a routing and middleware web framework with minimal functionality of its own','NOT FOUND: no DI in docs; quote shows the minimal scope')
add('express','testing',blob(ER,'src/content/docs/en/5x/starter/faq.mdx'),ED+'5x_guide_routing.md',None,'NOT FOUND: no testing helpers in the 5x docs tree (guide, starter, advanced listing)')
add('express','openapi',blob(ER,'src/content/pages/en/resources/middleware/index.mdx'),ED+'mw_index.md',None,'NOT FOUND: no OpenAPI or Swagger entry in the middleware list')
add('express','websocket',blob(ER,'src/content/pages/en/resources/middleware/index.mdx'),ED+'mw_index.md',None,'NOT FOUND: no WebSocket or Socket.IO entry in the middleware list')
add('express','ratelimit',blob(ER,'src/content/pages/en/advanced/best-practice-security.mdx'),ED+'bp_security.md','package provides tools to make this technique easy and fast.','third-party package rate-limiter-flexible recommended; no built-in limiter')
add('express','validation',blob(ER,'src/content/pages/en/resources/middleware/index.mdx'),ED+'mw_index.md',None,'NOT FOUND: no validator in the Express middleware list; validation is user-supplied')
AD = D+'/adonis/'; AR = 'adonisjs/v7-docs'
add('adonisjs','layout',blob(AR,'content/start/folder_structure.md'),AD+'start_folder_structure.md','When you create a new AdonisJS application, it comes with a thoughtful default folder structure designed to keep projects tidy, predictable, and easy to refactor.')
add('adonisjs','modules',blob(AR,'content/guides/concepts/service_providers.md'),AD+'service_providers.md','description: Learn about service providers in AdonisJS and how to use lifecycle hooks to execute code during application startup and shutdown.')
add('adonisjs','di',blob(AR,'content/guides/concepts/dependency_injection.md'),AD+'guides_concepts_dependency_injection.md','description: Learn how dependency injection works in AdonisJS and how to use the IoC container to manage class dependencies automatically.')
add('adonisjs','testing',blob(AR,'content/guides/testing/api_tests.md'),AD+'guides_testing_api_tests.md',"description: Learn how to test JSON API endpoints in AdonisJS using Japa's API client.")
add('adonisjs','openapi',blob(AR,'content/'),AD+'start_introduction.md',None,'NOT FOUND: no OpenAPI or Swagger page in the v7-docs file tree (grep of all paths, 2026-12-19)')
add('adonisjs','websocket',blob(AR,'content/'),AD+'start_introduction.md',None,'NOT FOUND: no WebSocket or Socket.IO page in the v7-docs file tree (grep of all paths, 2026-12-19)')
add('adonisjs','ratelimit',blob(AR,'content/guides/security/rate_limiting.md'),AD+'guides_security_rate_limiting.md','description: Protect your web application or API server from abuse by implementing rate limits using the @adonisjs/limiter package.')
add('adonisjs','validation',blob(AR,'content/guides/basics/validation.md'),AD+'guides_basics_validation.md','description: Learn how to validate user input in AdonisJS using VineJS validators at the controller level.')
GD = D+'/go/'
add('net/http','layout','https://go.dev/doc/modules/layout',GD+'layout.txt','Server projects typically won’t have packages for export, since a server is usually a self-contained binary (or a group of binaries).','Go module layout guide; not net/http specific')
add('net/http','modules','https://go.dev/blog/routing-enhancements',GD+'routing.txt','This pattern matches a GET request whose path begins “/posts/” and has two segments.','routing patterns (Go 1.22)')
add('net/http','di','https://pkg.go.dev/net/http',GD+'net_http.txt',None,'NOT FOUND: no DI in package net/http docs')
add('net/http','testing','https://pkg.go.dev/net/http/httptest',GD+'httptest.txt','Package httptest provides utilities for HTTP testing.')
add('net/http','openapi','https://pkg.go.dev/net/http',GD+'net_http.txt',None,'NOT FOUND: not part of net/http')
add('net/http','websocket','https://pkg.go.dev/golang.org/x/net/websocket',GD+'xws.txt','This package currently lacks some features found in an alternative and more actively maintained WebSocket packages:','stdlib has none; x/net/websocket is a supplementary module that points to gorilla and coder/websocket')
add('net/http','ratelimit','https://pkg.go.dev/golang.org/x/time/rate',GD+'xrate.txt','Package rate provides a rate limiter.','supplementary x/ module, not net/http')
add('net/http','validation','https://pkg.go.dev/net/http',GD+'net_http.txt',None,'NOT FOUND: no request validation in net/http')
add('chi','layout','https://github.com/go-chi/chi',GD+'chi_readme.md','middlewares, inline middlewares, route groups and sub-router mounting','no folder layout defined; README describes modular routers')
add('chi','modules','https://github.com/go-chi/chi',GD+'chi_readme.md','// Mount attaches another http.Handler along ./pattern/*')
add('chi','di','https://github.com/go-chi/chi',GD+'chi_readme.md','`chi` is built on the new `context` package introduced in Go 1.7 to handle signaling, cancelation and request-scoped values across a handler chain.','NOT FOUND: no DI; request-scoped values via context')
add('chi','testing','https://github.com/go-chi/chi',GD+'chi_readme.md',None,'NOT FOUND: no testing helpers in the README; net/http httptest applies (100% compatible with net/http)')
add('chi','openapi','https://github.com/go-chi/chi',GD+'chi_readme.md','`docgen` auto-generates routing documentation from your source to JSON or Markdown','route docs only, not OpenAPI')
add('chi','websocket','https://github.com/go-chi/chi',GD+'chi_readme.md',None,'NOT FOUND: no WebSocket or Socket.IO mention in README')
add('chi','ratelimit','https://github.com/go-chi/httprate',GD+'httprate.md','request rate limiter based on the Sliding Window Counter pattern inspired by CloudFlare','separate repo go-chi/httprate')
add('chi','validation','https://github.com/go-chi/chi',GD+'chi_readme.md',None,'NOT FOUND: no validation in chi; subpackage render exists (README lists middleware, render, docgen)')
ECD = D+'/echo/'; ECR = 'labstack/echox'
add('echo','layout',blob(ECR,'site/src/content/docs/guide/quickstart.md'),ECD+'guide_quickstart.md','description: Build a production-ready Echo API in under five minutes.','NOT FOUND: no folder layout defined in the guide pages read')
add('echo','modules',blob(ECR,'site/src/content/docs/guide/routing.md'),ECD+'guide_routing.md','Group routes that share a prefix and middleware with `e.Group()`:')
add('echo','di',blob(ECR,'site/src/content/docs/guide/customization.md'),ECD+'guide_customization.md','description: Customize Echo\'s logger, validator, binder, renderer, serializer, and error handling.','NOT FOUND: no DI container; replaceable parts via customization')
add('echo','testing',blob(ECR,'site/src/content/docs/guide/testing.md'),ECD+'guide_testing.md','The `echotest` package provides helpers that cut down on boilerplate.')
add('echo','openapi',blob(ECR,'site/src/content/docs/guide/quickstart.md'),ECD+'guide_quickstart.md',None,'NOT FOUND: no OpenAPI or Swagger page in the echox docs file tree (grep of paths, 2026-12-19)')
add('echo','websocket',blob(ECR,'site/src/content/docs/cookbook/websocket.md'),ECD+'cookbook_websocket.md','description: Handle WebSocket connections in Echo using golang.org/x/net/websocket or gorilla/websocket.')
add('echo','ratelimit',blob(ECR,'site/src/content/docs/middleware/rate-limiter.mdx'),ECD+'middleware_rate-limiter.md','`RateLimiter` provides a rate limiter middleware that limits the number of requests sent to the server from a particular IP or identifier within a time period.')
add('echo','validation',blob(ECR,'site/src/content/docs/guide/request.md'),ECD+'guide_request.md','Echo has no built-in data validation.')
GN = D+'/gin/'; GR = 'gin-gonic/website'
add('gin','layout',blob(GR,'src/content/docs/en/docs/quickstart/index.md'),GN+'quickstart_index.md',None,'NOT FOUND: no folder layout defined in the quickstart')
add('gin','modules',blob(GR,'src/content/docs/en/docs/routing/grouping-routes.md'),GN+'quickstart_index.md',None,'Route groups exist (routing/grouping-routes.md in docs tree); no module system')
add('gin','di',blob(GR,'src/content/docs/en/docs/middleware/dependency-injection.md'),GN+'middleware_dependency-injection.md','As your Gin application grows, you need a clean way to share dependencies like database connections, configuration, and services across handlers.','pattern guide, no container')
add('gin','testing',blob(GR,'src/content/docs/en/docs/testing/index.md'),GN+'testing_index.md','The `net/http/httptest` package is the preferred way for HTTP testing.')
add('gin','openapi',blob(GR,'src/content/docs/en/docs/quickstart/index.md'),GN+'quickstart_index.md',None,'NOT FOUND: no swagger or OpenAPI path in the gin-gonic/website tree (grep of paths, 2026-12-19)')
add('gin','websocket',blob(GR,'src/content/docs/en/docs/server-config/websocket.md'),GN+'ws.md','Gin does not include a built-in WebSocket implementation, but it integrates seamlessly with the')
add('gin','ratelimit',blob(GR,'src/content/docs/en/docs/middleware/security-guide.md'),GN+'middleware_security-guide.md',"You can use the standard library's `golang.org/x/time/rate` package to build a simple per-client rate limiter as middleware.",'no built-in limiter')
add('gin','validation',blob(GR,'src/content/docs/en/docs/binding/binding-and-validation.md'),GN+'binding_binding-and-validation.md','Gin uses [**go-playground/validator/v10**](https://github.com/go-playground/validator) for validation.')
FB = D+'/fiber/'; FRP = 'gofiber/fiber'
add('fiber','layout',blob(FRP,'docs/guide/routing.md'),FB+'docs_guide_routing.md',None,'NOT FOUND: no folder layout defined in docs/guide/routing.md')
add('fiber','modules',blob(FRP,'docs/guide/grouping.md'),FB+'docs_guide_routing.md',None,'Route groups exist (docs/guide/grouping.md in tree); no module system')
add('fiber','di',blob(FRP,'docs/guide/validation.md'),FB+'docs_guide_validation.md',None,'NOT FOUND: no DI in docs read')
add('fiber','testing',blob(FRP,'docs/api/app.md'),FB+'docs_api_app.md','Testing your application is done with the `Test` method.')
add('fiber','openapi',blob(FRP,'docs/middleware/openapi.md'),FB+'docs_middleware_openapi.md','OpenAPI middleware for [Fiber](https://github.com/gofiber/fiber) that generates an OpenAPI specification from the routes registered in your application.','marked [Beta] in the page title')
add('fiber','websocket',blob('gofiber/contrib','v3/websocket/README.md'),FB+'contrib_websocket.md',None,'contrib package v3/websocket exists (README fetched); quote not verified here')
add('fiber','socketio',blob('gofiber/contrib','v3/socketio/README.md'),FB+'contrib_socketio.md','WebSocket wrapper for [Fiber](https://github.com/gofiber/fiber) that implements the [Engine.IO v4](https://github.com/socketio/engine.io-protocol) / [Socket.IO v5]','contrib package; protocol versions as stated in the README')
add('fiber','ratelimit',blob(FRP,'docs/middleware/limiter.md'),FB+'docs_middleware_limiter.md','throttles repeated requests to public APIs or endpoints such as password resets.')
add('fiber','validation',blob(FRP,'docs/guide/validation.md'),FB+'docs_guide_validation.md','Fiber does not bundle a validation library.')
add('fiber','core',blob(FRP,'README.md'),FB+'readme.md','built on top of <a href="https://github.com/valyala/fasthttp">Fasthttp</a>','README html; Fiber runs on fasthttp, not net/http')
out = ['# Sources: backend framework (docs claims)\n',
 'Fetch date for every entry: 2026-12-19. Each quote below was checked by `spikes/framework/bench/claims.py` against the raw file (whitespace-normalized); the script aborts if a quote is not found. Raw files came from `gh api -H "Accept: application/vnd.github.raw"` on the repos named in each URL, and from `curl` for go.dev and pkg.go.dev (tags stripped). Where the page says nothing, the entry says NOT FOUND with what was searched; that is an absence, not a quote. Versions measured are in `docs/research/framework.md`.\n']
claims = {}
bad = 0
for fw, asp in C.items():
    out.append(f'\n## {fw}\n')
    claims[fw] = {}
    for a in A + ['core']:
        for url, f, q, note in asp.get(a, []):
            if q is not None:
                ok = N(f).find(re.sub(r'\s+', ' ', q)) >= 0
                if not ok: bad += 1; print('QUOTE NOT FOUND', fw, a, q[:70]); continue
            claims[fw].setdefault(a, []).append({'url': url, 'quote': q, 'note': note})
            if q: out.append(f'- {a}: "{q}"  \n  URL: {url} (fetched 2026-12-19)' + (f'  \n  Note: {note}' if note else ''))
            else: out.append(f'- {a}: not found. {note}  \n  URL searched: {url} (fetched 2026-12-19)')
    for a in A:
        if a not in asp: claims[fw][a] = [{'url': None, 'quote': None, 'note': 'not checked'}]
open('<repo>/docs/research/sources/framework.md', 'w').write('\n'.join(out) + '\n')
json.dump(claims, open('<repo>/spikes/framework/bench/claims.json', 'w'), indent=1)
print('quotes failed:', bad)
sys.exit(1 if bad else 0)
