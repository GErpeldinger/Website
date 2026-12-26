# To do

Committed work only. Add what comes up, delete what is done. Undecided ideas live in [ideas.md](ideas.md).

## Going live

- Read the compose files from the pulled image instead of the SSH caller, so the deploy key stops being root-equivalent.
- Preserve IPv6 client addresses (`enable_ipv6` on the Compose network), then publish the ports on `::` too (`compose.yaml`, `make ports-test`) and an AAAA record. `deploy.sh`'s network check then has to cover the IPv6 default binding too, and run after Compose recreates the changed network.
- Custom error templates (`templates/bundles/TwigBundle/Exception/`) in French and English that use the built stylesheet: Symfony's fallback page has an inline `<style>` the CSP blocks, and it is English only.
- Guard the CSP against markup TypeScript injects: a Vitest test that the inlined SVG sources (`?raw`) hold no `style=` or `<style`, and an ESLint rule against `setAttribute('style', …)` and `cssText`.
- Remove the `claude` user and its sudo rule from the VPS once the deploy user exists.
- The DNS zone says the domain sends no mail (SPF `-all`, DMARC `p=reject`); `contact@` only receives, through OVH's redirect. Before anything sends as `contact@erpeldinger.fr` (a contact form, Gmail's "send as"), add that sender to SPF and set up DKIM.

## Foundations

- A `make check` guard for `NOTICE.md`: fail when a tracked image or a file under `design/` is missing from its list of illustrations, or when a listed path no longer exists.
- A performance budget in CI: a first-load JavaScript size cap and a load-time target, with the numbers set from the first real build.
- In the Playwright tests ([testing.md](testing.md)): a keyboard-only test of every game action, and the contrast of each time-of-day palette.
- Enforce "no user-facing literal in a template" with a twig-cs-fixer or TwigStan rule.
- On the next Pest upgrade, check whether `--no-tia` now reaches the parallel workers. If it does, the Makefile can pass it in worktrees again instead of the `.git` guard in tests/Pest.php.
- turbocov's PCOV mode is documented as temporary, and Dependabot doesn't track the pin in the Dockerfile. When the mode goes, switch to `shipmonk/turbocov-phpunit` or to a Pest that detects the driver itself.

## Content

- Launch blocker, with the allowlist removal: replace the photo and intro placeholders on the home page (`home.photo`, `home.intro` in both catalogues) with the real portrait and text, so the owner notes never ship publicly.
- Wire the board's counters to the live values (the live board item below); they render an em dash until then, which has no accessible value. When the board lands, give each counter a spoken value: the dash `aria-hidden` plus visually hidden text, with the `u-visually-hidden` utility.
- Watch pentatrion/vite-bundle for its fix of the one Symfony 8.2 deprecation left (its cache warmer extends the moved AbstractPhpFileCacheWarmer), and update it then.

## Game layer

- Every behaviour and reaction comes with its Vitest test, written as a sequence on the `FakeMotor` (`ports/fake_motor.ts`), and its lines in both catalogues; `make check` fails otherwise.
- Move to TypeScript 7 once typescript-eslint supports it (it needs the JavaScript API that 7 no longer ships): `tsc` is pinned to 6.0 until then.
- The first version ([interactions.md](interactions.md), Scope), in this order: the CSS foundation, the physics, the behaviour engine and the monkey's Motor, Look and Voice and his first behaviours (idle smoking, the line reactions, the flinch, fleeing a bomb) the rebuild (hurried, lazy, wrecked) and the dock are done; the `boardGrab` line waits for the board.
- Counters and the network must ignore events whose origin is `director` (the bus passes it to listeners), when the live board lands.
- Then port the prototype's other behaviours to the activity system described in [architecture.md](architecture.md): super-monkey (the cigarette arc's end), hanging and climbing.
- The director's tornado scenarios should report "the game is calm" instead of doing nothing.
- Rename the `reducedMotion` option of `PhysicsWorld`, `Blasts`, `Bombs` and `LostCigarette` to `calm` (a refactor of its own), then keep only the `[data-calm]` rule hiding the dock's Tornado button, so it matches what the world does.
- Device tiers, what is left: the downgrade during play when the frame rate collapses (the monkey says so), words instead of letters on the lite tier, and solo-only with multiplayer.
- The live board: site-wide action counters in SQLite on a volume, pushed to the page through FrankenPHP's Mercure hub, which the trimmed template doesn't configure yet (the `mercure` directive in the Caddyfile, its JWT keys in deploy.env, a volume in compose.prod.yaml). Nothing personal is stored.
- Lifecycle: the bed after long inactivity (the loop already stops on a hidden tab and once the scene is still).
- WCAG 2.5.7: the dock already offers every tool and Rebuild as buttons, and Bomb and Tornado fire from the keyboard; what is missing is a way to move a piece without dragging it (the physics exposes `restore`, but nothing moves a piece elsewhere).
- The page's side of the physics (see [architecture.md](architecture.md), Decisions, "Hooks the page provides"): check on a real touch device that a long press on a piece, or on the monkey, neither selects text nor opens the callout.
- Measure the page again when a layout shift moves the pieces without changing the width (a late font, a loaded image): today only a new width does.

- The rebuild as a show ([rebuild.md](rebuild.md)), in this order, each step shipping alone: today's defects (a grabbed piece is abandoned, "Done" said while one is held, tilted pieces snap upright, his arms drop when he talks while carrying); `send` with the stomp, the frisbees and the push in zero gravity; landings and the finale; armfuls; the kick, the photo's roll and the board's struggle; the programme (bags, styles, lines by cause); catching, the held last piece and the second press; mishaps and rare numbers.
- The rebuild is missing what needs other work: the ghost outline of each piece's home, his coming back when he is away (the tornado, hanging), and the proud mood at the end (a timed mood on the body would hold it and drop a second press).
- The patience meter a held cigarette feeds.
- Jump and climb behaviours: measure whether a running hop that lands on a pinned piece exceeds the 9 px per step that frees it (and the 10 that counts as a hit).
- The tornado does not take the monkey yet, and he does not flee it: add both with the tornado's behaviour.
- A walk that fails when he is blocked leaves the behaviour to decide (go round, jump, give up): the first behaviours decide.

## Multiplayer

- Load-test Mercure on the VPS with simulated sessions before relying on capacity numbers.
