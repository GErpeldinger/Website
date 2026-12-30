# The hologram

What the drone projects behind the page: a house and its garden, drawn in light. The code that turns a scene into light is in `assets/game/projection/`. It is pure: no DOM, no clock, no graphics card, so the whole picture is tested as numbers. What shows it is in `assets/game/hologram/`.

## A scene is data

`house.json` is the scene, typed by `scene.ts`:

- **`camera`, `floor` and `road`:** where it is seen from, the height of its floor, and how far from the eye that floor stops, at the page's own road.
- **`colors`:** each has the light it is drawn in and how strong it is, from 0 to 1. A plant's follows the time of day.
- **`objects`:** a name, a color, a place and a list of shapes. `narrow` slides an object sideways on a narrow page, to keep it in the frame.

- **`rest`**, on an object, says that someone can go there: the `way` to it, on the floor, from the page's road, the `spot` where he then has his soles, how `tall` he would stand for the object, and his `pose`. The armchair has one. Another place (the door, the car) is another `rest`.
- **`holds`**, on an object, are the edges someone can stand on and hold, each a line of points from left to right: the car has its hood and its roof, the awning its front edge. The roofs need none: the edge of a row of tiles (`rake`) is one by itself, and so is a `pipe` that comes down to the floor a way up to it.
- **`life`** says who lives there. The squirrel has the colors of its coat and belly, how `tall` it sits, the `runs` it may take, each a path of points with what it does there (`stay`: `pause`, `look` or `nibble`; `climbs`; `lost` in the leaves), and the `covers` it goes behind, as boxes. `narrow` slides a point or a cover sideways on a narrow page, with the object it belongs to or to keep a stop in the frame.

The **power line** comes from beyond the page's left edge, passes before the house, and goes on past the right one over its only pole: one thick twisted cable, and three thin ones under it. A `wire` hangs between its two ends by its `sag`, and `alongWire` (`shapes/wire.ts`) gives any point of it.

A shape has a kind (`face`, `opening`, `box`, `pine`, `ground`…), drawn by `project.ts` and `shapes/`. The scene says what is there and in which material; how a wall, a tile or a curtain looks is in `materials.ts`, shared by every scene. Another scene is another file, and a kind only if it needs one. `scene.test.ts` reads each scene and checks its shapes, colors and materials.

## From a scene to a picture

`project(scene, { density, narrow })` gives three lists of numbers, ready for the graphics card:

- **Dots:** the screens of dots on the surfaces, the leaves, the grass and the gravel.
- **Lines:** the edges, the tiles, the branches and the letters.
- **The hull:** the surfaces themselves, which hide what is behind them and glow a little.

Each object has its own dice, started from its name: adding or changing one never moves the leaves of another. The tests keep a print of each picture; one that changes means looking at the page again.

A wall of plaster is one screen of dots, blue and tinted in turn, each a little out of line. Two screens, one over the other, showed as horizontal stripes on an ordinary screen, and a regular one beat with its pixels.

## Where it lands on the page

`viewOf` frames the scene from the size of the page alone. It was drawn by eye at 1440 by 900 pixels and scales from there; up to 860 px wide, it has a frame of its own. So has a low page (`LOW_PAGE`, [architecture.md](architecture.md), Decisions): the house as large as the height lets it, a little to the right, and the drone where the text leaves the sky free, after the name. The drone's place counts from what a notch leaves of the page. The horizon comes from the ground strip: the nearest floor in sight ends exactly where the page's road starts, at every size, so nothing is projected on the road.

A small page gets fewer dots (`density`), in four steps, so that a resize rarely draws the scene again.

`looks.ts` holds the light of each time of day, how much of each object's own color shows (75 %), and how much of the walls' (20 %).

## Who walks in it

`placeIn` (`places.ts`) says where a `rest` and the way to it land on the page, and how big someone is there: 1 on the road, then what the perspective gives, turning on the way into the size that suits the object. The monkey is 0.67 m on the road of a page wide enough ([architecture.md](architecture.md), Decisions, "He is as tall as the scene says"), so there the perspective alone gives his size: 0.43 of it at the armchair. On a small page he is 72 px, more than 0.67 m, and shrinks to it on the way: 0.36 at 887 by 941, 0.25 on a phone. `land` (`land.ts`) is the shaders' own projection, in TypeScript, so he stands where the picture shows the ground, at every size. A step is as long all the way in the scene, so shorter on the page the farther he is.

The hologram gives this to `onShown` as a `Scenery` (`ports/scenery.ts`), and nothing when it goes; the `hologram` controller hands it to `Game.showScenery`. Its places are computed at each look, so they follow a resize. The game knows neither the scene nor the hologram, and the hologram no monkey, only that someone is at a point of its picture (`Game.monkeyInPicture`), which the birds of the power line keep away from: how he walks there is in [architecture.md](architecture.md) (The monkey).

## Who climbs on it

`roofsIn` (`roofs.ts`) says where someone of a size and a reach can go up, on the page as it is: each roof, and each way onto it. Nothing in it names an object of the scene.

- **A way is a chain of links** (`chains.ts`), from the floor to a roof: up a `pipe`, a `walk` along an edge and on to the next, a `hop` of a metre at most onto what is low, a `leap` to an edge that his hands take. It starts by a pipe, or by a hop onto any object with `holds`. The ways found in the house: the three drain pipes, the car (its hood, its roof, then the eave) and the car then the awning over the door.
- **He is seen all the way** (`sight.ts`): a way where something in front hides more than a third of him is left out, and so is a part of the road from which he would walk through a thing of the garden. Each object is cut into the things it is made of, so that he passes between them.
- **Too small, he doesn't go:** a roof where he would be under 0.39 of his size on the road is left out, and a way 2.4 times longer than another onto the same roof.
- All of it is in pixels of the road, in the monkey's own ones (`inHisOwn`, `stature.ts`), with how far behind it each point is (`Deep`). The game places him from that, so it follows a resize.
- **The ways change with the size,** so each roof and each way has a name (`onto`, `by`) that stays the same. The game finds his way by these names at each frame, never by its rank in the list. Seated on a roof, he stays there. If only his way is gone, he stays at the same place of the roof, as if he had come by another. If he was still on the move, his journey is over, and he comes back down to the road by himself. If the roof is gone, or his way before he is on the roof, he falls in front of the page from where he is. A leap out to the page is over when the page is measured again, as the point he leapt to is no more: he is back on the road.

Of 127 sizes of window, the right gable's pipe, the car then the awning, and the direct leap from the car to the eave are offered at all of them, and the wing's pipe at 126. The left gable's pipe is offered at none: the letterbox stands before the wall and the bins beside it, and someone taller than some 0.6 m is hidden by one or stopped by the other, from everywhere on the road.

## What lives in it

A squirrel (`hologram/squirrel/`), whose timings are in `squirrel.json`:

- **It is a layer of its own.** `Squirrel` has a small canvas over the picture (`sheet.ts`), on the page only while it is out, and its own clock and loop: the picture is not drawn again for it. It is drawn 30 times a second at most, and the loop sleeps while it holds still and between two outings.
- **It is drawn as the rest:** an outline that glows and a screen of dots over a surface that half hides what is behind (`pencil.ts`), in the light the shaders would give its colors. Its body is a set of limbs (`body.ts`) that go from one pose to the next (`poses.ts`). It dims behind the page's text as the picture does. `tint` and `quietAt` repeat the shaders in TypeScript, each held to its GLSL by a test: the dimming is the same, and the colors are close, as the shaders add to them by day. While the picture is torn it fades, and doesn't slip with the bands.
- **Where it goes is in the scene**, in metres, so its way holds at every size. `steps.ts` turns a run into bounds, leaps, climbs and stops, a function of the time alone. A bomb, a jet, or someone who comes into the garden, has it run along that way to its nearest end.
- **It doesn't come** at night, under reduced motion, without the picture, or while the monkey is in the garden, on his way there and back too. A resize takes it away.

The `hologram` controller tells it of the game (`bomb.exploded`, `jet.passing`, `monkey/sit`, `squirrel.wished` from the director panel) and tells the game `squirrel.passing`, when it first sits up.

## On the page

- **It comes last.** The Stimulus `hologram` controller, on the backdrop, waits for the game to run (`game:started`), then downloads the hologram's own chunk. Nothing on the page waits for it or moves when it comes: it is in the backdrop, behind the content, hidden from assistive technology.
- **`Hologram`** (`hologram.ts`) holds the canvas, the drone's still body (`drone.svg`), the light of the moment and the loop. `Projector` draws one frame with WebGL2 from a picture and a `Shot`, everything that changes between two frames. The shaders are in `shaders/`.
- **It arrives** in 1.7 s: each dot flies from the lens to its place. Under reduced motion it fades in, in 0.35 s, and nothing flies. When the sky changes, its light turns in 0.7 s, with the sky.
- **It dims behind the text** marked `data-quiet`, 5 at most (`page_text.ts`); a test of the home page fails when it marks more. `contrast.spec.ts` checks the result.

- **A blast shakes it** (`disturbance.ts`): bands of the picture slip sideways and its colors come apart for 0.7 s, more when the blast is near the beam, and the drone is thrown and steadies in 0.9 s, its light with it. A jet does the same with less than half the force. The page's text doesn't move, and the light stays dimmed behind it. The `hologram` controller hears `bomb.exploded` and calls `disturb` with a point: the hologram knows no bomb. Under reduced motion nothing moves.

## The live board on the power line

The site's counts have no panel: they are in the scene, and only show when there is something to say.

- **A count that moves sends a jolt along the wire**, and its figure (the tool's own icon and the total) lights as the jolt passes, for 3 s. The visitor's own action comes from the electricity box, up the pole and to the left; another visitor's comes in from the edge of the page, so that he feels there are others. What happens at one end within 0.5 s is one jolt, so a site full of visitors has one or two on the wire at once, and the figures light all the same.
- **All four show** once the picture has arrived, for 6.5 s, and when the electricity box is pressed.
- **Two boxes stand by the road**, at the right: the electricity's, low, a button with a round bolt on it, and the water's, a little taller, whose dark front has the legal notice written on it. `projection/meters.ts` draws a box around each place that the page gives (`data-meter`), so the picture follows the size of a finger or of a text, and the page's stylesheet is the only truth on where they are. The front and its words are the page's: they stay as they are while the picture tears, so that the link can be read.
- **One swallow sits on the wire for each visitor online,** up to ten, on the seats that the scene gives (`line.seats`, in metres). They come and leave by flying, one after the other. Past ten, a small flock crosses the sky over the wire, as it comes or grows, then every half minute or so, and one on its way keeps the birds it left with: 5 birds from 11 visitors, 9 from 20, 16 from 50 and 26 from 100.
- **They say how many they are** when they are pointed at or have the focus: « 3 visiteurs en ce moment, dont toi ». It is a button over them, the only place the words are, so a screen reader finds the same ones. A tap shows them too. The words are on a dark plate, as the figures are under the wire: the trees or the roof can be behind them. A piece that passes there keeps its own gesture, and a bomb can be dropped there.
- **No two swallows are alike.** Each new one gets a look for as long as it is there: its size, how round it is, the length of its fork, the tint of its back and of its throat, the side it faces, and a posture among those that the others have least (upright, crouched, stretched, looking behind it, looking at you, a wing hanging). Now and then one is scruffy or plump, never two of a kind at once.
- **Each feels a jolt in its own way** as it passes under it: a small hop, a flutter over the wire, feathers on end, a turn upside down round the wire, or hardly a shrug. It has a favourite, never does as its neighbours do nor as it did last, starts up to 0.16 s late, and lets one end before it feels another.
- **Too much current sends them away.** At the fourth jolt in 4 s they leave the wire, each as that jolt passes and up to 0.9 s late, never in a line. Six at most go and sit elsewhere: the scene gives the places (`line.perches`: the roof, the eaves, the car, the bins, the letterbox, the armchair, branches), the dice say which, and each takes the nearest left. The others fly off over the forest, smaller as they go, until they are lost to sight (`line.beyond`). Once the wire has been quiet for 6 s, one of them tries it alone for 1.5 s, then the others follow, one by one, in another order. A jolt meanwhile sends off those who are back, and the wait starts again.
- **While they are away the count holds.** Their words stay over their seats on the wire, where the button is always found. A visitor who comes then has a swallow on a perch that is free, or out of sight if there is none; one who leaves takes away the last that came, from where it is.
- **A perch is no refuge from everything.** They leave it for another, or for the forest, when the monkey comes within 1.5 m of it in the scene; they look out for him every 0.4 s. A bomb or a jet that shakes the picture sends them all over the forest. Those who wait on their perch for their turn to come back leave it for the wire at once instead, whichever scares them. A perch behind the page's text, its cards, the boxes by the road or the figures is not one, nor one out of the page: a phone has fewer. A page that changes size and hides one has its swallow gone over the forest.
- **At rest, one of them moves a little every 8 to 20 s:** a look to each side, a feather preened, a step aside, a shake. Never two at once.
- **Nothing of it is behind the page's text or its cards.** There is one rule at every size (`room.ts`). A thing stands over the wire, and over what the line has there already: the figures over the birds, their words over both. Where the page has something there, it hangs under the wire instead, as low as it takes. The four figures go together. The birds only sit on the wire, so they slide along it to the nearest clear place, 4 m at most and never past the pole. The page's side is the texts marked `data-quiet` and what is marked `data-clear`, whose value is how much wider it may open on each side, in px: the birds ignore that part, as a card is only open while someone looks at it.
- **When nobody knows how many visitors there are** (the stream is closed) they stay for 5 s, so that a short cut makes nobody fly, then leave.
- **`PowerLine`** (`hologram/line/`) is a layer over the picture, as the squirrel is: its own canvas and its own loop, which only runs while something moves. `course.ts` gives the way of a jolt and the seats of the birds from the scene's own pole and wire, `places.ts` where each thing goes on this page, `spark.ts` draws a jolt, `birds.ts` says who goes where, `storm.ts` when they have had enough, `perches.ts` where they can go on this page, `trips.ts` how they fly there and `flock.ts` is the flock, `looks.ts` what tells one from the next, `temper.ts` what each does on the spot and when, `acts.ts` how it moves then, as a change of its `pose.ts`, `swallow.ts` draws one, `layer.ts` is the canvas, and `line.json` has the timings and the sizes. Birds that sit still are drawn once and cost nothing until one moves: about 400 frames and 0.3 s of script a minute with ten of them. The scene says which object is the line, in which colors a jolt and the swallows are, and where they sit (`line`).
- **The figures and the button are the page's HTML** (`partials/board.html.twig`), behind its content and out of the game's root. `data-projected` shows them with the picture and takes them away with it. They dim as it tears (`--light`), and stay sharp and in one language with the page.
- **The hologram knows no total,** and of the visitors only their number. The `board` controller says what moved and whether the visitor did it (`board:moved`), and how many are online (`board:online`); the `hologram` controller hands them to the line, which knows figures by their name only.
- **Under reduced motion** no jolt runs: the figures only show. The swallows are there, or not, without a flight; they never move, and there is no flock.
- **Without the hologram** nothing of it is seen: no figure, no box, no button, no bird. It is left out on purpose, as the light that carries it is out. The same totals and the visitors online are in the page all the time, in a titled list for assistive technology, whatever the device and without JavaScript.

## Its limits

- **At rest it draws nothing.** It draws while the picture arrives, its light turns or a blast shakes it, and when the page or a marked text changes size, or the window comes to a sharper or a duller screen. The same frame driver as the game's stops it on a hidden tab.
- **Resolution:** the screen's, up to 2 device pixels for each CSS pixel and as many in all as a 4K screen has.
- **No hologram** without JavaScript, without WebGL2, on the lite tier ([architecture.md](architecture.md), Device tiers), or when its chunk or a shader fails (a warning in the console, and the graphics context is given back). The page is complete without it.
- **A lost graphics context** (a phone takes it from a page in the background) removes the canvas and the drone. They come back when the browser gives the context back, and the picture arrives again; not if the shaders are refused this time.

## Decisions

- **A scene is data, and the projector is shared.** The drone will switch between scenes, so the projection is handed one and may not import it (ESLint). Rejected: a function that draws the house, which is what the study had, and where a second scene means a second drawing code.
- **The way to a seat is data, the way up is found.** Three points go round the car to the armchair, and no page changes that. How he gets on a roof depends on the size of the page: what hides him, how far he leaps in the scene's metres. So the scene only says what can be held, and `roofsIn` finds the ways, which a change of the drawing changes with it.
- **He climbs by what is there.** A crane and a ladder were rejected: a crane is out of place in a country garden, and a ladder left against a wall is a prop. A pipe, a car and an awning are part of any house.
- **The power line is no hold.** Its pole is a kind of its own, `pole`, as a `pipe` that comes down to the floor is a way up. One pole is enough: a second one, at the left, stood before the wood or in the page's text.
- **The letterbox is no step up.** Nothing in the scene is within his reach from it, so its edge added none of the ways at any size. It comes back with something to climb to.
- **The car and the awning are light, and hold him.** They give no more than the page does: what is projected can't be broken.
- **He is the page's own monkey, made smaller,** not a part of the picture. The picture draws nothing at rest, and he moves; and he keeps his colours against the blue. He has the scene's scale on the road, but never less than 72 px, while the picture shrinks with the page: with the perspective alone he hid the whole armchair on a phone. So the scene says how tall he is for it, and he takes that size little by little on the way, as nothing may jump. That size is the 0.67 m he now has on the road, so on a wide page he only follows the perspective, and his size in the armchair is the one approved before.
- **Projected with WebGL from numbers computed once**, over an image: it stays sharp at every size, its light turns with the time of day, and it can move with the drone.
- **Colors at 75 %, walls at 20 %.** Full color looked like a drawing, and a tint alone like a plan. The walls stay almost blue: in their own sand color they were the brightest thing on the page.
- **The hologram by day is the same blue, over a darker veil** of the sky. A cyan glow alone is weak on a light sky.
- **It waits for the game, and for its tier.** The first second belongs to the content and to the frame-rate probe, which a download and a scene to build would disturb. A device that reads as weak goes without: the hologram is the first thing to give up.
- **It draws on demand, not all the time.** A shimmer that never stops would keep a graphics card awake for a background nobody looks at. When the drone moves, it will draw while it does.
- **A blast moves the light and never dims it.** The study's picture also lost its light and got it back at random, which five bombs in a row would turn into a strobe. Here it tears another way every 340 ms at most, so at most two flashes a second where WCAG allows three, and a bomb in between waits for the next time instead of tearing it at once. The first one is felt at once. The drone answers every one, as nothing flashes when it moves.
- **The counts are HTML, not drawn by the shaders.** Text drawn with the scene's lines was rough at one pixel per pixel. In HTML it is as sharp as the page, in its language, and its contrast can be checked.
- **The figures are a second copy, hidden from a screen reader.** The list it reads is there with or without the hologram and never moves; the figures come and go. The board's controller writes both.
- **No panel.** The counters had a gold box on the page, that turned into a panel of light over the house. With its frame it stayed an element of a site laid over the scene, and it hid a third of the house of a phone. Rejected with it: a waiting state so that the box didn't change its look, and two looks of the same size.
- **A figure shows when it moves, not all the time.** At rest the scene has no number, so the one that comes may be bright. Rejected: digits always on the wire, which are read once and then clutter it.
- **What is on the line finds its place, and no stylesheet gives it one.** A place for each kind of page left the sizes in between with a figure over the role or the words behind a card. The page is measured instead, and `board.spec.ts` checks fourteen sizes. The page does its part on a phone, whose cards stay high enough for the birds and the figures over the wire. A flat window for which no slide clears the birds keeps them on their own seats, their heads behind a card or the foot of a letter.
- **Nothing takes their place without the hologram.** A quiet line of text for a weak device was the other way: one more thing to lay out on every page, for numbers that are part of the joke and no information a visitor needs. Who can't see the picture still has them read out.
- **The visitors are swallows, and the birds of the scenery are projected.** A number of people is no total: it goes down too, and a bird that lands says that someone came better than a digit does. Swallows gather on wires, and leave together. They are pale with a dark back and a russet throat, so that they read against the blue at any hour, and stay at night, unlike real ones: a page looked at by night has visitors too.
- **A swallow is drawn from a look and a pose, not from pictures.** Ten drawings would be ten times the same one a minute later. A handful of measures and a posture make each its own, within what still reads as one group of swallows at 12 px on a phone: no colour but the scene's, and nothing silly. All that moves is a change of pose, so any look can do any act.
- **What moves at rest does so alone.** The life of the row comes from one bird at a time; several would keep the loop awake, and draw the eye away from the page.
- **They leave a wire that has too much current.** On a busy site each jolt interrupted what they did for the last one, so the row only twitched. Leaving is what a bird would do, and it empties the wire when there is most to read on it. Both ways of leaving are there: a few in the scene show that they are near, and the forest takes those that would crowd it.
- **Four jolts in 4 s, not three.** A visitor alone who drops a bomb and throws two letters is not a storm, or he would never see how they feel a jolt.
- **They fly in the scene, not on the page.** A flight is a straight way in depth, so one that goes to the forest shrinks as it should. Their size says how far they are, but none is larger than on the wire: life-size on the letterbox, right by the road, one was half as high again as the box and drew the eye more than the storm did. Its tail is short there (`hangs`), as it lies on the flat top and doesn't hang over the front. Nothing hides them, as the layer is over the whole picture. The places are chosen so that nothing should.
- **Ten seats, then a flock now and then.** More birds in a row were a stain on a phone. A flock that never left would cost a frame all the time, and be read as decoration.
- **The boxes are measured on the page, not placed in metres.** One is a button and the other holds a link, so their size is a finger's and a text's, at the edge of every page. The picture is drawn around them, at the depth of the road's edge.
- **The boxes and the line stop nothing and hold nobody**, as all that is projected. A tool in hand leaves the electricity box to the visitor (`data-out-of-play`), as it does the legal notice: a press there shows the counts, and drops no bomb.
- **The squirrel is not drawn by the shaders.** In the picture's own pass it would cost the whole picture, at every one of its frames. A small 2D canvas costs its own area, and what the shaders do to a color and behind the text is short enough to be repeated beside them. Not the tear: which bands slip comes from a hash that a graphics card computes in 32 bits and the browser in 64, so it slipped when the grass under it didn't. It bolts at that moment anyway, and fades with it.
- **It is a third larger than a real one** (27 cm sitting, for about 20), and never under 15 px: at its true size it was a stain on a phone.
- **It bolts along its own way,** not to the nearest tree. The scene knows no obstacle, so a straight line would cross the car or a wall; each way ends in a shelter, and at 5 m/s it is there within a second or two.
