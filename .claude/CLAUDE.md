# Guillaume Erpeldinger's website

Personal website at https://www.erpeldinger.fr: a real, readable web page that doubles as a playable 2D scene. Every element can be grabbed, thrown, bombed or blown away, and a sunglasses-wearing, cigarette-smoking monkey comments, flees, hangs on elements and rebuilds the page. The page has to impress non-developers within seconds and show developers real engineering underneath.

## Branches

- `main`: the rebuild, an orphan branch with no shared history with `dev`.
- `dev`: the old site (Symfony 5.1, API Platform, EasyAdmin, React 17), kept as a reference. Never merge it into `main`.
- `main` is the GitHub default branch, so Dependabot and the scheduled CI run on it.

## Stack

- PHP 8.6 and Symfony 8.2 on FrankenPHP in worker mode, based on a trimmed `dunglas/symfony-docker` (no Vulcain or Xdebug for now). FrankenPHP's own Mercure hub pushes the live counters, kept in SQLite through Doctrine DBAL (no ORM), its tables created by Doctrine Migrations when the container starts, on the `counts` volume; APCu holds the rate limit: see [docs/deploy.md](../docs/deploy.md).
- Docker Compose: `compose.yaml` for the base, `compose.override.yaml` for dev and `compose.prod.yaml` for production.
- Twig for the pages. TypeScript built by Vite (`pentatrion/vite-bundle`, `vite-plugin-symfony`, pnpm), with Stimulus as the only link between the page and the game code. In dev, Caddy proxies `/build/` to the Vite service, with HMR. TypeScript stays on 6.0 until typescript-eslint supports 7.
- Matter.js for the physics. No Turbo for now.

## Commands

`make` lists the targets. Every tool runs in Docker, so nothing is installed on the Mac:

- `make up` and `make down`: the dev stack on https://localhost.
- `make check`: the quick checks four at a time (`JOBS`; one line each, the whole output of one that fails, logs in `.make/checks/`), then mutation testing. It covers the file layout (root entries, mirrored tests, and no declaration file in `assets/`, which `make layout-test` proves), `composer bump --dry-run` (constraints at the installed versions), PHPStan (dead code included: code only the tests use counts as dead), Rector (dry run), ECS, the Twig checks (`lint:twig` in prod, twig-cs-fixer, TwigStan), `tsc --noEmit` (with the game's pure modules compiled without the DOM), ESLint (type-aware, plus the game layer's architecture rules, proven by `tests/eslint/architecture.ts`, at most 450 lines of code a source and a complexity of 15 a function), Knip (unused TypeScript files, exports and dependencies), jscpd (`make clones`: no copied code in the sources, a capped share in the tests), Stylelint (the CUBE CSS conventions, the browser target and no keyframes name defined twice, proven by `tests/stylelint/rules.ts`), the CSS generated into `.impeccable/design.json`, the Pest and Vitest tests, mutation testing (Pest, Stryker, never incremental) of the PHP classes and TypeScript files changed since `origin/main`, Prettier, the tests of the deploy, shard, changed-lines, stamp, lock, quick-check and audit scripts (`make deploy-test`, `make shard-test`, `make changed-lines-test`, `make in-batches-test`, `make mutation-stamp-test`, `make heavy-run-test`, `make quick-check-test`, `make audit-test`), and the ports production publishes (`make ports-test`). CI runs the same, plus `make e2e` in its own job of three shards, which the deploy waits for, and mutation testing of all the code in its own job, which doesn't hold up the deploy: `make mutate-php` once and `make mutate-ts` in six shards (`SHARD`/`SHARDS`, `config/tools/shard.sh`), each with its own incremental results on a push (the only incremental Stryker runs), every mutant (`FORCE=1`) weekly or by hand.
- `make test` and `make mutate`: the tests alone, and mutation testing alone, PHP then TypeScript, one run at a time for the clone and its worktrees (`config/tools/heavy-run.sh`: a run that waits says so). Locally, test impact analysis only runs the tests a change affects, except in agent worktrees, where git can't run inside the container.
- `make fmt`: applies the Rector, ECS, twig-cs-fixer, ESLint, Stylelint and Prettier fixes.
- `make hooks`: run once per clone. Commits then run `make check`, mutating only the lines they change (`BASE=HEAD ONLY_LINES=1`, `config/tools/changed-lines.sh`; a PHP class whole), and their messages are checked. A push runs `make mutate` on everything not pushed yet, unless it already passed on this exact state (`config/tools/mutation-stamp.sh`).
- `make audit`: `composer audit` and `pnpm audit --prod` on the production dependencies, with ignores that expire (`config/tools/audit-ignore.txt`). Not in `make check`, as it needs the network; CI runs it in its own job, which doesn't hold up the deploy.
- `make prod-test`: builds and probes the production image on https://localhost:8443, next to the dev stack: headers, stalled and oversized bodies, no address of the live board in the logs, the contact form's message received by a Mailpit, the database in WAL mode, a clean stop with a stream open, the counts kept, a wrong migration, the allowlist.
- `make e2e`: the Playwright tests (axe-core on every page, the 320 px layout, the live board in two browsers) from the official Playwright image, against the production image in a stack that publishes no port. Not in `make check`. Bump `PLAYWRIGHT_VERSION` in the Makefile with `@playwright/test` (docs/testing.md). `SPEC`, `TITLE`, `REPEAT`, `WORKERS` and `SHARD` narrow it: a change runs the specs it touches locally, CI runs them all; `e2e-repeat.yaml` repeats a test on the CI.
- `make pictures`: draws again the pictures made from others (`public/`), when `favicon.svg` or what they show changes. Not a check: commit the result.
- `make run SERVICE=php|node CMD="…"`: any other command, on this checkout's images. A worktree builds its own (`wt-<repo hash>-<folder>-app-*`); `make prune-images` removes those of deleted worktrees.

## Quality gates

`make check` (via the pre-commit hook and CI) enforces the code conventions. The tool configs live in `config/tools/`: read them rather than restating them here. Editors don't find them on their own: point PhpStorm's PHPStan, Rector and ECS settings at them once. Two non-obvious points:

- `exit()`, `die()`, `dump()` and `dd()` are banned in `src/`: exit and die kill the FrankenPHP worker. The tools leave the Symfony skeleton (`public/index.php`, `config/preload.php`, the generated bundle and reference lists) as its recipes write it.
- Code is written test-first, with Pest. Every class in `src/` and every module in `assets/` (except the Vite entry) has its test at the mirrored path in `tests/` (`tests/assets/` for TypeScript, with Vitest), and every mutation of its code must be caught: a surviving mutation means a missing test.

## Conventions

- Claude manages commits here, without asking. They must be atomic. A fix to an unpushed commit is folded into it: commit it with `--fixup`, then run `make fold`. Push only once a review cycle comes back clean.
- Every user-facing text exists in French and English. What the characters say lives in `translations/lines+intl-icu.*.yaml`, the rest in `translations/messages.*.yaml`. A template holds none of its own (`config/tools/UntranslatedTextRule.php`, which lists the proper nouns).
- The error pages are static files, rendered when the image is built and served by Caddy: see "Error pages" in [docs/deploy.md](../docs/deploy.md).
- Before designing an interaction, read its row and column in [docs/interactions.md](../docs/interactions.md), and update the cells in the same commit.

### Where words go

- **A code comment** answers "why this line": a reason the code can't show, a constraint, a source. At most 3 lines, with no history or design essay.
- **`docs/`** holds the design, one page per topic, written as the current state and ending with a **Decisions** section. [docs/todo.md](../docs/todo.md) holds committed work and [docs/ideas.md](../docs/ideas.md) undecided ideas: keep both current.
- **A commit body** holds the history: why, what was measured, the trade-offs, for a reader in two years. It is not a list of review findings or a file-by-file recap.

## Architecture

The design and its decisions are in [docs/architecture.md](../docs/architecture.md). Read it before touching the game layer.

The hologram, its scenes and the projected board are in [docs/hologram.md](../docs/hologram.md).

`src/` is `src/<Domain>/<Role>/`: the roles are `ROLES` in the Makefile (`make layout`), and only `Page` uses another domain (`tests/ArchTest.php`). See "The PHP code" in docs/architecture.md.

## Prototype

The playable single-file prototype is the private artifact https://claude.ai/artifact/2Pod5PTi4ZiAVZbSWj2a5y. Use it as a reference for the feel and the behaviors (timings, lines, physics settings), not for its structure: it is the flag-based code that docs/architecture.md replaces.

## Deployment

OVH VPS (1 vCore, 2 GB RAM, 20 GB) running Debian 13. The firewall (UFW) only allows ports 22, 80 and 443 (443 in TCP and in UDP for HTTP/3), and SSH accepts keys only. Ports published by Docker bypass UFW, so the daemon publishes a port without `host_ip` on loopback only: a public port needs `host_ip: 0.0.0.0` in `compose.yaml`. Docker's packages are outside unattended-upgrades: upgrade them by hand. FrankenPHP is exposed directly and handles HTTPS. A push to `main` builds the production image, pushes it to GHCR and deploys it over SSH: see [docs/deploy.md](../docs/deploy.md). The site is open since 2026-12-28; a Caddy client-IP allowlist (`SITE_ALLOWLIST`) can close it again.
