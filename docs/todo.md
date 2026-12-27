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

- A `make check` guard for `NOTICE.md`: fail when a path it lists no longer exists, or when a package the site ships isn't credited.
- A performance budget in CI: a first-load JavaScript size cap and a load-time target, with the numbers set from the first real build.
- In the Playwright tests ([testing.md](testing.md)): a keyboard-only test of every game action, and the contrast of each time-of-day palette.
- Enforce "no user-facing literal in a template" with a twig-cs-fixer or TwigStan rule.
- On the next Pest upgrade, check whether `--no-tia` now reaches the parallel workers. If it does, the Makefile can pass it in worktrees again instead of the `.git` guard in tests/Pest.php.
- turbocov's PCOV mode is documented as temporary, and Dependabot doesn't track the pin in the Dockerfile. When the mode goes, switch to `shipmonk/turbocov-phpunit` or to a Pest that detects the driver itself.

## Content

- Watch pentatrion/vite-bundle for its fix of the one Symfony 8.2 deprecation left (its cache warmer extends the moved AbstractPhpFileCacheWarmer), and update it then.

## Game layer

- Every behaviour and reaction comes with its Vitest test, written as a sequence on the `FakeMotor` (`ports/fake_motor.ts`), and its lines in both catalogues; `make check` fails otherwise.
- Move to TypeScript 7 once typescript-eslint supports it (it needs the JavaScript API that 7 no longer ships): `tsc` is pinned to 6.0 until then.
- The first version ([interactions.md](interactions.md), Scope), in this order: the CSS foundation, the physics, the behaviour engine and the monkey's Motor, Look and Voice and his first behaviours (idle smoking, the line reactions, the flinch, fleeing a bomb) the rebuild (hurried, lazy, wrecked) and the dock are done; the `boardGrab` line is missing.
- Before the director panel ships as an easter egg: its scenarios play through the `Game` API, so their bombs, tornadoes, throws and rebuilds reach the bus as the visitor's (origin `game`) and are counted. Only what its Raw tab fires carries `director`. In development they only reach the local database.
- The monkey's next moves, in this order, as each builds on the one before:
  1. One contact rule: only a violent shock breaks a piece, whatever brings it (a jump, a fall, a throw, super-monkey's flight). A normal jump, a landing or a grip only makes the piece give a little. Today a jump can free a piece and his flight never does.
  2. Hanging: he grips the edge of a piece and swings; a piece that comes loose takes him down with it.
  3. Climbing: he pulls himself up and goes from one piece to the next.
     The projected scene counts too: he jumps and climbs on what it shows (the roof, the car, the letterbox, the bins), and takes it for a way to his cigarette. A scene therefore says, as data, where he can stand and hold on. He is the only one it holds: pieces and bombs go through it. When the picture goes out, he falls.
  4. The cigarette by the new moves: he climbs, hangs and jumps from piece to piece to get it back. The 8 s rule of super-monkey has to be rethought with it, as "out of reach" is one height over the floor today: it becomes "no way there from the pieces still in place" for 8 s. Three failed climbs, the visitor moving the cigarette away each time, also end in super-monkey: a first value, one named constant, to adjust by playing. Taunting him brings it sooner: the cigarette waved about fast near him, for a while and not in one quick move, counts as a failed climb. Measure the hand's ordinary speeds first, so that a visitor who only carries it away doesn't set it off.
  5. The tornado: he flees it, holds on to a piece, lets go and is swept up, then lands dizzy.
- The director's tornado scenarios should report "the game is calm" instead of doing nothing.
- Rename the `reducedMotion` option of `PhysicsWorld`, `Blasts`, `Bombs` and `LostCigarette` to `calm` (a refactor of its own), then keep only the `[data-calm]` rule hiding the dock's Tornado button, so it matches what the world does.
- Device tiers, what is left: the downgrade during play when the frame rate collapses (the monkey says so), words instead of letters on the lite tier, and solo-only with multiplayer.
- The board's last counter, the visitors online (it shows a dash).
- Lifecycle: the bed after long inactivity (the loop already stops on a hidden tab and once the scene is still).
- WCAG 2.5.7: the dock already offers every tool and Rebuild as buttons, and Bomb and Tornado fire from the keyboard; what is missing is a way to move a piece without dragging it (the physics exposes `restore`, but nothing moves a piece elsewhere).
- The page's side of the physics (see [architecture.md](architecture.md), Decisions, "Hooks the page provides"): check on a real touch device that a long press on a piece, or on the monkey, neither selects text nor opens the callout.
- Measure the page again when a layout shift moves the pieces without changing the width (a late font, a loaded image): today only a new width does.

- The rebuild is missing what needs other work: the ghost outline of each piece's home, and his coming back when he is away (the tornado, hanging).
- The patience meter a held cigarette feeds.
- Jump and climb behaviours: measure whether a running hop that lands on a pinned piece exceeds the 9 px per step that frees it (and the 10 that counts as a hit).
- A walk that fails when he is blocked leaves the behaviour to decide (go round, jump, give up): the first behaviours decide.

## Multiplayer

- Load-test Mercure on the VPS with simulated sessions before relying on capacity numbers.
