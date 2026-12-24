# Sources: router (React Router framework mode vs TanStack Router)

All fetched 2026-12-20 (raw GitHub `main` branch of each docs folder; the rendered sites were not used). Quotes are exact text from the files.

## React Router: Picking a Mode

- URL: https://raw.githubusercontent.com/remix-run/react-router/main/docs/start/modes.md
- Section: "Framework"
- Quote: "Framework Mode wraps Data Mode with a Vite plugin to add the full React Router experience with:" followed by "- SPA, SSR, and static rendering strategies"
- Section: "Decision Advice"
- Quote: "**Use Framework Mode if you:**" ... "- are too new to have an opinion"
- Quote: "**Use Data Mode if you:**" ... "- want data features but also want to have control over bundling, data, and server abstractions"
- Used for: framework mode versus the library data mode tested in tooling.md.

## React Router: Single Page App (SPA)

- URL: https://raw.githubusercontent.com/remix-run/react-router/main/docs/how-to/spa.md
- Section: intro
- Quote: "When using React Router as a framework, you can enable "SPA Mode" by setting `ssr:false` in your `react-router.config.ts` file. This will disable runtime server rendering and generate an `index.html` at build time that you can serve and hydrate as a SPA."
- Section: "1. Disable Runtime Server Rendering"
- Quote: "With this set to false, the server build will no longer be generated."
- Quote: "That means you can't call `window` or other browser-only APIs during the initial render, even when server rendering is disabled."
- Section: "2. Add a `HydrateFallback` and optional `loader` to your root route"
- Quote: "You cannot include a `loader` in any other routes in your app when using SPA Mode unless you are [pre-rendering those pages](./pre-rendering)."
- Used for: question 5 (SPA mode first-class) and the `build/server` observation (the spike produced `build/server/index.js` 15.91 kB with `ssr: false` on 8.5.5).

## React Router: Rendering Strategies

- URL: https://raw.githubusercontent.com/remix-run/react-router/main/docs/start/framework/rendering.md
- Section: "Client Side Rendering"
- Quote: "If you're looking to build a Single Page App, disable server rendering:"
- Section: "Server Side Rendering"
- Quote: "Server side rendering requires a deployment that supports it."
- Section: "Static Pre-rendering"
- Quote: "This is useful for SEO and performance, especially for deployments without server rendering."
- Used for: what SSR would add (not built).

## React Router: Routing (framework mode)

- URL: https://raw.githubusercontent.com/remix-run/react-router/main/docs/start/framework/routing.md
- Section: "Configuring Routes"
- Quote: "Routes are configured in `app/routes.ts`."
- Quote: "If you prefer to define your routes via file naming conventions rather than configuration, the `@react-router/fs-routes` package provides a [file system routing convention][file-route-conventions]."
- Used for: question 5 (is file-based routing the main recommended way).

## React Router: File Route Conventions

- URL: https://raw.githubusercontent.com/remix-run/react-router/main/docs/how-to/file-route-conventions.md
- Section: "Setting up"
- Quote: "The `@react-router/fs-routes` package enables file-convention based route config."
- Quote: "Any modules in the `app/routes` directory will become routes in your application by default."
- Section: "Dynamic Segments"
- Quote: "You'll note the property name on the `params` object maps directly to the name of your file: `$city.tsx` becomes `params.city`."
- Used for: the `flatRoutes()` setup, pathless layout `_app.tsx` and `$stationId` naming in the spike.

## React Router: Middleware and Data Loading (auth guard)

- URL: https://raw.githubusercontent.com/remix-run/react-router/main/docs/how-to/middleware.md
- Section: "Authentication" pattern (under Common Patterns)
- Quote: "Loaders run in parallel and can be requested independently, so parent loaders are not capable of "protecting" child route loaders or actions."
- URL: https://raw.githubusercontent.com/remix-run/react-router/main/docs/start/framework/data-loading.md
- Section: security note on loaders
- Quote: "React Router runs matched route loaders in parallel and loaders can be requested independently, such as during fetcher calls or navigations that do not revalidate every matched route. Therefore it is not possible for a parent loader to "protect" child route loaders or actions via authentication checks."
- Used for: explaining the 2 unauthenticated API requests seen with the `clientLoader` guard, and the `clientMiddleware` fix.

## React Router default template

- URL: https://raw.githubusercontent.com/remix-run/react-router-templates/main/default/app/routes.ts
- Content: `export default [index("routes/home.tsx")] satisfies RouteConfig;`
- URL: https://raw.githubusercontent.com/remix-run/react-router-templates/main/default/react-router.config.ts
- Quote: "// Server-side render by default, to enable SPA mode set this to `false`" followed by `ssr: true,`
- Used for: question 5 (the template uses `routes.ts` config, not `fs-routes`; default is SSR on).

## TanStack Router: File-Based Routing

- URL: https://raw.githubusercontent.com/TanStack/router/main/docs/router/routing/file-based-routing.md
- Section: intro
- Quote: "While file-based routing is the preferred and recommended way to configure TanStack Router, you can also use [code-based routing](./code-based-routing.md) if you prefer."
- Section: "What is File-Based Routing?"
- Quote: "- **Type-Safety**: File-based routing raises the ceiling on type-safety by generating and managing type linkages for your routes, which can otherwise be a tedious process via code-based routing."
- Used for: question 5 and the generated `routeTree.gen.ts`.

## TanStack Router: Authenticated Routes

- URL: https://raw.githubusercontent.com/TanStack/router/main/docs/router/guide/authenticated-routes.md
- Section: "The `route.beforeLoad` Option"
- Quote: "**It's important to know that the `beforeLoad` function for a route is called _before any of its child routes' `beforeLoad` functions_.** It is essentially a middleware function for the route and all of its children."
- Quote: "**If you throw an error in `beforeLoad`, none of its children will attempt to load**."
- Used for: protected-route comparison (0 unauthenticated API requests observed).

## TanStack Router: Search Params

- URL: https://raw.githubusercontent.com/TanStack/router/main/docs/router/guide/search-params.md
- Section: "Validating search params" (zod example)
- Quote: "In the above example, we used Zod's `.catch()` modifier instead of `.default()`"
- Section: "Zod"
- Quote: "With Zod v4, you should directly use the schema in `validateSearch`:"
- Used for: the observed `TS2741` on `<Link to="/settings">` when the schema ended in `.catch('metric')`; the spike uses `.default('metric').catch('metric')`.

## npm registry, versions (2026-12-20)

- URL: https://registry.npmjs.org/ (via `npm view <pkg> version`)
- Values: react-router 8.5.5, @react-router/dev 8.5.5, @react-router/fs-routes 8.5.5, @react-router/node 8.5.5, @tanstack/react-router 1.171.0, @tanstack/router-plugin 1.170.1, @tanstack/react-query 5.108.9, vite 8.4.4, react 19.3.1, orval 8.54.0, tailwindcss 4.3.5, @tailwindcss/vite 4.3.5, shadcn 4.24.1, @vitejs/plugin-react 6.3.1, typescript 7.1.2 (pinned 5.9.3 in the spike), @tanstack/zod-adapter 1.167.0 (not used).
- Peer ranges (npm view): @react-router/dev: `vite ^7.0.0 || ^8.0.0`, `typescript ^5.1.0 || ^6.0.0 || ^7.0.0`; @react-router/fs-routes: `@react-router/dev ^8.5.5`.
- Used for: versions in the report.

## GitHub API, open issue counts (2026-12-20)

- Commands: `gh api "search/issues?q=repo:remix-run/react-router+type:issue+state:open"` and the same for `TanStack/router`, with `+type:pr` and `+label:bug` variants.
- Values: remix-run/react-router 82 open issues, 101 open PRs, 53 open issues labeled `bug`; TanStack/router 375 open issues, 598 open PRs, 3 open issues labeled `bug`. `gh api repos/<repo>` `open_issues_count`: 183 and 973 (issues plus PRs).
- Used for: question 6.

## Local repo-health table

- Path: `docs/research/repo-health.md`, section "frontend" (rows `remix-run/react-router`, `TanStack/router`), measured earlier by another step and not remeasured.
- Used for: question 6.
