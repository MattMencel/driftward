# Driftward

A 2–4 player space colonization game in the browser. Explore an unknown region of space, carry
your people to new worlds, and fight for the best planets. The rules engine is the referee.

The design is in [docs/design.md](docs/design.md).

## Getting started

Needs Node 22+ and pnpm 10.

```bash
pnpm install
pnpm dev        # web app at http://127.0.0.1:5174
pnpm test
pnpm typecheck
```

## Layout

- `packages/rules`: the pure, deterministic rules engine
- `apps/web`: the React + PixiJS client

## Licence

AGPL-3.0 with the Commons Clause. See [LICENSE](LICENSE).
