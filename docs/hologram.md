# The hologram

What the drone projects behind the page: a house and its garden, drawn in light. The code that turns a scene into light is in `assets/game/projection/`. It is pure: no DOM, no clock, no graphics card, so the whole picture is tested as numbers.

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

## Decisions

- **A scene is data, and the projector is shared.** The drone will switch between scenes, so the projection is handed one and may not import it (ESLint). Rejected: a function that draws the house, which is what the study had, and where a second scene means a second drawing code.
- **Projected with WebGL from numbers computed once**, over an image: it stays sharp at every size, its light turns with the time of day, and it can move with the drone.
- **Colors at 75 %, walls at 20 %.** Full color looked like a drawing, and a tint alone like a plan. The walls stay almost blue: in their own sand color they were the brightest thing on the page.
- **The hologram by day is the same blue, over a darker veil** of the sky. A cyan glow alone is weak on a light sky.
