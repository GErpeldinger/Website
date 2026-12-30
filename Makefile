# Every tool runs in Docker, so the Mac, CI and agent worktrees use the same versions.
# `run --no-deps` publishes no ports, so it works next to a running dev stack. One project for
# every checkout, or each agent worktree would leave its own volumes and network behind.
#
# Each agent worktree has its own images (compose's IMAGES_PREFIX, see below): the rebuild stamp is
# per checkout, so a shared image would silently become another checkout's after its rebuild.
# The main checkout keeps the plain names, which the dev stack and CI use.
TOOLS_RUN := docker compose -p website-tools run --rm --no-deps -T
PHP := $(TOOLS_RUN) php
NODE := $(TOOLS_RUN) node
# Slug of a checkout's folder name, for the names of Docker images and projects.
SLUG := $(shell basename "$(CURDIR)" | tr 'A-Z' 'a-z' | tr -c 'a-z0-9\n' '-')
# In a worktree, git's directory is not the common one. The prefix carries a hash of the common
# directory, so two clones never share images and `prune-images` only touches its own repo's.
# Exported: compose reads it from the environment. An IMAGES_PREFIX already set wins.
GIT_DIRS := $(shell git rev-parse --path-format=absolute --git-dir --git-common-dir 2>/dev/null)
REPO := $(shell printf %s '$(word 2,$(GIT_DIRS))' | shasum | cut -c1-6)
ifndef IMAGES_PREFIX
ifneq ($(word 1,$(GIT_DIRS)),$(word 2,$(GIT_DIRS)))
IMAGES_PREFIX := wt-$(REPO)-$(SLUG)-
endif
endif
export IMAGES_PREFIX
TOOLS := config/tools
WORKTREES := .claude/worktrees
CACHE := .cache
BASE ?= origin/main

# Sources under assets/ without a test: the Vite entry (only wiring), and the placeholder that keeps
# tsconfig.game.json non-empty until the first game module lands.
MIRROR_EXEMPT := assets/app.ts

# Tracked root entries. A new one goes here on purpose; tool configs go in config/tools/.
ROOT := .claude .dockerignore .editorconfig .env .env.dev .env.test .gitattributes .githooks .github .gitignore .impeccable \
	DESIGN.md Dockerfile LICENSE Makefile NOTICE.md PRODUCT.md assets bin compose.override.yaml compose.prod.yaml compose.yaml composer.json composer.lock \
	config deploy design docs frankenphp migrations package.json pnpm-lock.yaml public src symfony.lock templates tests translations

# Every class but the Kernel sits in src/<Domain>/<Role>/. A new role goes here on purpose.
# No domain takes the name of a role, or src/Controller/Service/ would pass.
ROLES := Controller|Enum|Exception|Form|Repository|Service|Twig

.DEFAULT_GOAL := help
.PHONY: help up down prune-images run check layout layout-test php js phpstan rector ecs twig tsc eslint stylelint knip clones sidecar test mutate mutate-php mutate-ts mutate-all prettier fmt hooks clean-tree fold prod-test e2e pictures deploy-test ports-test shard-test changed-lines-test in-batches-test mutation-stamp-test heavy-run-test quick-check-test audit audit-test

help: ## List the targets
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{ printf "  %-14s %s\n", $$1, $$2 }'

# `run` never rebuilds an existing image, so the tool images are rebuilt here, and only when
# what they are built from changes: an unconditional `--build` doubled the time of `make check`.
TOOL_SERVICES := php node
# Not under var/: on Linux the dev container creates var/ owned by root, and the host can't write it.
IMAGES := .make/tool-images.stamp
# package.json too: the Node image installs the pnpm its packageManager pins.
$(IMAGES): Dockerfile compose.yaml compose.override.yaml package.json $(shell find frankenphp -type f)
	docker compose -p website-tools build $(TOOL_SERVICES)
	@mkdir -p $(@D) && touch $@

# The dev stack runs the tool images (php, and vite from the node image): $(IMAGES) rebuilds them
# when their sources change, and `up` then recreates the containers on the new image.
up: vendor $(IMAGES) | $(WORKTREES) ## Start the dev stack on https://localhost
	docker compose up --wait

down: ## Stop the dev stack
	docker compose down

# A worktree's images (wt-<repo>-<folder>-app-*) outlive it. Removes those of this repo whose
# worktree is gone, after the stopped containers made from them; a running one keeps its image.
prune-images: ## Remove the images of worktrees that no longer exist
	@live=$$(git worktree list --porcelain | sed -n 's|^worktree .*/||p' | tr 'A-Z' 'a-z' | tr -c 'a-z0-9\n' '-'); \
	docker image ls --format '{{.Repository}}' | grep -E '^wt-$(REPO)-.+-app-(php-dev|php-prod|node)$$' | sort -u \
	| while read -r image; do \
		name=$${image#wt-$(REPO)-}; name=$${name%-app-*}; \
		echo "$$live" | grep -qxF "$$name" && continue; \
		echo "removing $$image"; \
		for container in $$(docker ps -aq --filter ancestor="$$image" --filter status=exited --filter status=created); do \
			docker container rm "$$container" >/dev/null; \
		done; \
		docker rmi "$$image" || :; \
	done

# For agents: any command in a tool container, on this checkout's images, e.g.
# make run SERVICE=php CMD="vendor/bin/pest --filter Foo"; for a shell, CMD="sh -c '...'".
# $(value CMD): Make must not expand a dollar sign of the command.
run: vendor ## Run CMD in a tool container (SERVICE=php or node)
	$(if $(filter php node,$(SERVICE)),,$(error SERVICE must be php or node))
	$(if $(value CMD),,$(error CMD is required))
	$(TOOLS_RUN) $(SERVICE) $(value CMD)

# The php container masks this folder with a volume. Created here first, or Docker creates it
# owned by root on Linux, and agents can no longer make worktrees in it.
$(WORKTREES):
	mkdir -p $@

# Every tool's cache (see config/tools/, compose.override.yaml). Created by the host, so the
# folder itself is the user's. On Linux its subfolders belong to root, as the tools write them.
$(CACHE):
	mkdir -p $@

# The touch runs in the container: on Linux the directory belongs to the container's root.
vendor: composer.json composer.lock $(IMAGES) | $(WORKTREES) $(CACHE)
	$(PHP) sh -c 'composer install --no-interaction --no-progress && touch vendor'

node_modules: package.json pnpm-lock.yaml $(IMAGES) | $(CACHE)
	$(NODE) sh -c 'pnpm install --frozen-lockfile && touch node_modules'

# The checks that take seconds, the longest first, so that none is left to end alone.
QUICK_CHECKS := php eslint mutation-stamp-test tsc js clones knip stylelint prettier sidecar layout-test \
	layout deploy-test ports-test shard-test changed-lines-test in-batches-test heavy-run-test quick-check-test audit-test
QUICK_LOGS := .make/checks
# On twelve cores 6 is no faster, and 8 is slower.
JOBS ?= 4

# The quick checks run at once, on what is made here once for all of them: the images, the packages
# and the network of the tool containers. Mutation testing comes last: it takes minutes, and a quick
# check that fails must not wait for it.
check: vendor node_modules ## Run every check CI runs, tests and mutation testing included
	@docker network inspect website-tools_default > /dev/null 2>&1 || $(PHP) true
	@mkdir -p $(QUICK_LOGS)
	@$(MAKE) --no-print-directory -j$(JOBS) $(addprefix quick-,$(QUICK_CHECKS)) \
		|| { echo "make check failed: see FAIL above, or the logs in $(QUICK_LOGS)/." >&2; exit 1; }
	@$(MAKE) --no-print-directory mutate

# macOS has Make 3.81, which can't keep the output of parallel targets apart (-O).
quick-%:
	@sh $(TOOLS)/quick-check.sh $* $(QUICK_LOGS) $(MAKE) --no-print-directory $*

layout:
	@extra=$$(git ls-files | cut -d/ -f1 | sort -u | grep -vxF $(addprefix -e ,$(ROOT)) || :); \
	if [ -n "$$extra" ]; then \
		echo "Unexpected root entries: $$extra" >&2; \
		echo "Tool configs go in $(TOOLS)/; anything else must be added to ROOT in the Makefile." >&2; \
		exit 1; \
	fi
	@misplaced=$$({ git ls-files 'src/*.php' | grep -vxF src/Kernel.php | grep -vE '^src/[^/]+/($(ROLES))/[^/]+\.php$$'; \
		git ls-files 'src/*.php' | grep -E '^src/($(ROLES))/'; } | sort -u); \
	if [ -n "$$misplaced" ]; then \
		echo "Every class sits in src/<Domain>/<Role>/, with a role among $(ROLES), and no domain is named after one. Move it, or add the role to ROLES in the Makefile. Misplaced:" $$misplaced >&2; \
		exit 1; \
	fi
	@missing=$$(git ls-files 'src/*.php' | sed -e 's#^src/#tests/#' -e 's#\.php$$#Test.php#' \
		| while read -r test; do git ls-files --error-unmatch "$$test" > /dev/null 2>&1 || echo "$$test"; done); \
	if [ -n "$$missing" ]; then \
		echo "Every class in src/ has its test at the mirrored path. Missing: $$missing" >&2; \
		exit 1; \
	fi
	@declared=$$(git ls-files 'assets/*.d.ts' 'assets/*.d.mts' 'assets/*.d.cts' 'assets/*.d.*.ts'); \
	if [ -n "$$declared" ]; then \
		echo "skipLibCheck skips every declaration file, so a wrong type in it becomes any: make it a plain .ts module." >&2; \
		echo "No declaration file goes in assets/. Found:" $$declared >&2; \
		exit 1; \
	fi
	@missing=$$(git ls-files 'assets/*.ts' | grep -vxF $(addprefix -e ,$(MIRROR_EXEMPT)) \
		| sed -e 's#^assets/#tests/assets/#' -e 's#\.ts$$#.test.ts#' \
		| while read -r test; do [ -f "$$test" ] || echo "$$test"; done); \
	if [ -n "$$missing" ]; then \
		echo "Every TypeScript source in assets/ has its test at the mirrored path. Missing: $$missing" >&2; \
		exit 1; \
	fi

# The checks on declaration files and the place of classes, against a copy of git's index. On the
# host, like `layout`:
# git can't run in the container of a worktree.
layout-test:
	sh $(TOOLS)/layout-test.sh

# PHPStan and Rector read the dev container, and each `run` starts with an empty var/.
WARM := bin/console cache:warmup -q

# On a cold cache a worker needs more than PHP's default 128 MB.
PHPSTAN := vendor/bin/phpstan analyse -c $(TOOLS)/phpstan.neon --no-progress --memory-limit=256M
RECTOR := vendor/bin/rector process --config $(TOOLS)/rector.php --no-progress-bar
ECS := vendor/bin/ecs check --config $(TOOLS)/ecs.php --no-progress-bar
# TwigStan compiles the templates and has PHPStan analyse them next to the controllers that render them.
# lint:twig compiles like production: only it catches a debug-only function (dump) in a template.
TWIG := bin/console lint:twig --env=prod --no-debug templates \
	&& vendor/bin/twig-cs-fixer lint --config $(TOOLS)/twig-cs-fixer.php \
	&& vendor/bin/twigstan -c $(TOOLS)/twigstan.php --no-interaction
# Pest only knows it runs on CI from --ci, which turns test impact analysis off there.
PEST := vendor/bin/pest --configuration $(TOOLS)/phpunit.xml --parallel $(if $(CI),--ci)
# Constraints stay at the installed versions, so an update can never go backwards.
BUMPED := composer bump --dry-run

# Every mutation must be caught: a surviving one is a missing test. A class with nothing to
# mutate (an enum, an interface) passes.
MUTATION_MIN := 100
MUTATE := --mutate --min=$(MUTATION_MIN) --ignore-min-score-on-zero-mutations
# The classes this branch added, changed or renamed, untracked ones included, as Pest's --class
# list; --merge-base leaves out what BASE gained meanwhile. Double-quote it: unquoted, the shell
# drops the backslashes, no class matches, and the zero-mutation flag passes the run.
CHANGED_CLASSES = $(shell git rev-parse --verify --quiet $(BASE) >/dev/null \
	&& { git diff --name-only --diff-filter=ACMR --merge-base $(BASE) -- 'src/*.php'; \
		git ls-files --others --exclude-standard -- 'src/*.php'; } \
	| sed -e 's|^src/||' -e 's|\.php$$||' -e 's|/|\\|g' -e 's|^|App\\|' | paste -sd, -)

# The same rule for the TypeScript sources Stryker mutates. --mutate replaces the list in
# config/tools/stryker.config.json, so the entry is excluded here too.
CHANGED_TS = $(shell git rev-parse --verify --quiet $(BASE) >/dev/null \
	&& { git diff --name-only --diff-filter=ACMR --merge-base $(BASE) -- 'assets/*.ts' ':!assets/app.ts'; \
		git ls-files --others --exclude-standard -- 'assets/*.ts' ':!assets/app.ts'; } \
	| paste -sd, -)
# ONLY_LINES=1 mutates only the lines changed in them: a commit's check, as the push does the files.
MUTATED_TS = $(if $(ONLY_LINES),$(shell sh $(TOOLS)/changed-lines.sh $(BASE)),$(CHANGED_TS))
# Incremental mode only for mutate-all (--incremental): Stryker 10.1.1 keeps a static mutant's
# survival after the test that kills it is written, and counts stale results of files it doesn't
# mutate. CI saves its cache only after a green job, so no survivor gets in there.
# The flag: Stryker sends every mutant and its tests to its type checker in one message, and V8's fast
# JSON.stringify kills Node over 256 MiB of it ("Zone Allocation failed"), however much memory is free.
STRYKER := node --no-json-stringify-fast-path node_modules/@stryker-mutator/core/bin/stryker.js run $(TOOLS)/stryker.config.json
# With that flag, the message may be as long as a string can, 536 million characters: 69 files made 178.
MUTATED_AT_ONCE := 40
VITEST := pnpm run test

# The forced command of the deploy key, against a fake docker: it only needs a shell and tar.
deploy-test: $(IMAGES)
	$(PHP) sh deploy/test.sh

# The ports production publishes, from the config the VPS merges: no port variable is set there.
ports-test: $(IMAGES)
	env -u HTTP_PORT -u HTTPS_PORT -u HTTP3_PORT SERVER_NAME=ports-test APP_SECRET=ports-test \
		docker compose -f compose.yaml -f compose.prod.yaml config --format json | $(PHP) sh deploy/ports-test.sh

# One container and one warmup for the PHP checks. The targets below run each step alone.
php: vendor
	$(PHP) sh -c '$(BUMPED) && $(WARM) && $(PHPSTAN) && $(RECTOR) --dry-run && $(ECS) \
		&& $(TWIG) && $(PEST)'

js: node_modules
	$(NODE) $(VITEST)

phpstan: vendor
	$(PHP) sh -c '$(WARM) && $(PHPSTAN)'

rector: vendor
	$(PHP) sh -c '$(WARM) && $(RECTOR) --dry-run'

ecs: vendor
	$(PHP) $(ECS)

twig: vendor
	$(PHP) sh -c '$(WARM) && $(TWIG)'

# Locally, tests/Pest.php turns on test impact analysis: only the tests a change affects run.
test: vendor node_modules ## Run the PHP and JavaScript tests
	$(PHP) $(PEST)
	$(NODE) $(VITEST)

# Two at once take longer than one after the other, and the slow tests of a survivor may then run out
# of time, which counts as a kill. The two mutation runs of a target take the lock in turn.
HEAVY := sh $(TOOLS)/heavy-run.sh

# The commands are part of the stamp of a full run (config/tools/mutation-stamp.sh), word for word:
# the changed files and every option are in them. No single quote in them.
MUTATE_CHANGED = $(if $(CHANGED_CLASSES),$(HEAVY) "mutate PHP" $(PHP) $(PEST) $(MUTATE) --class="$(CHANGED_CLASSES)",echo "Mutation testing: no PHP class changed since $(BASE).") \
	&& $(if $(MUTATED_TS),$(HEAVY) "mutate TypeScript" $(NODE) sh $(TOOLS)/in-batches.sh $(MUTATED_AT_ONCE) "$(MUTATED_TS)" $(STRYKER) --mutate,echo "Mutation testing: no TypeScript source changed since $(BASE).")
# REUSE_STAMP=1, for a push, runs nothing when a full run passed on this exact state.
mutate: vendor node_modules ## Mutation-test the PHP classes and TypeScript sources changed since BASE (origin/main)
	@$(if $(ONLY_LINES),sh -c,sh $(TOOLS)/mutation-stamp.sh $(if $(REUSE_STAMP),reuse,record) $(BASE)) '$(MUTATE_CHANGED)'

# On CI, every class and every TypeScript source, including any that no test declares with covers().
# FORCE=1 redoes every mutant: Stryker's incremental results miss a change to a helper, an imported
# module or the config. Run it with FORCE=1 locally too: a failed run leaves survivors in the cache.
# SHARD=i SHARDS=n mutates shard i of n of the TypeScript (config/tools/shard.sh): CI runs one per job.
mutate-all: mutate-php mutate-ts

mutate-php: vendor
	$(HEAVY) $@ $(PHP) $(PEST) $(MUTATE) --everything

mutate-ts: node_modules
	$(HEAVY) $@ $(NODE) sh -c '$(if $(SHARD),files=$$(sh $(TOOLS)/shard.sh $(SHARD) $(SHARDS)) && [ -n "$$files" ] && )$(STRYKER) --incremental --incrementalFile $(CACHE)/stryker/incremental$(if $(SHARD),-$(SHARD)).json$(if $(FORCE), --force)$(if $(SHARD), --mutate "$$files")'

# The shard script, against a temporary tree of sources.
shard-test: $(IMAGES)
	$(NODE) sh $(TOOLS)/shard-test.sh

# On the host, like `layout-test`: it needs git.
changed-lines-test:
	sh $(TOOLS)/changed-lines-test.sh

in-batches-test:
	sh $(TOOLS)/in-batches-test.sh

# On the host too, like the next two.
mutation-stamp-test:
	sh $(TOOLS)/mutation-stamp-test.sh

heavy-run-test:
	sh $(TOOLS)/heavy-run-test.sh

quick-check-test:
	sh $(TOOLS)/quick-check-test.sh

# The advisories of the production dependencies: it needs the network and answers differently from
# one day to the next, so it is not in `check`. CI runs it in its own job, which doesn't gate the
# deploy. Ignored advisories, and when each ignore ends, are in $(TOOLS)/audit-ignore.txt.
audit: $(IMAGES) | $(CACHE) ## Audit the production dependencies for known advisories
	@status=0; \
	$(PHP) sh $(TOOLS)/audit.sh composer || status=1; \
	$(NODE) sh $(TOOLS)/audit.sh pnpm || status=1; \
	exit $$status

# The audit script, against a fake composer and pnpm.
audit-test: $(IMAGES)
	$(NODE) sh $(TOOLS)/audit-test.sh

# package.json points Prettier (and editors) to $(TOOLS)/prettier.json.
PRETTIER := node_modules/.bin/prettier --cache --cache-location $(CACHE)/prettier --ignore-path .gitignore --ignore-path $(TOOLS)/prettierignore

# Type-checks the TypeScript sources and the Vite config; $(TOOLS)/tsconfig.json keeps its cache in $(CACHE)/tsc.
tsc: node_modules
	$(NODE) pnpm run typecheck

# The config is in package.json. The second script proves each architecture
# rule can fail (tests/eslint/architecture.ts).
eslint: node_modules
	$(NODE) sh -c 'pnpm run lint && pnpm run lint:architecture'

# The CUBE CSS conventions (config/tools/stylelint.config.ts), then the proof that each rule can
# fail and that no two keyframes share a name (tests/stylelint/rules.ts).
stylelint: node_modules
	$(NODE) sh -c 'pnpm run lint:css && pnpm run lint:css-rules'

# The files, exports and npm packages nothing uses (config/tools/knip.ts).
knip: node_modules
	$(NODE) pnpm run knip

# Copied code (config/tools/jscpd.json): none in the sources, a capped share in the tests.
clones: node_modules
	$(NODE) sh -c 'pnpm run clones && pnpm run clones:tests'

# The component CSS of .impeccable/design.json is generated from the block files; make fmt writes it.
sidecar: node_modules
	$(NODE) node $(TOOLS)/design-sidecar.ts --check

prettier: node_modules
	$(NODE) $(PRETTIER) --check .

# Rector first: ECS then formats what Rector rewrote.
fmt: vendor node_modules ## Apply the automatic fixes
	$(PHP) sh -c '$(WARM) && $(RECTOR) && $(ECS) --fix \
		&& vendor/bin/twig-cs-fixer lint --fix --config $(TOOLS)/twig-cs-fixer.php'
	$(NODE) sh -c 'pnpm run lint:fix && pnpm run lint:css:fix && node $(TOOLS)/design-sidecar.ts'
	$(NODE) $(PRETTIER) --write .

hooks: ## Use the repo's git hooks
	git config core.hooksPath .githooks

# The checks read the working tree, so before a commit or a fold it must hold exactly the commits.
clean-tree:
	@if ! git diff --quiet || [ -n "$$(git ls-files --others --exclude-standard)" ]; then \
		echo "The checks read the working tree, which has unstaged or untracked changes:" >&2; \
		git status --short >&2; \
		echo "Stage them, or commit them separately first." >&2; \
		exit 1; \
	fi

# Git runs no pre-commit hook during a rebase, so each rewritten commit is checked here.
fold: clean-tree ## Fold the fixup! commits since BASE (origin/main), checking every rewritten commit
	GIT_SEQUENCE_EDITOR=: git rebase -i --autosquash --exec 'make check BASE=HEAD~1 ONLY_LINES=1' $(BASE)

# Its own project, one per checkout (dev's root-owned caddy volumes break the non-root image,
# and two worktrees must not share a stack), on its own ports so it runs next to the dev stack.
PROD_PROJECT := prodtest-$(SLUG)

# CI sets IMAGE to the image it already built and PROD_BUILD to --no-build, so the probe runs the
# image that gets pushed. The probe is open (no SITE_ALLOWLIST), as the site is by default.
PROD_BUILD ?= --build

# Changes the database, then fails.
WRONG_MIGRATION := Version99991231235959.php
WRONG_CONTAINER := $(PROD_PROJECT)-wrong-migration
BROKEN_CONTAINER := $(PROD_PROJECT)-broken

# A signal exits explicitly, so the EXIT cleanup also runs on Ctrl-C (dash skips it otherwise).
prod-test: ## Build and probe the production image on https://localhost:8443
	@set -e; \
	export SERVER_NAME=localhost APP_SECRET=local-prod-test HTTP_PORT=8080 HTTPS_PORT=8443 HTTP3_PORT=8443; \
	compose='docker compose -p $(PROD_PROJECT) -f compose.yaml -f compose.prod.yaml -f $(TOOLS)/compose.mailer.yaml'; \
	trap "$$compose down -v >/dev/null 2>&1" EXIT; \
	trap 'exit 130' INT TERM; \
	$$compose up $(PROD_BUILD) --wait; \
	status=$$(curl --insecure --silent --show-error --output /dev/null --write-out '%{http_code}' https://localhost:8443) || status=000; \
	echo "production image answered HTTP $$status"; \
	case $$status in [1-4][0-9][0-9]) ;; *) exit 1 ;; esac; \
	script=$$(curl --insecure --silent https://localhost:8443/fr/ | sed -n 's|.*<script[^>]* src="\(/build/[^"]*\)".*|\1|p'); \
	test -n "$$script" || { echo "no /build/ script tag on the page" >&2; exit 1; }; \
	status=$$(curl --insecure --silent --output /dev/null --write-out '%{http_code}' "https://localhost:8443$$script") || status=000; \
	echo "built script $$script answered HTTP $$status"; \
	test "$$status" = 200; \
	page=$$(curl --insecure --silent --show-error --head https://localhost:8443/fr/) || { echo "HEAD on the page failed" >&2; exit 1; }; \
	asset=$$(curl --insecure --silent --show-error --head "https://localhost:8443$$script") || { echo "HEAD on the built script failed" >&2; exit 1; }; \
	for header in 'strict-transport-security: max-age=' 'x-content-type-options: nosniff' 'x-frame-options: DENY' \
		'referrer-policy: strict-origin-when-cross-origin' 'content-security-policy: '; do \
		echo "$$page" | grep -iqF "$$header" || { echo "missing header on the page: $$header" >&2; exit 1; }; \
	done; \
	policy=$$(echo "$$page" | grep -i '^content-security-policy:'); \
	for directive in "default-src 'self'" "script-src 'self'" "style-src 'self'" "img-src 'self'" "font-src 'self'" \
		"connect-src 'self'" "object-src 'none'" "base-uri 'none'" "form-action 'self'"; do \
		echo "$$policy" | grep -qE "(: |; )$$directive;" || { echo "the policy lost: $$directive" >&2; exit 1; }; \
	done; \
	test "$$(echo "$$policy" | tr -d '\r' | tr ';' '\n' | grep -c .)" = 10 || { echo "the policy has more or fewer than ten directives: $$policy" >&2; exit 1; }; \
	echo "$$policy" | grep -qE "; frame-ancestors 'none'[[:space:]]*$$" || { echo "the policy lost: frame-ancestors 'none'" >&2; exit 1; }; \
	! echo "$$policy" | grep -q 'unsafe-' || { echo "the policy allows unsafe-*: $$policy" >&2; exit 1; }; \
	for home in fr en; do \
		html=$$(curl --fail --insecure --silent --show-error "https://localhost:8443/$$home/"); \
		! echo "$$html" | grep -oiE '<script[^>]*>' | grep -qiv '[[:space:]]src=' || { echo "inline script on /$$home/" >&2; exit 1; }; \
		! echo "$$html" | grep -qiE '<style|[[:space:]]style=|[[:space:]]on[a-z]+=' || { echo "inline style or event handler on /$$home/" >&2; exit 1; }; \
	done; \
	! echo "$$page" | grep -iq '^server:' || { echo "the page still sends a Server header" >&2; exit 1; }; \
	echo "$$asset" | grep -iqF 'cache-control: public, max-age=31536000, immutable' || { echo "the built script is not immutable" >&2; exit 1; }; \
	echo "security headers and asset caching present"; \
	: 'PHP reads the body of a form before anything runs, whatever the page.'; \
	stalled_body() { \
		answer=$$({ printf '{'; sleep 7; } | curl --insecure --silent "$$1" --max-time 8 --output /dev/null \
			--write-out '%{http_version} %{http_code}' --header 'Content-Type: application/x-www-form-urlencoded' \
			--request POST --upload-file - https://localhost:8443/fr/) || :; \
		test "$$answer" = "$$2 408" || { echo "a request that never sends its body keeps its PHP thread: HTTP $$answer" >&2; return 1; }; \
	}; \
	stalled_body --http1.1 1.1 & first=$$!; \
	stalled_body --http2 2; \
	wait $$first; \
	echo "stalled request bodies cut off over HTTP/1.1 and HTTP/2"; \
	for marker in 'Director panel (development only)' ' did not start.' '.director{' '.director '; do \
		found=0; $$compose exec -T php grep -rqF -- "$$marker" public/build/assets || found=$$?; \
		case $$found in \
			1) ;; \
			0) echo "the development panel is in the production build: $$marker" >&2; exit 1 ;; \
			*) echo "could not scan public/build/assets (exit $$found)" >&2; exit 1 ;; \
		esac; \
	done; \
	echo "no development panel in the production build"; \
	site=https://localhost:8443; hub="$$site/.well-known/mercure?match=board"; \
	sh deploy/precompressed-test.sh $$site "$$script" "$$compose"; \
	sh deploy/error-pages-test.sh $$site open; \
	sh deploy/contact-test.sh $$site closed "$$compose"; \
	curl --fail --insecure --silent --show-error --output /dev/null --header "Origin: $$site" --json '{"bombs":3}' "$$site/counts"; \
	mode=$$($$compose exec -T php php -r 'echo new PDO("sqlite:var/data/app.sqlite")->query("PRAGMA journal_mode")->fetchColumn();'); \
	test "$$mode" = wal || { echo "the database is not in WAL mode: $$mode" >&2; exit 1; }; \
	owners=$$($$compose exec -T php stat -c %U var/data/app.sqlite var/data/app.sqlite-wal var/data/app.sqlite-shm | tr '\n' ' '); \
	test "$$owners" = 'www-data www-data www-data ' || { echo "the database files are not all www-data's: $$owners" >&2; exit 1; }; \
	echo "the database is in WAL mode, its three files written by www-data"; \
	: 'A length that is not announced, then one that is.'; \
	for body in '--upload-file - /counts' '--data-binary @- /index.php/counts'; do \
		status=$$(head -c 2000 /dev/zero | curl --insecure --silent --max-time 5 --output /dev/null --write-out '%{http_code}' \
			--header "Origin: $$site" --header 'Content-Type: application/json' --request POST $${body% *} "$$site$${body##* }") || :; \
		test "$$status" = 413 || { echo "$${body##* } reads a body without a limit: HTTP $$status" >&2; exit 1; }; \
	done; \
	status=$$(curl --insecure --silent --output /dev/null --write-out '%{http_code}' "$$site/index.php/counts") || :; \
	test "$$status" = 404 || { echo "/index.php/counts is a second address of /counts: HTTP $$status" >&2; exit 1; }; \
	status=$$(curl --insecure --silent --max-time 3 --output /dev/null --write-out '%{http_code}' "$$hub") || :; \
	test "$$status" = 200 || { echo "the event stream does not open: HTTP $$status" >&2; exit 1; }; \
	curl --fail --insecure --silent --no-buffer --max-time 60 --output /dev/null "$$hub" & stream=$$!; \
	sleep 1; \
	kill -0 $$stream 2>/dev/null || { echo "the event stream did not stay open" >&2; exit 1; }; \
	: 'The clock counts the streams again every 2 s, and answers nobody else.'; \
	sleep 3; \
	curl --fail --insecure --silent --show-error "$$site/counts" | grep -q '"online":1}' || { echo "an open event stream is not counted online" >&2; exit 1; }; \
	status=$$(curl --insecure --silent --output /dev/null --write-out '%{http_code}' "$$site/online") || :; \
	test "$$status" = 404 || { echo "anyone can have the visitors online counted again: HTTP $$status" >&2; exit 1; }; \
	$$compose logs php | grep '"uri":"/fr/"' | grep -E '"(client|remote)_(ip|addr)"' >/dev/null \
		|| { echo "no access log line to compare with: the next check proves nothing" >&2; exit 1; }; \
	! $$compose logs php | grep -E '"(client|remote)_(ip|addr)"' | grep -E '"uri":"/counts|mercure' \
		|| { echo "the live board writes addresses to the log" >&2; exit 1; }; \
	$$compose stop; \
	status=$$(docker inspect --format '{{.State.ExitCode}}' "$$($$compose ps --all --quiet php)"); \
	test "$$status" = 0 || { echo "an open event stream kept the server from stopping (exit $$status)" >&2; exit 1; }; \
	SITE_ALLOWLIST=192.0.2.0/24 $$compose up --no-build --wait; \
	for url in "$$site/fr/" "$$site/fr/contact" "$$site/counts" "$$hub"; do \
		status=$$(curl --insecure --silent --max-time 5 --output /dev/null --write-out '%{http_code}' "$$url") || :; \
		test "$$status" = 403 || { echo "the allowlist lets $$url through: HTTP $$status" >&2; exit 1; }; \
	done; \
	sh deploy/error-pages-test.sh $$site denied "$$script"; \
	$$compose exec -T php touch /tmp/repair; \
	sh deploy/error-pages-test.sh $$site denied "$$script"; \
	$$compose exec -T php php -r 'echo new PDO("sqlite:var/data/app.sqlite")->query("SELECT total FROM counter WHERE action = \"bombs\"")->fetchColumn();' \
		| grep -qx 3 || { echo "the counts did not outlive the container" >&2; exit 1; }; \
	echo "small bodies only, the visitors online counted, no address in the log, clean stop with a stream open, counts kept, allowlist on the page, the counts and the hub"; \
	MAILER_DSN=smtp://mailer:1025 CONTACT_SENDER=site@example.com CONTACT_RECIPIENT=owner@example.com \
		$$compose up --no-build --force-recreate --wait; \
	sh deploy/contact-test.sh $$site open "$$compose"; \
	$$compose exec -T php touch /tmp/repair; \
	sh deploy/error-pages-test.sh $$site repair; \
	$$compose stop; \
	php=$$($$compose ps --all --quiet php); \
	trap "docker stop $(BROKEN_CONTAINER) $(WRONG_CONTAINER) >/dev/null 2>&1 || :; $$compose down -v >/dev/null 2>&1" EXIT; \
	: 'The same image in a language that cannot be: PHP fails on every page, and on its error page too.'; \
	$$compose run --rm --detach --service-ports --name $(BROKEN_CONTAINER) --env 'DEFAULT_LOCALE=?' php >/dev/null; \
	curl --insecure --silent --retry 30 --retry-delay 1 --retry-all-errors --output /dev/null "$$site/build/nowhere"; \
	sh deploy/error-pages-test.sh $$site broken; \
	docker stop $(BROKEN_CONTAINER) >/dev/null; \
	: 'The same database and image, given a migration that is wrong.'; \
	docker run --rm --detach --name $(WRONG_CONTAINER) --volumes-from $$php --publish 127.0.0.1:8443:443 --env SERVER_NAME --env APP_SECRET \
		--volume "$(CURDIR)/tests/Fixtures/Migrations/$(WRONG_MIGRATION):/app/migrations/$(WRONG_MIGRATION):ro" \
		--health-interval 1s --health-start-period 1s --health-retries 1 $$(docker inspect --format '{{.Image}}' $$php) >/dev/null; \
	html=$$(curl --fail --insecure --silent --show-error --retry 30 --retry-delay 1 --retry-all-errors "$$site/fr/"); \
	echo "$$html" | grep -q 'data-total="3"' || { echo "a wrong migration takes the counts off the page" >&2; exit 1; }; \
	for _ in $$(seq 60); do \
		health=$$(docker inspect --format '{{.State.Health.Status}}' $(WRONG_CONTAINER)); \
		test "$$health" = starting || break; \
		sleep 1; \
	done; \
	test "$$health" = unhealthy || { echo "a wrong migration goes unnoticed: the container is $$health" >&2; exit 1; }; \
	docker logs $(WRONG_CONTAINER) 2>&1 | grep -q 'no such table: nowhere' || { echo "the log does not say what is wrong with the migration" >&2; exit 1; }; \
	docker exec $(WRONG_CONTAINER) php -r 'echo new PDO("sqlite:var/data/app.sqlite")->query("SELECT count(*) FROM sqlite_master WHERE name = \"half_done\"")->fetchColumn();' \
		| grep -qx 0 || { echo "a wrong migration left something behind" >&2; exit 1; }; \
	echo "a wrong migration changes nothing, keeps the page up and makes the container unhealthy"

# The browser joins the php container's network, so the stack publishes no port (docs/testing.md).
E2E_PROJECT := e2e-$(SLUG)
PLAYWRIGHT_VERSION := 1.66.1
PLAYWRIGHT_IMAGE := mcr.microsoft.com/playwright:v$(PLAYWRIGHT_VERSION)-noble

# All the tests, unless SPEC (a regex of spec files), TITLE (of test titles) or SHARD (1/3) picks
# some; REPEAT and WORKERS are Playwright's --repeat-each and --workers. From the environment, as CI
# sets them, the shell reads them as they are; after `make e2e`, make first expands any `$`.
E2E_OPTIONS := $${SPEC:+"$$SPEC"} $${TITLE:+--grep "$$TITLE"} $${REPEAT:+--repeat-each "$$REPEAT"} \
	$${WORKERS:+--workers "$$WORKERS"} $${SHARD:+--shard "$$SHARD"}
IN_BROWSER := node_modules/.bin/playwright test --config $(TOOLS)/playwright.config.ts $(E2E_OPTIONS)

# Not in `check`: it needs the production image, like prod-test. IMAGE and PROD_BUILD work as there.
e2e: node_modules ## Run the Playwright tests (axe, 320 px layout) against the production image
	@set -e; \
	installed=$$(sed -n 's/.*"version": "\(.*\)",/\1/p' node_modules/@playwright/test/package.json); \
	test "$$installed" = "$(PLAYWRIGHT_VERSION)" || { echo "@playwright/test is $$installed: set PLAYWRIGHT_VERSION in the Makefile to match" >&2; exit 1; }; \
	export SERVER_NAME=localhost APP_SECRET=local-e2e; \
	compose='docker compose -p $(E2E_PROJECT) -f compose.yaml -f compose.prod.yaml -f $(TOOLS)/compose.mailer.yaml -f $(TOOLS)/compose.e2e.yaml'; \
	trap "$$compose down -v >/dev/null 2>&1" EXIT; \
	trap 'exit 130' INT TERM; \
	$$compose up $(PROD_BUILD) --wait; \
	mkdir -p $(CACHE)/errors; \
	$$compose cp php:/app/errors/. $(CACHE)/errors; \
	docker run --rm --init --ipc=host --network "container:$$($$compose ps -q php)" \
		-v "$(CURDIR):/app" -w /app -e PWTEST_SHARD_WEIGHTS $(PLAYWRIGHT_IMAGE) $(IN_BROWSER)

# Not a check: run it when favicon.svg or what a picture shows changes, and commit the result.
pictures: IN_BROWSER := node $(TOOLS)/pictures.ts
pictures: e2e ## Draw again the pictures made from others, in public/
