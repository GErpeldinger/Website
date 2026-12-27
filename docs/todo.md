# To do

Committed work only, in the order to do it: the first section comes first, and this is the only place that holds the order. Add what comes up, delete what is done. Undecided ideas live in [ideas.md](ideas.md), and how each behaviour plays in [interactions.md](interactions.md).

Sizes: **S**, a few files on known ground; **M**, a new behaviour or module on what exists; **L**, new ground for the engine, in several commits.

## Version 1: open the site

It ends with the site open to everyone. Everything below this section comes after.

### Being finished

- The page's background: the sky of the moment and its contrast tested, the projected house, the live counters in its light, the drone still, a flicker when a bomb blows, opaque window frames, a sturdier probe of the device.
- One contact rule: only a violent shock breaks a piece, whatever brings it (a jump, a fall, a throw, super-monkey's flight). A jump, a landing or a grip only makes it give a little.
- The monkey never stays stuck among the letters, however he got there (thrown, dropped by the hand, walled in by the piece he puts back), and never blocks the rebuild: a small fix. The real work is in "He hangs and climbs". **S**

### Missing

- Error pages with the monkey, in French and English, each error with its own gag: the wrong address, the broken site, the site under repair. The owner picks the design from mockups. Today Symfony's fallback shows as bare text, in English only: the CSP blocks its inline `<style>`. The pages for a broken or stopped site must work without PHP or scripts. **M**
- A legal page in both languages, linked from the home page: the host's name, address and telephone, who publishes the site or that he stays anonymous, and what is kept (the visitor's address in the access log, and for how long; the anonymous counters). The text comes from the owner. **S**
- A check on real devices, an iPhone and an Android phone, and in Safari and Firefox: the browser tests only run Chromium. A long press on a piece or on the monkey neither selects text nor opens the callout ([architecture.md](architecture.md), Decisions, "Hooks the page provides"), a swipe still scrolls, the hologram shows and stays smooth, and what the first screen holds. By the owner. **S**, plus what it finds.
- A favicon, a `robots.txt`, a description and a picture for a shared link: today a link to the site shows its title alone. **S**

### Opening

1. Go back to an older version once, for practice, while the site is closed: CI only deploys the head of `main`, and [deploy.md](deploy.md) doesn't say how to do it by hand.
2. Copy the database out of the `counts` volume, then set the counters to zero (`DELETE FROM counter`). A page left open keeps its old numbers until it is reloaded.
3. Take `SITE_ALLOWLIST` out of `deploy.env` and run the last deploy job again.
4. From another network: `/`, `/fr/`, `/en/`, an address that doesn't exist, a bomb that counts.
5. The first day, watch the container's health, the errors in its log, the memory, the number of open streams and the counters. Nothing warns when the site is down.
6. If it goes wrong: put `SITE_ALLOWLIST` back and run the job again, or go back to the older version (step 1).

## He hangs and climbs

First, as the most visible gap of version 1 is how he moves among the pieces, and the cigarette, the hologram and the tornado all need it.

- He reads the pieces around him: where he fits, what he can stand on or hold, the way out. No more ending up stuck among the letters, or cornered on top of the name by the greeting. Hanging and climbing are written on it. **L**
- Hanging: he grips the edge of a piece and swings; a piece that comes loose takes him down with it. Dragged past a piece by the visitor, he grabs it; let go, he climbs on it and perches. **M**
- Climbing: he pulls himself up, goes from one piece to the next, and climbs down. **M**

## The drone can be caught and broken

Beside the section above if need be: they only share `physics/world.ts`, `game.ts` and the events. It comes before anything that needs the picture to go out.

- The visitor grabs it, throws it, bombs it. The picture follows it, shears, goes out when it falls, and comes back with a sweep. The content's shadows swing with it. **L**
- The monkey puts it back near the end of the rebuild. While it is up, it projects a ghost outline of each piece's home. **M**
- It panics at a bomb and is pulled in by a tornado. **S**

## The cigarette becomes a climb

It joins the two sections above.

- He jumps and climbs on what the hologram shows (the roof, the car, the letterbox, the bins). A scene says, as data, where he can stand and hold on. He is the only one it holds: pieces and bombs go through it. When the picture goes out, he falls. **M**
- He climbs, hangs and jumps from piece to piece to get his cigarette back, by the hologram too. **L**
- When he turns super-monkey: "out of reach" is one height over the floor today; it becomes "no way there from the pieces still in place", for 8 s. Three failed climbs, the visitor moving the cigarette away each time, also do it: a first value, one named constant, to adjust by playing. **M**
- Taunting him brings it sooner: the cigarette waved about fast near him, for a while and not in one quick move, counts as a failed climb. Measure the hand's ordinary speeds first, so that a visitor who only carries it away doesn't set it off. **S**

## The tornado takes him

It only needs hanging, so it can move up.

- He flees it, holds on to a piece, lets go and is swept up, then lands dizzy. Rebuild pressed while he is away brings him back. **M**
- The director's tornado scenarios report "the game is calm" instead of doing nothing. **S**

## Everyone can find and use the game

After the drone, which changes what there is to explain.

- A way to move a piece without dragging it (WCAG 2.5.7): the physics exposes `restore`, but nothing moves a piece elsewhere. **M**
- A keyboard-only browser test of every game action ([testing.md](testing.md)). It needs the item above. **S**
- The first-visit tutorial. **M**

## He has a life and a temper

Last of the monkey's: it uses the drone, the house and the car.

- Idle life ([interactions.md](interactions.md), Idle life): his chores on the content, polishing his sunglasses, watching the cursor. **M**
- Bedtime: after a long quiet he walks into the background, into the house, and sleeps. The loop already stops once the scene is still. **M**
- Parts of a scene that move or light up by themselves: the car, a door, a window. The picture is drawn as one block today. **M**
- Patience, one meter that annoyances fill, a cigarette kept from him included. **M**
- Fed up, he leaves in the car, comes back to peek, and Rebuild brings him back. **M**
- Rage and its beam, then the drone's beam-up. **L**
- The director panel as an easter egg, behind a hatch on the drone. First, everything it fires has to carry the origin `director`, so that the shared counters leave it out: its scenarios play through the `Game` API, and only its Raw tab carries it today. **M**

## Beside the rest, at any time

Each touches few files the sections above need.

- The visitors online, the board's fifth counter (`src/`, `assets/board/`, the Caddyfile). The most useful one right after the opening. **M**
- The airliners, then the fighter jets: the sky only, but for the jets' tremor. **S**, **M**
- The birds. They land on the content and on the drone, so after the drone. **L**
- Naïa, a second actor with a Brain and an art of her own. **L**

## Engineering

- Between version 1 and hanging, as it touches the same classes: rename the `reducedMotion` option of `PhysicsWorld`, `Tornado` and `Blasts`, which are given the game's `calm`, to `calm`, then keep only the `[data-calm]` rule hiding the dock's Tornado button, so it matches what the world does. **S**
- Device tiers: the downgrade during play when the frame rate collapses (the monkey says so), then words instead of letters on the lite tier. First after the opening if the real devices struggle. **M**
- Measure the page again when a layout shift moves the pieces without changing the width (a late font, a loaded image): today only a new width does. **S**
- A performance budget in CI: a first-load JavaScript size cap and a load-time target, with the numbers of version 1. **S**
- Guard the CSP against markup TypeScript injects: a Vitest test that the inlined SVG sources (`?raw`) hold no `style=` or `<style`, and an ESLint rule against `setAttribute('style', …)` and `cssText`. **S**
- A `make check` guard for `NOTICE.md`: fail when a path it lists no longer exists, or when a package the site ships isn't credited. **S**
- Enforce "no user-facing literal in a template" with a twig-cs-fixer or TwigStan rule. **S**

## Server

- Remove the `claude` user and its sudo rule from the VPS: the deploy user it waited for exists. **S**
- Read the compose files from the pulled image instead of the SSH caller, so the deploy key stops being root-equivalent. **M**
- Preserve IPv6 client addresses (`enable_ipv6` on the Compose network), then publish the ports on `::` too (`compose.yaml`, `make ports-test`) and an AAAA record. `deploy.sh`'s network check then has to cover the IPv6 default binding too, and run after Compose recreates the changed network. **M**
- Before anything sends as `contact@erpeldinger.fr` (a contact form, Gmail's "send as"): add that sender to SPF and set up DKIM. The DNS zone says the domain sends no mail (SPF `-all`, DMARC `p=reject`), and `contact@` only receives, through OVH's redirect. **S**

## Waiting for someone else's release

- TypeScript 7, once typescript-eslint supports it (it needs the JavaScript API that 7 no longer ships): `tsc` is pinned to 6.0 until then.
- pentatrion/vite-bundle: its fix of the one Symfony 8.2 deprecation left (its cache warmer extends the moved AbstractPhpFileCacheWarmer).
- Pest: check at its next upgrade whether `--no-tia` reaches the parallel workers. If it does, the Makefile can pass it in worktrees again instead of the `.git` guard in tests/Pest.php.
- turbocov: its PCOV mode is documented as temporary, and Dependabot doesn't track the pin in the Dockerfile. When the mode goes, switch to `shipmonk/turbocov-phpunit` or to a Pest that detects the driver itself.
