# To do

Committed work only, in the order to do it: the first section comes first, and this is the only place that holds the order. Add what comes up, delete what is done. Undecided ideas live in [ideas.md](ideas.md), and how each behaviour plays in [interactions.md](interactions.md).

Sizes: **S**, a few files on known ground; **M**, a new behaviour or module on what exists; **L**, new ground for the engine, in several commits.

## Version 1: open since 2026-12-28

What is left around it. Everything below this section is new.

- A check on an Android phone: the browser tests only run Chromium on a computer. An iPhone (Brave), and Safari and Firefox on a Mac, were found good on 2026-12-28. A finger that rests on a piece or on the monkey neither selects text nor opens the callout ([architecture.md](architecture.md), Decisions, "Hooks the page provides"), a finger throws a piece, the monkey or the cigarette he dropped, and the page stays, a swipe beside the pieces still scrolls, a tap or a long press with the bomb or the tornado in hand places it and selects no text, also just beside a link or a dock button, two quick taps place two and don't zoom, the page loads in place and doesn't move when it fits the screen, two fingers zoom, then move the zoomed page even from a piece, the hologram shows and stays smooth, and what the first screen holds. By the owner. **S**, plus what it finds.
- Watch the container's health, the errors in its log, the memory, the number of open streams and the counters, by hand for now: nothing warns when the site is down (Server, below). If it goes wrong, put `SITE_ALLOWLIST` back in `deploy.env` and run the last deploy job again, or go back to the older version ([deploy.md](deploy.md), Going back to an older version).
- In two bands of flat windows, the birds of the power line have their heads behind a card or the foot of the name: from 740 px wide and up to about 355 px high, and over 860 px wide between 501 and 530 px high. **S**
- The picture of a shared link in an app that crops it to a square: Teams keeps its middle and cuts the name on the left (seen on 2026-12-28; the title and the text are right). **S**

## His size follows the scene

He is 72 px high on every page, while the house grows with it: 1.2 m on a phone, 0.4 m at 1920 by 1080. Right after the new home page.

- 0.67 m at the scene's scale where he walks (the `focal` of the view over the depth of the road), and never under 72 px: 88 px at 1280 by 800, 119 at 1920 by 1080, 72 at 887 by 941 and on a phone. Worked out again on a resize, and the same without the hologram. His body, reach, jumps, seats and bubble follow, and the climbs are measured again. **M**
- No tail: he is a chimpanzee. **S**

## He hangs and climbs

He goes anywhere he has a way to, on the page and on the house ([architecture.md](architecture.md), Decisions, "A way is found among edges"). What is left:

- A grappling hook he takes out now and then: he throws it over a piece and goes up the rope. One more kind of link. A gag, not his usual way. **M**
- More steps up in the garden: the bins, and the electricity cabinet by the glass door. Each has to become an object of its own in the scene, with its `holds`. The cabinet is a hop of 0.9 m, and the bins 1.07 m, over his metre. **S**
- 16 of the 143 sizes of window measured have no way up at all, all of them much taller than wide (375 by 1080, 768 by 1366). Super-monkey gets the cigarette there. Without the hologram, a page wider than 860 px has none either: the pieces are too high in the sky for him to climb from the road. Super-monkey gets it after 8 s, or the monkey gives up after 5 s on the lite tier or under reduced motion. Nor is there one at 375 by 812 under reduced motion, where he gives up after 4.5 s. **S**, once the page's composition is settled.

## The drone can be caught and broken

It comes before anything that needs the picture to go out.

- The visitor grabs it, throws it, bombs it. The picture follows it, shears, goes out when it falls, and comes back with a sweep. The content's shadows swing with it. A working default, to look at again once built: off its place, it is an ordinary loose body, which strikes pinned pieces by the contact rule, collides with the loose ones, is stopped by the pinned ones, stays within the page and floats in zero gravity; a violent throw knocks it out of its place, and the monkey flinches when it falls on him. **L**
- The monkey puts it back near the end of the rebuild. While it is up, it projects a ghost outline of each piece's home. **M**
- It panics at a bomb and is pulled in by a tornado. **S**

## The cigarette becomes a climb

He climbs to it wherever it lies, by the hologram too, and turns super-monkey once he has no way there for 8 s, or after three climbs that the visitor broke by moving it. What is left:

- When the picture goes out while he is on it, he falls. Today he is put back in front of the page where he is. It needs the drone's section. **M**
- Taunting him brings super-monkey sooner: the cigarette waved about fast near him, for a while and not in one quick move, counts as a failed climb. Measure the hand's ordinary speeds first, so that a visitor who only carries it away doesn't set it off. **S**
- Held still beside him at chest height, on the road, he stands there until he gives up: too low for the 30 px he snatches from, and what he picks up at hand excludes a held one. Seen at 320 by 568. **S**
- With two fallen letters one on the other beside the links, he stands there for 3 to 4.5 s asking for a way that he is told he has and that can't be found, 26 to 36 times, before he goes. Seen at 844 by 390. **S**
- Caught in a leap over a broken page, he may land on a fallen piece, where he can't sit, and still go far away to light it: 2 of 240 games with fallen pieces. **S**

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

- The birds of the page (those of the power line are built). They land on the content and on the drone, so after the drone. **L**
- Naïa, a second actor with a Brain and an art of her own. **L**

## Engineering

- The Director's scenarios, tidied: about 50 buttons in one list today, and each feature adds some. A search field that filters as one types, folded groups by subject (the visitor's tools, the rebuild, his cigarette, climbing, the sky and the animals), and the last ones played at the top, with a key to play the last again. Each scenario must name its group, so that a new one can't land in a heap. After the climb, which changes the same files. **S**
- Device tiers: the downgrade during play when the frame rate collapses (the monkey says so), then words instead of letters on the lite tier. First if real devices struggle. **M**
- Measure the page again when a layout shift moves the pieces without changing the width (a late font, a loaded image): today only a new width does. **S**
- A performance budget in CI: a first-load JavaScript size cap and a load-time target, with the numbers of version 1. **S**

## Server

- Grafana on the server for its logs. **M**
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
