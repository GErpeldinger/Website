# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Anyone who lands on https://www.erpeldinger.fr. There is no target audience and no job the visitor comes to get done: the site is not aimed at clients, recruiters or peers in particular.

It is read two ways at once, and both must work:

- **Non-developers** have to be impressed within seconds, by playing, without reading anything first.
- **Developers** have to find real engineering underneath the play.

## Product Purpose

Guillaume Erpeldinger's personal website: a calling card and a playground. It is a real, readable web page that doubles as a playable 2D scene, where every element can be grabbed, thrown, bombed or blown away, and a monkey, the owner's avatar, comments, flees and rebuilds the page.

Success is that the visitor remembers the site and the name. Nothing is asked of them afterwards: no contact, sign-up or conversion action is pushed. LinkedIn and GitHub are links on the page, not a call to action.

## Positioning

The page _is_ the game: the physics pieces are the real content elements, readable and selectable until the game starts, not a canvas drawn over a page or a demo beside it. The engineering is shown through the play rather than told through project lists, career history or stack logos, which are all deliberately out (LinkedIn covers the history). The role is plainly "Web developer".

## Operating Context

- Desktop (mouse) and touch (long press to grab) visitors, on any device tier; the experience scales down by tier, chosen from feature checks and a frame-rate probe ([docs/architecture.md](docs/architecture.md), Device tiers).
- French and English on locale routes ([docs/i18n.md](docs/i18n.md)).
- The page is readable without JavaScript; that HTML is the site for search engines, assistive technology and old devices.
- The scene follows the time at the owner's home (`Europe/Paris`): day, dusk or night.
- Until launch, a client-IP allowlist keeps the site to its owner.

## Capabilities and Constraints

- **Built:** the visitor's dock (Grab, Bomb, Tornado, Zero gravity, Rebuild); the monkey walks, smokes, comments on grabs, drops and hits, flinches, flees bombs, gets burnt, loses, searches for and relights his cigarette, chases it back from the visitor, and rebuilds the page. The live board's counters (bombs, tornadoes, throws, repairs), shared by every visitor, projected with the hologram. The hologram behind the page, with its drone, on a device that can draw it. A development director panel.
- **Decided, not built:** the drone's play (it hovers, and a blast shakes it) and the life in the hologram, Naïa, the birds, airliners and fighter jets, patience and its escalation (super-monkey, rage), the number of visitors online, a first-visit tutorial. [docs/interactions.md](docs/interactions.md) is the target; [docs/todo.md](docs/todo.md) tracks the work.
- **Content never suffers the effects:** whatever happens to the background, the content does not sway, glitch or blur, and stays readable.
- **Every user-facing text exists in French and English.** The monkey's lines live in `translations/lines+intl-icu.*.yaml`, the rest in `translations/messages.*.yaml`.
- **Terminology:** content pieces, the dock, the scene, the monkey, the drone, the hologram (background), Rebuild.
- **Open:** what future pages hold, multiplayer over Mercure, a link to the EVS front office ([docs/ideas.md](docs/ideas.md)).

## Brand Commitments

- **Name and role:** Guillaume Erpeldinger, "Web developer".
- **The owner's voice is sober.** His own text (role, intro) is plain and professional, and contrasts with the monkey; it never jokes.
- **The monkey is the only humorous voice**, cheeky and dry, in French and English. He is the owner's avatar, redrawn as an original design: sunglasses, cigarette, a gold Zippo like the owner's own, a dark hoodie with a small `>_` print ("a dev, not a sheriff"). His look and why are in [docs/monkey-art.md](docs/monkey-art.md).
- **Tropes, not borrowed IP:** the caped super-monkey and the golden-haired rage form are drawn as tropes only: no Superman shield or colours, no "Saiyan" or "Kamehameha" names on the public site.
- **Real things from the owner's life:** Naïa is the owner's cat; the car is the owner's red 2022 Peugeot 308 hybrid, drawn without its badge; the airliners follow the air route above the owner's home.

## Evidence on Hand

- Real: the name, the role, the drawn portrait, the one-line intro, the LinkedIn and GitHub links, the anonymous live counters.
- Absent on purpose: projects, case studies, career history, clients, testimonials, stack lists. Do not invent any.
- References: the playable prototype (private artifact, linked from `.claude/CLAUDE.md`) for feel and timings; the old site on the `dev` branch for spirit only.

## Product Principles

1. **Content first, game as a layer.** The same HTML serves reading, SEO, accessibility and old devices; the game never makes the page unreadable.
2. **Impress within seconds, reward a closer look.** The first play has to land with anyone; the craft underneath has to hold up to a developer's inspection.
3. **Show, don't claim.** The engineering is proven by what the page does, never by listed technologies or invented credentials.
4. **Two voices, kept apart.** The owner is sober; the monkey has the jokes.
5. **Both languages are first-class.** Nothing ships in one language only.

## Accessibility & Inclusion

WCAG 2.2 AA. The page is readable and navigable without the game. Every game action has a keyboard and button alternative to dragging (SC 2.5.7). Under `prefers-reduced-motion` the game stays, without the tornado, particles, shakes or animated falls. The monkey is `aria-hidden`; his lines are announced through a polite `role="status"` bubble. CI is to enforce it with axe-core in end-to-end tests and a keyboard-only test of the game (decided in [docs/architecture.md](docs/architecture.md), not built yet).
