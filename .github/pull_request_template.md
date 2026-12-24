## Summary

<!-- Why this change exists, in one or two sentences. Link the issue: "Fixes #123", or "n/a" for a small change. -->

## Kind of change

<!-- Tick one. It matches the Conventional Commits type of the squash commit. -->

- [ ] `feat`: new feature
- [ ] `fix`: bug fix
- [ ] `docs`: docs only
- [ ] `refactor`: no change in behaviour
- [ ] `test`, `build`, `ci` or `chore`
- [ ] Breaking change: describe what users must change below

## Testing

<!-- Commands you ran and their results. Example:
- pnpm typecheck && pnpm lint && pnpm format:check
- pnpm test
- pnpm test:repo (Docker)
- pnpm test:e2e:compose (Docker), when web, auth or compose change
- pnpm spec:check, when the API changes
-->

## Checklist

- [ ] Tests cover the change, or I said above why none apply.
- [ ] Docs match the change (README, `docs/ARCHITECTURE.md`, `docs/SPEC.md`, a record in `docs/adr/` for a new decision with its source).
- [ ] Core code does not import from `examples/`.
- [ ] No secrets, tokens, home paths or personal data in the code, docs or commits.
- [ ] If an AI tool wrote part of this, I say which part, and I have read and understood all of it.
