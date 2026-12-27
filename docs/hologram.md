# The hologram

What the drone projects behind the page: a house and its garden, drawn in light. The code that turns a scene into light is in `assets/game/projection/`. It is pure: no DOM, no clock, no graphics card, so the whole picture is tested as numbers. What shows it is in `assets/game/hologram/`.

## A scene is data

`house.json` is the scene, typed by `scene.ts`:

- **`camera`, `floor` and `road`:** where it is seen from, the height of its floor, and how far from the eye that floor stops, at the page's own road.
- **`colors`:** each has the light it is drawn in and how strong it is, from 0 to 1. A plant's follows the time of day.
- **`objects`:** a name, a color, a place and a list of shapes. `narrow` slides an object sideways on a narrow page, to keep it in the frame.

A shape has a kind (`face`, `opening`, `box`, `pine`, `ground`…), drawn by `project.ts` and `shapes/`. The scene says what is there and in which material; how a wall, a tile or a curtain looks is in `materials.ts`, shared by every scene. Another scene is another file, and a kind only if it needs one. `scene.test.ts` reads each scene and checks its shapes, colors and materials.

## From a scene to a picture

`project(scene, { density, narrow })` gives three lists of numbers, ready for the graphics card:

- **Dots:** the screens of dots on the surfaces, the leaves, the grass and the gravel.
- **Lines:** the edges, the tiles, the branches and the letters.
- **The hull:** the surfaces themselves, which hide what is behind them and glow a little.

Each object has its own dice, started from its name: adding or changing one never moves the leaves of another. The tests keep a print of each picture; one that changes means looking at the page again.

A wall of plaster is one screen of dots, blue and tinted in turn, each a little out of line. Two screens, one over the other, showed as horizontal stripes on an ordinary screen, and a regular one beat with its pixels.

## Where it lands on the page

`viewOf` frames the scene from the size of the page alone. It was drawn by eye at 1440 by 900 pixels and scales from there; up to 860 px wide, it has a frame of its own. The horizon comes from the ground strip: the nearest floor in sight ends exactly where the page's road starts, at every size, so nothing is projected on the road.

A small page gets fewer dots (`density`), in four steps, so that a resize rarely draws the scene again.

`looks.ts` holds the light of each time of day, how much of each object's own color shows (75 %), and how much of the walls' (20 %).

## On the page

- **It comes last.** The Stimulus `hologram` controller, on the backdrop, waits for the game to run (`game:started`), then downloads the hologram's own chunk. Nothing on the page waits for it or moves when it comes: it is in the backdrop, behind the content, hidden from assistive technology.
- **`Hologram`** (`hologram.ts`) holds the canvas, the drone's still body (`drone.svg`), the light of the moment and the loop. `Projector` draws one frame with WebGL2 from a picture and a `Shot`, everything that changes between two frames. The shaders are in `shaders/`.
- **It arrives** in 1.7 s: each dot flies from the lens to its place. Under reduced motion it fades in, in 0.35 s, and nothing flies. When the sky changes, its light turns in 0.7 s, with the sky.
- **It dims behind the text** marked `data-quiet`, 5 at most (`page_text.ts`), the board included; a test of the home page fails when it marks more. `contrast.spec.ts` checks the result.

- **A blast shakes it** (`disturbance.ts`): bands of the picture slip sideways and its colors come apart for 0.7 s, more when the blast is near the beam, and the drone is thrown and steadies in 0.9 s, its light with it. The board and the page's text don't move, and the light stays dimmed behind them. The `hologram` controller hears `bomb.exploded` and calls `disturb` with a point: the hologram knows no bomb. Under reduced motion nothing moves.

## The live board in its light

The board (`data-projectable`) is part of the picture while it is there: `data-projected` gives it its projected look, in its own place, over the wing of the house on a wide page. It fades in as the picture arrives, and is the page's own board again as soon as the picture goes.

- **It stays the same HTML**, a titled list with one owner, the `board` controller. The hologram never sees a number, and a visitor's own action flashes there at once, as on the page.
- **It is no piece of the game while projected:** nobody can take or break it. The `hologram` controller asks for it with `Game.reshape`, which measures the page again only once it is whole and still, so nothing that is falling or being carried jumps home. If something is out of place when the hologram comes, the board joins the picture after the rebuild.
- **The monkey's struggle with the board** (`rebuild/haul.ts`) therefore only plays on a page without the hologram.

## Its limits

- **At rest it draws nothing.** It draws while the picture arrives, its light turns or a blast shakes it, and when the page or a marked text changes size, or the window comes to a sharper or a duller screen. The same frame driver as the game's stops it on a hidden tab.
- **Resolution:** the screen's, up to 2 device pixels for each CSS pixel and as many in all as a 4K screen has.
- **No hologram** without JavaScript, without WebGL2, on the lite tier ([architecture.md](architecture.md), Device tiers), or when its chunk or a shader fails (a warning in the console, and the graphics context is given back). The page is complete without it.
- **A lost graphics context** (a phone takes it from a page in the background) removes the canvas and the drone. They come back when the browser gives the context back, and the picture arrives again; not if the shaders are refused this time.

## Decisions

- **A scene is data, and the projector is shared.** The drone will switch between scenes, so the projection is handed one and may not import it (ESLint). Rejected: a function that draws the house, which is what the study had, and where a second scene means a second drawing code.
- **Projected with WebGL from numbers computed once**, over an image: it stays sharp at every size, its light turns with the time of day, and it can move with the drone.
- **Colors at 75 %, walls at 20 %.** Full color looked like a drawing, and a tint alone like a plan. The walls stay almost blue: in their own sand color they were the brightest thing on the page.
- **The hologram by day is the same blue, over a darker veil** of the sky. A cyan glow alone is weak on a light sky.
- **It waits for the game, and for its tier.** The first second belongs to the content and to the frame-rate probe, which a download and a scene to build would disturb. A device that reads as weak goes without: the hologram is the first thing to give up.
- **It draws on demand, not all the time.** A shimmer that never stops would keep a graphics card awake for a background nobody looks at. When the drone moves, it will draw while it does.
- **A blast moves the light and never dims it.** The study's picture also lost its light and got it back at random, which five bombs in a row would turn into a strobe. Here it tears another way every 340 ms at most, so at most two flashes a second where WCAG allows three, and a bomb in between waits for the next time instead of tearing it at once. The first one is felt at once. The drone answers every one, as nothing flashes when it moves.
- **The projected board is HTML, not drawn by the shaders.** Text drawn with the scene's lines was rough at one pixel per pixel, and needed a second copy, hidden, for a screen reader. In HTML it is as sharp as the page, there is one copy of each number, and its contrast can be guaranteed over a day sky. When the drone moves, the panel will have to follow it from the page's side.
- **Both looks of the board have the same size.** The hologram comes after the content: nothing may move when it does.
