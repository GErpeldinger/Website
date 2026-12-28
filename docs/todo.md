# To do

Committed work only, in the order to do it: the first section comes first, and this is the only place that holds the order. Add what comes up, delete what is done. Undecided ideas live in [ideas.md](ideas.md), and how each behaviour plays in [interactions.md](interactions.md).

Sizes: **S**, a few files on known ground; **M**, a new behaviour or module on what exists; **L**, new ground for the engine, in several commits.

## Version 1: open since 2026-12-28

What is left around it. Everything below this section is new.

- A check on an Android phone: the browser tests only run Chromium on a computer. An iPhone (Brave), and Safari and Firefox on a Mac, were found good on 2026-12-28. A finger that rests on a piece or on the monkey neither selects text nor opens the callout ([architecture.md](architecture.md), Decisions, "Hooks the page provides"), a finger throws a piece, the monkey or the cigarette he dropped, and the page stays, a swipe beside the pieces still scrolls, a tap or a long press with the bomb or the tornado in hand places it and selects no text, also just beside a link or a dock button, two quick taps place two and don't zoom, the page loads in place and doesn't move when it fits the screen, two fingers zoom, then move the zoomed page even from a piece, the hologram shows and stays smooth, and what the first screen holds. By the owner. **S**, plus what it finds.
- Phones and tablets held sideways. The game runs there, but a phone's screen is 340 to 430 px high: at 844 by 390 the page is 751 px long, so the floor, the monkey and most of the house are under the fold. A layout for a wide, low screen, where the first screen holds the name, the links, the floor and the monkey, with the dock out of their way (to the side, for one); then a tablet's both ways, and what turning the device does to a game under way. Show the layout to the owner before building it. **M**
- Watch the container's health, the errors in its log, the memory, the number of open streams and the counters, by hand for now: nothing warns when the site is down (Server, below). If it goes wrong, put `SITE_ALLOWLIST` back in `deploy.env` and run the last deploy job again, or go back to the older version ([deploy.md](deploy.md), Going back to an older version).
- The picture of a shared link in an app that crops it to a square: Teams keeps its middle and cuts the name on the left (seen on 2026-12-28; the title and the text are right). **S**
- Another layout of the live board on a short phone, before a counter reaches 100,000: its one row holds five digits at 320 px (`blocks/board.css`). **S**

## He hangs and climbs

How he moves among the pieces is the most visible gap of version 1, and the cigarette, the hologram and the tornado all need it.

- He reads the pieces around him: what he can stand on or hold, and the way there. Where he fits and whether he can walk out is known (`physics/footing.ts`), and where he can't he drops to the floor in front of the page (`stepInFront`), having no way down by hand. Hanging and climbing are written on it. **L**
- Hanging: he grips the edge of a piece and swings; a piece that comes loose takes him down with it. The contact rule (`physics/shock.ts`) says which. Dragged past a piece by the visitor, he grabs it; let go, he climbs on it and perches. A working default, to look at again once built: when the visitor takes the piece he hangs from, he goes with it, and a hard pull shakes him off; when gravity goes, he lets go and floats; the projected board is no hold and no place to stand. **M**
- Climbing: he pulls himself up, goes from one piece to the next, and climbs down. **M**

## The drone can be caught and broken

Beside the section above if need be: they only share `physics/world.ts`, `game.ts` and the events. It comes before anything that needs the picture to go out.

- The visitor grabs it, throws it, bombs it. The picture follows it, shears, goes out when it falls, and comes back with a sweep. The content's shadows swing with it. A working default, to look at again once built: off its place, it is an ordinary loose body, which strikes pinned pieces by the contact rule, collides with the loose ones, is stopped by the pinned ones, stays within the page and floats in zero gravity; a violent throw knocks it out of its place, and the monkey flinches when it falls on him. **L**
- The monkey puts it back near the end of the rebuild. While it is up, it projects a ghost outline of each piece's home. **M**
- It panics at a bomb and is pulled in by a tornado. **S**

## The cigarette becomes a climb

It joins the two sections above.

- He jumps and climbs on what the hologram shows (the roof, the car, the letterbox, the bins). A scene says, as data, where he can stand and hold on, as it says where he can sit (`rest`, [hologram.md](hologram.md)). He is the only one it holds: pieces and bombs go through it. When the picture goes out, he falls. **M**
- He climbs, hangs and jumps from piece to piece to get his cigarette back, by the hologram too. **L**
- When he turns super-monkey: "out of reach" is one height over the floor today, or his arm's for one that lies on a piece; it becomes "no way there from the pieces still in place", for 8 s. Three failed climbs, the visitor moving the cigarette away each time, also do it: a first value, one named constant, to adjust by playing. **M**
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
- Bedtime: after a long quiet he walks into the background, as he does to the armchair, into the house, and sleeps. The loop already stops once the scene is still. **M**
- Parts of a scene that move or light up by themselves: the car, a door, a window. The picture is drawn as one block today. **M**
- Patience, one meter that annoyances fill, a cigarette kept from him included. **M**
- Fed up, he leaves in the car, comes back to peek, and Rebuild brings him back. **M**
- Rage and its beam, then the drone's beam-up. **L**
- The director panel as an easter egg, behind a hatch on the drone. First, everything it fires has to carry the origin `director`, so that the shared counters leave it out: its scenarios play through the `Game` API, and only its Raw tab carries it today. **M**

## Beside the rest, at any time

Each touches few files the sections above need.

- The airliners, then the fighter jets: the sky only, but for the jets' tremor. **S**, **M**
- The birds. They land on the content and on the drone, so after the drone. **L**
- Naïa, a second actor with a Brain and an art of her own. **L**

## Engineering

- Device tiers: the downgrade during play when the frame rate collapses (the monkey says so), then words instead of letters on the lite tier. First after the opening if the real devices struggle. **M**
- Measure the page again when a layout shift moves the pieces without changing the width (a late font, a loaded image): today only a new width does. **S**
- A performance budget in CI: a first-load JavaScript size cap and a load-time target, with the numbers of version 1. **S**
- Guard the CSP against markup TypeScript injects: a Vitest test that the inlined SVG sources (`?raw`) hold no `style=` or `<style`, and an ESLint rule against `setAttribute('style', …)` and `cssText`. **S**
- A `make check` guard for `NOTICE.md`: fail when a path it lists no longer exists, or when a package the site ships isn't credited. **S**
- Enforce "no user-facing literal in a template" with a twig-cs-fixer or TwigStan rule. **S**

## Server

- Grafana on the server for its logs, after the opening. **M**
  - Check each log before it is sent: which lines are useful (access, PHP errors, Caddy, the hub), and which hold personal data. What a visitor types never leaves in a log.
  - Set how long each one is kept, 5 days wanted, with a size limit so that a busy day can't fill the disk. Today only a new version erases them, and nothing bounds them.
  - A few simple dashboards: visits and pages, errors by status, response times, the game's counters, the server's memory and disk.
  - Each container with a memory limit, so that it never takes the site's share of the 2 GB: measure what is free first. Grafana isn't public: reached through an SSH tunnel, with no port opened.
  - The legal page then says how long the log is kept.
- Before the database holds more than the counters: an SQLite without the WAL-reset bug, 3.51.3 or a Debian backport ([architecture.md](architecture.md), "The database is in WAL mode"). **S**
- Remove the `claude` user and its sudo rule from the VPS: the deploy user it waited for exists. **S**
- Read the compose files from the pulled image instead of the SSH caller, so the deploy key stops being root-equivalent. **M**
- Preserve IPv6 client addresses (`enable_ipv6` on the Compose network), then publish the ports on `::` too (`compose.yaml`, `make ports-test`) and an AAAA record. `deploy.sh`'s network check then has to cover the IPv6 default binding too, and run after Compose recreates the changed network. **M**

## Waiting for someone else's release

- TypeScript 7, once typescript-eslint supports it (it needs the JavaScript API that 7 no longer ships): `tsc` is pinned to 6.0 until then.
- pentatrion/vite-bundle: its fix of the one Symfony 8.2 deprecation left (its cache warmer extends the moved AbstractPhpFileCacheWarmer).
- Pest: check at its next upgrade whether `--no-tia` reaches the parallel workers. If it does, the Makefile can pass it in worktrees again instead of the `.git` guard in tests/Pest.php.
- turbocov: its PCOV mode is documented as temporary, and Dependabot doesn't track the pin in the Dockerfile. When the mode goes, switch to `shipmonk/turbocov-phpunit` or to a Pest that detects the driver itself.
