# Testing

Three layers, each run by `make check` or CI: Pest for PHP, Vitest for the TypeScript, and mutation testing over both (see the Quality gates in `CLAUDE.md`). This page covers the fourth, the browser tests.

## Shared code of the TypeScript tests

Setup that two test files need lives in `tests/assets/`, in a file without `.test`, next to the tests of what it stands for:

- `game/dom.ts`: finding elements, their boxes, and the pointer (`press`, `move`, `lift`, `click`, and `take` or `drop` for a whole gesture).
- `game/game_fixture.ts`: the whole game on a small page (`play`), frame by frame, with what its bus said (`heard`). `game.test.ts` tests how it starts, resizes and stops; the `game_*.test.ts` next to it, one per part of the game, what the parts do together.
- `game/clock/pass.ts`: letting game time go by.
- `game/brain/brain_fixture.ts`: a Brain with behaviours made for the test (`behaviour`, `steps`, `saying`, `fire`).
- `game/physics/world_fixture.ts`: a page and its physics world, with the monkey or his cigarette when asked, and what the visitor or a move does to a piece (`loosen`, `lay`). `home_page.ts` gives the home page itself at three sizes, for what depends on its letters.
- `game/physics/ledges_fixture.ts` and `game/physics/roofs.ts`: a pinned piece by its left and its top, and a picture with three ways onto roofs, for the way finding; `sampled.ts` writes a move down as a few points. `game/projection/deep_scene.ts` is a scene made up for the ways up, whose metre is 100 px.
- `game/play/playing.ts`: the whole game on a page of a given size, in seeded games (`pages.ts` and `pages.json`: the home page's boxes as Chrome lays it out in seventeen windows, measured again when its composition changes).
- `game/motor/motor_fixture.ts`: the Motor driving the monkey in that world, frame by frame (`ask`, `carryOut`, `until`), and the scenes its moves start from (`carrying`, `lifting`, `throwing`).
- `game/activities/monkey/stage.ts`: the monkey's Brain with his real behaviours, on a `FakeMotor`.
- `game/activities/monkey/acting.ts`: the same without a Brain, for the steps a behaviour is made of: what the world says (`knowing`), what they act on (`acting`), and what they ask for, to the end (`play`) or one step at a time in a world that changes (`answering`).
- `game/activities/monkey/rebuild/playing.ts`: a whole number of the rebuild, played in a small world that follows: the pieces go from the floor to his hands and home, and he moves with them.
- `game/activities/monkey/search/searching.ts`: the search on that stage, brought to the step a test starts from (`fallen`, `looked`, `searching`, `held`).
- `game/director/hand_fixture.ts`: the director's hand: elements on the page (`place`), the browser's frames (`framesEvery`), what the window hears (`pointerLog`), and the clean-up (`cleanUpAfterEach`).
- `game/ports/behaviour_events.ts`: a behaviour of the monkey that starts or ends, as the bus tells it (`started`, `ended`).
- `game/projection/picture.ts`: a pen, and what it drew read back as dots, lines and surfaces, or as one short print (`printOf`).
- `game/hologram/fake_gl.ts`: a graphics context that writes down what it is asked, with the uniforms of the real shaders.
- `game/voice/bubble.ts` and `game/frame/fake_environment.ts`: the measured bubble, the browser's frames.

A helper has one job and hides only what no assertion depends on: a value a test expects is written in that test. One that a single file needs stays in that file.

## Shared code of the PHP tests

`tests/Helpers.php`, which Pest loads by itself: `database()` gives a test a database of its own, in memory or on a file, set up as the site's and with the tables the real migrations make (`emptyDatabase()` has none, `migrate()` runs them); `counters()` puts one behind the site's pages. The site's own database in the `test` environment is in memory and has no table: a page test that doesn't call `counters()` sees dashes.

## Dead code

- **TypeScript:** `make knip` (`config/tools/knip.ts`) fails on a file, an export or an npm package that nothing uses. A test counts as a use, and class members are not checked. To see what only the tests use: `make run SERVICE=node CMD="pnpm run knip --production"`, a list to read, not a gate: most of it is a function or a threshold with a test of its own.
- **PHP:** PHPStan's dead code detector fails on a method, a constant or an enum case that nothing uses, or that only a test uses. It doesn't see a service nobody injects, an unused translation or an unused setting.

## Copied code

`make clones` (jscpd, `config/tools/jscpd.json`) counts as a clone the same 50 tokens over at least 4 lines. An `@phpstan-import-type` line is left out: an import is not a copy. The sources (`assets/`, `src/`, `templates/`) allow none. The tests allow 0.8% of their lines, just above what they hold: lower the threshold (`clones:tests` in `package.json`) when they shrink, don't raise it. To list the clones of the tests: `make run SERVICE=node CMD="pnpm exec jscpd --config config/tools/jscpd.json tests"`.

## Complexity

ESLint allows a function of `assets/` a cyclomatic complexity of 15. In `motor/moves.ts` the switch, one case per request, counts as a single branch. For PHP, PHPStan limits the cognitive complexity, to 9 per function and 40 per class.

## End-to-end tests

`make e2e` starts the production image in a stack of its own (project `e2e-<folder>`), then runs Playwright against it from the official image `mcr.microsoft.com/playwright`. Nothing is installed on the Mac. The browser container joins the php container's network (`--network container:…`) and reaches the site on `https://localhost`, so the stack publishes no port (`config/tools/compose.e2e.yaml` resets them): it clashes with neither the dev stack nor another worktree, and the LAN can't reach it.

- The specs are in `tests/e2e/`, the config in `config/tools/playwright.config.ts`, the results in `.cache/playwright/`. `tests/e2e/pages.ts` lists the pages the app serves (`bin/console debug:router`): add a route there and both suites cover it.
- `legal.spec.ts` checks what the legal page says of the browser (no cookie, nothing stored, no other site asked), and that the page is reached, read and left without JavaScript.
- `contact.spec.ts` writes to the owner, mostly without JavaScript: with the keyboard alone, with a mistake, too quickly. The stack has a mail server that keeps what it is sent (`config/tools/compose.mailer.yaml`, the one of dev and of `make prod-test`). The site takes 5 messages an hour from an address, so a new test that sends one must leave room for the others.
- `accessibility.spec.ts` runs axe-core (`@axe-core/playwright`) on every page, with every rule on and no exclusion: the expected violations are `[]`.
- `layout.spec.ts` loads every page at 320 px. Nothing may overflow horizontally: the scene clips its overflow, so the test reads the scene's scroll width and the box of every element of the content, not only the document's width. And no word of the name, on the home page, may wrap between its letters.
- `low.spec.ts` holds a phone sideways, with a notch and without (the insets come from the DevTools protocol): no scroll, no text or tool cut, under a notch, on another or under the dock, each at least 44 px, and the floor and the monkey in sight. Then the device is turned both ways after a bomb: each time the page is whole, he stands on the new floor and the next bomb works. Turned over, it says where its notch is half a second later, and the page is whole again too.
- `board.spec.ts` opens two browsers: one drops a bomb, the other's number moves, and is still there after a reload, without a cookie. A visitor sees the number online rise when others come and fall when they leave. With a server made 2 s slow, the visitor's own number moves within 200 ms of the blast, once. It also checks that the policy refuses nothing the page asks for, that the four figures show on the power line as the hologram comes and when the electricity box is pressed, that a count another visitor moves shows alone, that the swallows say how many visitors there are when pointed at or focused, and one more when another comes, and that a page without the hologram shows none and says them all. With ten visitors and totals of six digits, nothing on the power line is behind or over anything else, at fourteen sizes.
- `hologram.spec.ts` checks that the hologram comes and then draws nothing more, that it leaves and comes back with its graphics context, and that a browser without WebGL2 has the page without it. A letter passes in front of the electricity box and is grabbed there.
- The tests' browser draws without a graphics card. Whether the game counts it as a weak device, which has no hologram, depends on the machine and its load: a page has it most of the time. A test that needs it calls `onStrongDevice()` (`tests/e2e/pages.ts`) first: the page's frames then come from a timer. Drawn that way on a busy machine, it can hold the page for more than 5 s, which is all an `expect` waits: a test that measures time or waits on the game, and doesn't look at it, calls `withoutPictures()`.
- `contrast.spec.ts` checks the text that sits right on the home page's sky, with the hologram behind it, by night, dusk and day, at six sizes, two of them low: it reads the pixels behind each text and compares them with its colour (WCAG AA, the 1% worst left out). axe can't judge text over a picture. The browser's clock is set half an hour into the next such sky, so each is reached the way a visitor's page reaches it.
- `touch.spec.ts` plays real fingers through the browser's own input (the DevTools protocol), which decides what scrolls, zooms or clicks: a finger takes a letter, a link or the monkey while the page stays, a drag beside the pieces scrolls, and from anywhere with a bomb or a tornado in hand, a tap follows a link, half a second on one takes it, a tap places the tool even when the page is refused its click, as on an iPhone, a finger that rests places it too and selects nothing, two fingers zoom, and there is always room to start a scroll. It proves Chromium only: Playwright's WebKit is not iOS Safari.
- `cigarette.spec.ts` presses with a mouse on the cigarette he has: taken from him on a wide page, he is on a narrow one. The stylesheet decides it, and only a browser knows what the pointer meets.
- `reduced.spec.ts` asks for less motion, breaks the whole page and changes the window's size: each piece is then taken where it is drawn. Only a browser starts a transition, and the game measures the pieces right after it puts them back.
- `screen.spec.ts` checks, on every page, the rule that keeps a page from being dragged past its ends, by its computed value only, as Chromium never moves such a page; and that the home page is no higher than the owner's phone (430 by 714 px). `errors.spec.ts` checks the same height of the error pages.
- `errors.spec.ts` covers the error pages, copied out of the image to `.cache/errors/` and shown in place of the 404's: axe, the policy, words that are never cut nor on top of each other from 320 px to 2560 px, on a low window and at 200 % zoom, their contrast measured on the drawing, the keyboard, and motion that is slow, and off under reduced motion.
- The image's version is `PLAYWRIGHT_VERSION` in the Makefile, and must be `@playwright/test`'s in `package.json`: `make e2e` stops with a message when they differ. Dependabot bumps only `package.json`, so its PR to `@playwright/test` fails the `e2e` job until a commit on that PR sets `PLAYWRIGHT_VERSION` to the same version.
- The specs open pages with `open()` (`tests/e2e/pages.ts`), which waits for the dock on a page that has one: it stays hidden until the game has started, and axe skips hidden elements.
- `make e2e IMAGE=… PROD_BUILD=--no-build` tests an image already built, as CI does.

**A change runs the specs it touches locally; CI runs them all before the deploy.** `make e2e` alone runs everything, and these variables narrow it:

| Variable  | Runs                                            | Example                                      |
| --------- | ----------------------------------------------- | -------------------------------------------- |
| `SPEC`    | the spec files whose path matches this regex    | `make e2e SPEC=touch`, `SPEC='touch\|board'` |
| `TITLE`   | the tests whose title matches this regex        | `TITLE='scrolls a long page'`                |
| `REPEAT`  | each of them this many times                    | `REPEAT=20`                                  |
| `WORKERS` | on this many workers, instead of half the cores | `WORKERS=1`                                  |
| `SHARD`   | one part of the whole, as `index/count` from 1  | `SHARD=2/3`                                  |

A filter that matches nothing fails. Given after `make e2e`, a value goes through make first, which expands its `$`: a regex that ends with one goes before the command, as in `TITLE='and stays$' make e2e`. Every repeat shares the stack's server, so `REPEAT` can't run everything: the tests of `board.spec.ts` that count bombs need `WORKERS=1`, and a test that sends a message can only run while the site's limit of 5 an hour allows it.

In CI the `e2e` job runs on every push and pull request, in parallel with `tests` and `image`, in three shards, and `deploy` waits for all of them. The steps are in `.github/actions/e2e`. To run what one shard ran: `PWTEST_SHARD_WEIGHTS=1:2:3 make e2e SHARD=2/3`, with the weights of `ci.yaml`.

**To repeat a test on the CI**, where a failure at random may show when it doesn't on the Mac, start the `Repeat end-to-end tests` workflow on the branch to test, from the Actions tab or with `gh workflow run e2e-repeat.yaml --ref <branch> -f spec=hologram -f title='a loose letter' -f repeat=50`. It takes `SPEC`, `TITLE`, `REPEAT` (30 by default) and `WORKERS`, runs nothing else and deploys nothing, and keeps the traces of the failures as an artifact.

## What is left

The keyboard-only test of every game action and the performance budget are in [todo.md](todo.md).

## Decisions

- **Against the production image, not the dev stack.** The tests see the built assets and the real headers, and they don't need the ports 80 and 443, which the main checkout's dev stack holds. Cost: a build of the image, which CI takes from the cache the `image` job fills.
- **Only the touched specs locally.** The whole run takes minutes, and CI runs it anyway before it can deploy.
- **Not in `make check`.** It needs the production image and the Playwright image (about 2 GB), like `make prod-test`, which `check` doesn't run either. The pre-commit hook stays fast; CI is the gate.
- **A separate CI job, required by `deploy`.** An accessibility regression is a reason not to ship, like a failing test. A separate job runs in parallel with the others, so it adds nothing to the deploy unless it is the slowest, and the pull of the Playwright image never delays the push of the production image. On failure the job uploads `.cache/playwright` (traces) as an artifact.
- **Three shards of whole spec files, not `fullyParallel`.** The tests of a shard share one server and its counters: run at once, the two tests of `board.spec.ts` that count bombs would see each other's. Each shard has its own stack, so shards don't share anything. Playwright cuts the files, in alphabetical order, by number of tests, which says little about their time (the 43 of `errors.spec.ts` are quick, the 12 of `contrast.spec.ts` slow): equal cuts put 270 s of the 447 s of tests in the first shard, `1:2:3` gives 124, 151 and 172 s. Check the balance when a shard's time drifts.
- **A workflow of its own to repeat tests,** not an input of `ci.yaml`: a manual run of `ci.yaml` redoes the mutation testing of all the code, and every other job would have to skip itself. Both run the same composite action, so a repeated test meets the image and the runner the deploy gates on.
- **No retries.** A test that fails at random blocks the deploy until it is fixed: repeating it is how it is reproduced.
- **Two workers a shard,** Playwright's default on the runner's four cores. The browser draws without a graphics card next to the site, and several tests depend on timing: more workers would trade time for failures at random.
- **A network namespace shared with the site, not published ports.** No port to choose or to expose, and the certificate Caddy issues for `localhost` matches.
- **Chromium only.** The tests check markup and layout, which don't differ by engine; a second browser would double the time for no new signal. Revisit when a test depends on rendering or input.
- **No rule exclusion for axe.** A violation is fixed or listed in [todo.md](todo.md) as blocked, and the test stays red until then.
- **knip gates what nothing uses, not what only the tests use.** Its production mode lists about twenty exports, each a function or a threshold with a test of its own: a gate would need an exemption for every one.
- **A clone is 50 tokens long.** At 30, the sources show 15, most of them the same few lines of a type or a loop that only look alike, and merging them would tie unrelated files together.
- **The nearest test first** (`config/tools/nearest-first.ts`). A mutant's tests run one file after another and stop at the first failure, so the mirrored test, then those of its folder, go before the others. The test files are isolated, so the order doesn't change the verdict. It reads the mutated file in Vitest's `related`, which Stryker sets: without it the order is Vitest's, slower and as right. 1,783 mutants went from 11 minutes to 6.
- **A mutant gets 60 s more than its tests take, not 5** (`timeoutMS`, and Vitest's own timeouts out of the way under Stryker). Both count a test that runs out of time as a kill, and on a busy machine the slow tests of a survivor do. At 5 s, one survivor of those 1,783 mutants passed for killed, and 5 of 167 with tests taken out on purpose; at 60 s, none. It costs seconds, as Stryker ends most endless loops by counting their turns. A machine so busy that a run takes a minute more could still hide one.
- **Rejected: a first pass without the type checker,** then the strict config on what it left. It took 309 s against 373, for a script and a second start of Stryker on every small commit. And `isolate: false`, which lets a test fail on what another file left behind, and nothing would tell that kill from a real one.
- **A full mutation run is not done twice on the same state** (`config/tools/mutation-stamp.sh`). When `make mutate` passes, it leaves a stamp in git's common directory, and the push of that state takes it and says so. The stamp's name is a hash of the whole tree, the commit of `origin/main`, the exact commands with their list of files, the layers of the two tool images (their base images have moving tags) and the ignored files Symfony reads. A tree with a change of its own leaves none, nor does a commit's run on its lines only. The ten latest are kept. What it doesn't see: a file changed and put back during the run, and `vendor/` or `node_modules/` edited by hand, which only stand for their lockfiles. Rejected: a narrower key, without the pages of `docs/` for example. Some tests read them, a list of which would have to be enforced, and a push that only adds documentation after a full run is rare.
- **A mutation run takes at most 40 TypeScript files at a time** (`MUTATED_AT_ONCE` in the Makefile, `config/tools/in-batches.sh`). Stryker sends all its mutants, each with the list of its tests, to its type checker in one message: a push of 78 files and 7,096 mutants killed the process there, while one of 72 files got past it. A batch starts Stryker anew, about a minute. CI splits the whole code in six shards, so it stays under.
- **One mutation run at a time on the machine** (`config/tools/heavy-run.sh`). Each takes every core, so two at once finish later than one after the other, and more tests run out of time. `lockf`, which macOS has, locks a file of git's common directory, the same for every worktree; a run that waits says which one it waits for, and since when that one runs. The lock is on a descriptor that every process of the run inherits, so the system frees it with the last of them, killed or not, and there is never one to remove by hand. A container is not one of them: if its docker client is killed, it may go on without the lock. PHP and TypeScript take it in turn, and only when they have something to mutate. The quick checks don't take it. CI and Linux have no lock: a job there is alone.
- **The quick checks run four at a time** (`QUICK_CHECKS` in the Makefile, `JOBS` to change it): 27 s instead of 86 on twelve cores, where six at a time took 33. One that passes is a line with its time; one that fails prints its whole output in one piece, after its name, and no other starts. Every log stays in `.make/checks/` until the next run. The images, the packages and the network of the tool containers are made before, once, and mutation testing starts after, alone. Rejected: `make -j` on the targets themselves, whose outputs mix, as macOS has Make 3.81, without `-O`.
- **The way finding is tested on made-up pages and scenes,** where each limit is a number to read in the test. The composition of the page will change, and must not break these tests. Only `game/play/` plays on measured pages: the cigarette laid on every piece at nine sizes, him put down on any edge, the ways offered at every size, his hands on a roof's edge, and the window that takes another size as he climbs, in full, lite and reduced motion. It takes some 15 s of processor time, 2 s more of `make test`.
- **Mutation testing leaves `game/play/` out** (`vitest.config.ts`). A seeded game goes through nearly all of the game's code, so nearly every mutant would replay the 15 s of them, to be caught by a test that doesn't say what broke. The tests of each module catch every mutant on their own.
- **A test has 120 s, not Vitest's 5** (`vitest.config.ts`). A long game plays a game per piece, and a climb goes to every place of the page: alone they take 1 to 5 s, but up to 32 s on a CI runner, and with three runs of the tests at once on the machine some passed 5 s now and then. One limit for all, since the first test to pass 5 s next is the one nobody marked as long.
- **A move that the owner has settled is a snapshot** ("as it is settled"), beside the tests of what it must respect: a change to its curve is seen, and shown to him, before it is accepted.
- **No CRAP score or coverage threshold.** CRAP is complexity² × (1 - coverage)³ + complexity. Mutation testing already fails on code no test reaches, so the score comes down to the complexity, which a lint rule reports at once.
