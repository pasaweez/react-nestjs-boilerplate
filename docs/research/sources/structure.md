# Sources: project structure and agent guidance files

Fetch date for every entry: 2026-12-19. Every line of the form `- (raw: <name>) "<quote>"` is checked by `spikes/structure/claims.py` against the raw page text saved by `spikes/structure/fetch.sh` (whitespace normalised; the script exits 1 if a quote is missing). HTML pages were converted to text by `html2txt.py`, so code formatting (backticks) is not in those quotes. Raw files are gitignored; rerun `bash fetch.sh && python3 -I claims.py`.

Fetched through WebFetch only (not raw-checked, so not used as evidence): none. Claims that came only from a WebSearch summary were dropped (for example "per-directory CLAUDE.md can become hard to govern", and the claude.com article on large codebases).

## 1. Official guidance

### go.dev, Organizing a Go module
URL: https://go.dev/doc/modules/layout (fetched 2026-12-19). Used for: Go server layout.
- (raw: go-layout) "Server projects typically won’t have packages for export, since a server is usually a self-contained binary (or a group of binaries). Therefore, it’s recommended to keep the Go packages implementing the server’s logic in the internal directory."
- (raw: go-layout) "it’s a good idea to keep all Go commands together in a cmd directory"
- (raw: go-layout) "There is a very large variance in the structure of such projects"
- (raw: go-layout) "In case the server repository grows packages that become useful for sharing with other projects, it’s best to split these off to separate modules."
- (raw: go-layout) "Initially, it’s recommended placing such packages into a directory named internal"
- (raw: go-layout) "It’s recommended to keep packages in internal as much as possible."

### Go team on golang-standards/project-layout
URL: https://github.com/golang-standards/project-layout/issues/117 (read through `gh api`, fetched 2026-12-19). Used for: dispute of the community layout.
- (raw: gostd-issue117) "AUTHOR rsc 2021-04-09T17:59:57Z"
- (raw: gostd-issue117) "For example, the _vast_ majority of packages in the Go ecosystem do _not_ put the importable packages in a `pkg` subdirectory."
- (raw: gostd-issue117) "More generally what is described here is just very complex, and Go repos tend to be much simpler."
- (raw: gostd-issue117) "It is unfortunate that this is being put forth as "golang-standards" when it really is not."
- (raw: gostd-issue117) "many people don't read the text and assume this is an officially endorsed project."
- (raw: gostd-issue117) "The injury is that people who are new to the Go language think that this repository describes good Go programming practices."

Author notes: the first quote is the opening issue by `rsc` (Russ Cox). The next-to-last is `rakyll` (Jaana Dogan), 2021-04-17; the last is `ianlancetaylor` (Ian Lance Taylor), 2023-05-17. Whether Cox and Taylor spoke for the Go team officially is not stated in the thread; Taylor replied in 2023-02: "The Go team has no control here, unfortunately." (not raw-checked as a quote here; read from the same `gh api` output). The README itself points to go.dev/doc/modules/layout.

### golang-standards/project-layout README
URL: https://github.com/golang-standards/project-layout (README via `gh api`, fetched 2026-12-19). Used for: community layout candidate, spec/config/deploy folders.
- (raw: gostd-readme) "This is **`NOT an official standard defined by the core Go dev team`**."
- (raw: gostd-readme) "This is a common layout pattern, but it's not universally accepted and some in the Go community don't recommend it."
- (raw: gostd-readme) "OpenAPI/Swagger specs, JSON schema files, protocol definition files."
- (raw: gostd-readme) "Configuration file templates or default configs."
- (raw: gostd-readme) "IaaS, PaaS, system and container orchestration deployment configurations and templates (docker-compose, kubernetes/helm, terraform)."

### Go workspaces (go.work)
URLs: https://go.dev/ref/mod (section Workspaces) and https://go.dev/doc/tutorial/workspaces (fetched 2026-12-19). Used for: whether to commit go.work.
- (raw: go-modref) "It is generally inadvisable to commit go.work files into version control systems, for two reasons:"
- (raw: go-modref) "CI systems should generally not be allowed to use the go.work file"
- (raw: go-modref) "when the modules in a repository are developed exclusively with each other but not together with external modules, there may not be a reason the developer would want to use a different combination of modules in a workspace."
- (raw: go-workspaces-tutorial) "The use directive tells Go that the module in the hello directory should be main modules when doing a build."

### NestJS
URLs: https://docs.nestjs.com/modules, https://docs.nestjs.com/cli/monorepo, https://docs.nestjs.com/fundamentals/testing (fetched 2026-12-19).
- (raw: nest-modules) "Modules are the recommended way to organize your components."
- (raw: nest-modules) "A feature module organizes the code for a specific feature, which keeps boundaries clear."
- (raw: nest-modules) "A module encapsulates its providers by default"
- (raw: nest-monorepo) "standard mode: suited to individual, project-focused applications that have their own dependencies and settings and don't need to optimize for sharing modules or for complex builds."
- (raw: nest-monorepo) "You can also switch from standard mode to monorepo mode at any time, so you can delay this decision until the benefits of one approach or the other become clearer."
- (raw: nest-testing) "Hint Keep your e2e test files inside the test directory. Test files should have an .e2e-spec suffix."

Inferred (not quoted): Nest's unit-test example is named `cats.controller.spec.ts`, which suggests specs next to the source, but the page found does not state a location rule.

### React docs
URL: https://legacy.reactjs.org/docs/faq-structure.html (fetched 2026-12-19). This is the legacy site. A probe of https://react.dev/learn/project-structure returned HTTP 404, so react.dev has no page at that path; I did not search react.dev further.
- (raw: react-legacy-structure) "React doesn’t have opinions on how you put files into folders."
- (raw: react-legacy-structure) "One common way to structure projects is to locate CSS, JS, and tests together inside folders grouped by feature or route."
- (raw: react-legacy-structure) "Another popular way to structure projects is to group similar files together"
- (raw: react-legacy-structure) "consider limiting yourself to a maximum of three or four nested folders within a single project."
- (raw: react-legacy-structure) "it is a good idea to keep files that often change together close to each other. This principle is called “colocation”."
- (raw: react-legacy-structure) "As projects grow larger, they often use a mix of both of the above approaches in practice."

### Vite
URL: https://vite.dev/guide/ (fetched 2026-12-19).
- (raw: vite-guide) "index.html is front-and-central instead of being tucked away inside public."
- (raw: vite-guide) "Vite is also capable of handling dependencies that resolve to out-of-root file system locations, which makes it usable even in a monorepo-based setup."

### Turborepo
URLs: https://turborepo.com/docs/crafting-your-repository/structuring-a-repository, https://turborepo.com/docs/guides/tools/docker (fetched 2026-12-19).
- (raw: turbo-structuring) "We recommend starting with splitting your packages into apps/ for applications and services and packages/ for everything else, like libraries and tooling."
- (raw: turbo-structuring) "Turborepo does not support nested packages like apps/** or packages/** due to ambiguous behavior among package managers in the JavaScript ecosystem."
- (raw: turbo-structuring) "In the directory of the package, there must be a package.json to make the package discoverable to your package manager and turbo."
- (raw: turbo-structuring) "each package is almost like its own small "project", with its own package.json, tooling configuration, and source code."
- (raw: turbo-structuring) "The exports field is used to specify the entrypoints for other packages that want to use the package."
- (raw: turbo-docker) "Running this command creates a pruned version of your monorepo inside an ./out directory. It only includes workspaces which api depends on."

### Nx
URL: https://nx.dev/docs/concepts/decisions/folder-structure (fetched 2026-12-19).
- (raw: nx-folder-structure) "Nx works with any folder structure you choose, and the structures below are conventions that have held up in large workspaces, not requirements."
- (raw: nx-folder-structure) "Group libraries by the application or business domain they serve, not by their technical type."
- (raw: nx-folder-structure) "In the grouped layout, an application project contains the deployable shell: entry point, configuration, and composition of features."
- (raw: nx-folder-structure) "Promote a library into shared when a second domain needs it, rather than starting everything as shared."

### pnpm workspaces
URL: https://pnpm.io/workspaces (fetched 2026-12-19).
- (raw: pnpm-workspaces) "A workspace must have a pnpm-workspace.yaml file in its root."
- (raw: pnpm-workspaces) "When this protocol is used, pnpm will refuse to resolve to anything other than a local workspace package."

## 2. Community layouts

### bulletproof-react (Alan Alexander, `alan2207`; repo created 2021-05-30)
URLs: https://github.com/alan2207/bulletproof-react (README, docs/project-structure.md, fetched 2026-12-19). Owner/created date from `gh api repos/alan2207/bulletproof-react`. Used for: feature-first React layout.
- (raw: bulletproof-structure) "For easy scalability and maintenance, organize most of the code within the features folder."
- (raw: bulletproof-structure) "It might not be a good idea to import across the features. Instead, compose different features at the application level."
- (raw: bulletproof-structure) "This means that the code should flow in one direction, from shared parts of the code to the application (shared -> features -> app)."
- (raw: bulletproof-structure) "In the past, it was recommended to use barrel files to export all the files from a feature."
- (raw: bulletproof-readme) "This is not supposed to be a template, boilerplate or a framework. It is an opinionated guide"
Dispute: no primary-source dispute found; the README itself calls the guide "opinionated".

### Feature-Sliced Design (organisation `feature-sliced`; docs repo created 2021-01-10)
URL: https://feature-sliced.design/docs/get-started/overview (fetched 2026-12-19). Frontend only.
- (raw: fsd-overview) "Feature-Sliced Design (FSD) is an architectural methodology for scaffolding front-end applications."
- (raw: fsd-overview) "You're doing frontend (UI on web, mobile, desktop, etc.)"
- (raw: fsd-overview) "The trick with layers is that modules on one layer can only know about and import from modules from the layers strictly below."
- (raw: fsd-overview) "Slices cannot use other slices on the same layer"
- (raw: fsd-overview) "If the current architecture works, maybe it's not worth changing."
Dispute: no primary-source dispute found.

### Vertical slice architecture (Jimmy Bogard)
URL: https://www.jimmybogard.com/vertical-slice-architecture/ (fetched 2026-12-19). Used for: primary author's text.
- (raw: bogard-vsa) "In this style, my architecture is built around distinct requests, encapsulating and grouping all concerns from front-end to back."
- (raw: bogard-vsa) "Minimize coupling between slices, and maximize coupling in a slice."
- (raw: bogard-vsa) "There are some downsides to this approach, however, as it does assume that your team understands code smells and refactoring."
- (raw: bogard-vsa) "New features only add code, you're not changing shared code and worrying about side effects."
Dispute: the author states a limit of his own approach (above). No primary-source third-party dispute found; blog criticism exists but is not used as evidence.

### Standard Package Layout (Ben Johnson, gobeyond.dev)
URL: https://www.gobeyond.dev/standard-package-layout/ (fetched 2026-12-19).
- (raw: benbjohnson-layout) "I place my domain types in my root package."
- (raw: benbjohnson-layout) "The root package should not depend on any other package in your application!"
- (raw: benbjohnson-layout) "subpackages exist as an adapter between your domain and your implementation."
- (raw: benbjohnson-layout) "Use a shared mock subpackage"
Dispute: no primary-source dispute found.

## 3. Migrations and data layer (own measurement, not a quote)
File: `docs/research/data-layer.md` (committed in this repo), read 2026-12-19. It says the spike did not run real migration-file workflows for any tool ("Not measured: real migration-file workflows (drizzle-kit, Kysely Migrator, Prisma migrate, ..."), and that no Mongo migration tool was usable in the spike. Used only to say where migration files should live: no primary source on location was found, so the trees place them by inference.
- (raw: data-layer-report) "Not measured: real migration-file workflows"

## 4. Agent guidance files

### Claude Code memory docs
URL: https://code.claude.com/docs/en/memory (fetched 2026-12-19).
- (raw: claude-memory) "The more specific and concise your instructions, the more consistently Claude follows them."
- (raw: claude-memory) "Size: target under 200 lines per CLAUDE.md file."
- (raw: claude-memory) "Imports help you organize a long file but don’t reduce its context cost, because imported files load together with the CLAUDE.md that imports them."
- (raw: claude-memory) "Imported files can recursively import other files, with a maximum depth of four hops."
- (raw: claude-memory) "“API handlers live in src/api/handlers/” instead of “Keep files organized”"
- (raw: claude-memory) "CLAUDE.md and CLAUDE.local.md files in the directory hierarchy above the working directory are loaded at launch. Files in subdirectories load on demand."
- (raw: claude-memory) "All discovered files are concatenated into context rather than overriding each other."
- (raw: claude-memory) "Across the directory tree, content is ordered from the highest directory down to your working directory, so instructions closer to where you launched Claude are read last."
- (raw: claude-memory) "Instead of loading them at launch, Claude Code loads each one once Claude reads, writes, or edits another file in that subdirectory."
- (raw: claude-memory) "if two instructions contradict each other, Claude may pick one arbitrarily."
- (raw: claude-memory) "By default, Claude reads AGENTS.md only when you have no CLAUDE.md in your working directory or above it."
- (raw: claude-memory) "A CLAUDE.md that already imports AGENTS.mdYour CLAUDE.md, with AGENTS.md included through the import"
- (raw: claude-memory) "a subdirectory’s AGENTS.md, when Claude opens a file there with the Read tool and that subdirectory has none of the three CLAUDE.md files of its own"
- (raw: claude-memory) "Reading AGENTS.md directly requires Claude Code v2.1.277 or later."
- (raw: claude-memory) "Claude Code reads the entry from ~/.claude/settings.json, a --settings file, or managed settings, and ignores it in project and local settings files."
- (raw: claude-memory) "Claude Code skips an AGENTS.md it has already loaded, so one that your CLAUDE.md imports or symlinks to isn’t read twice"
- (raw: claude-memory) "Project-root CLAUDE.md survives compaction: after /compact, Claude re-reads it from disk and re-injects it into the session."
- (raw: claude-memory) "Nested CLAUDE.md files in subdirectories and rules with paths: frontmatter load again on demand."
- (raw: claude-memory) "A path-scoped rule loads when Claude uses the Read, Write, or Edit tool on a matching file."
- (raw: claude-memory) "Claude treats CLAUDE.md files and auto memory as context. They aren’t enforced configuration."

### Claude Code, monorepo and large codebase page
URL: https://code.claude.com/docs/en/large-codebases (fetched 2026-12-19).
- (raw: claude-large-codebases) "A root file sets repository-wide rules and each subdirectory adds its own."
- (raw: claude-large-codebases) "Root CLAUDE.md: instructions that apply everywhere, such as coding standards and commit conventions"
- (raw: claude-large-codebases) "Per-subdirectory CLAUDE.md: conventions specific to that area’s stack."
- (raw: claude-large-codebases) "Commit these files to the repository so teammates inherit them."
- (raw: claude-large-codebases) "When you start Claude from packages/api/, it loads both packages/api/CLAUDE.md and the root CLAUDE.md."

### Claude Code best practices
URL: https://code.claude.com/docs/en/best-practices (fetched 2026-12-19).
- (raw: claude-best-practices) "every line in it takes a little of Claude’s attention on every task, whether it’s relevant or not."
- (raw: claude-best-practices) "How to confirm work in this repo: the exact test, typecheck, and lint commands, and how to run a single test file"
- (raw: claude-best-practices) "Places where the code is misleading: an old pattern that’s everywhere but that new code must not copy, or a directory that looks unused but isn’t"
- (raw: claude-best-practices) "Anything you’ve had to correct twice already"
- (raw: claude-best-practices) "Describe your architecture and file layout in CLAUDE.mdClaude reads the repo itself. Only write down what isn’t in there."
- (raw: claude-best-practices) "The memory guide recommends staying under 200."
- (raw: claude-best-practices) "If you keep adding emphasis to a CLAUDE.md line and Claude still misses it, that’s a sign the line belongs in a hook."

### agents.md
URL: https://agents.md/ (fetched 2026-12-19). The site gives no line-length guidance (searched the fetched text for "lines", "length", "short"; no hit; stated as absence, not as a quote).
- (raw: agents-md) "Place another AGENTS.md inside each package. Agents automatically read the nearest file in the directory tree, so the closest one takes precedence and every subproject can ship tailored instructions."
- (raw: agents-md) "The closest AGENTS.md to the edited file wins; explicit user chat prompts override everything."
- (raw: agents-md) "No. AGENTS.md is just standard Markdown."
- (raw: agents-md) "AGENTS.md is now stewarded by the Agentic AI Foundation under the Linux Foundation."

## 5. Repo health (cite, not remeasured)
From `docs/research/repo-health.md` (rows dated 2026-12-12 to 2026-12-17): vercel/turborepo, nrwl/nx, moonrepo/moon, pnpm/pnpm are present. Turborepo: change request closure 0.98, 1 contributor reaching the absence-factor line (3241 commits, 153 authors); Nx: 0.95, 3 (2733 commits, 223 authors), Scorecard 8; pnpm: 0.99, 1 (5730 commits, 443 authors), Scorecard 7.7. Rows for nestjs/nest and vitejs/vite also exist (lines 33 and 172 of that file; not used for a decision here). No rows for bulletproof-react, golang-standards/project-layout or Feature-Sliced Design.
