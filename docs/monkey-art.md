# The monkey's art

The monkey is a small vector character: an SVG drawn in a 56 × 72 frame and shown at the scale of the scene, 72 px tall on a phone and 119 at 1920 by 1080 ([architecture.md](architecture.md), Decisions, "He is as tall as the scene says"). He is a chimpanzee with brown fur, a crest of swept strands, big round ears, a long pale muzzle and a plaited goatee that ends in a curl. He wears a dark hoodie printed with `>_`, and sunglasses with pale rims whose dark blue lenses carry two white half-moons, the glow of his eyes behind them. A cigarette with a glowing ember sits in the corner of his mouth, and he lights it with a gold lighter. At ease, he has a hand on his thigh and the hint of a smile.

## Construction

- **The drawing** is one file, `assets/game/look/monkey.svg`, under 20 KB, with no filter and no blur. It holds, from the back to the front: his cape, legs, hoodie and lap, his arms as they are behind his head, his head (ears, skull, hair, face, goatee, eyes, glasses, brow, mouths, cigarette, smoke), the back of his head and his hood, then his arms as they are in front, and what a pose adds (dust, a whistle, a ring). The hands, sleeves and feet are drawn once in its `<defs>`.
- **The stylesheet** (`assets/styles/blocks/monkey.css`) is one file a subject, in `monkey/`: `body.css` (where he is, how he turns, what is hidden), `arms.css`, `face.css` (moods, cigarette, burnt), `moves.css` (breath, smoke, talk, gaits), `shows.css` (the ends of a rebuild, whistle, slap, super-monkey) and `sky.css` (what crosses the sky).
- **One arm for every pose.** Each arm is a shoulder, an elbow and a hand, and a pose only says where the palm goes: `--limb-out`, how far it is from his middle line on that arm's side, and `--limb-y`, how high it is in the art. `arms.css` works out the two angles with `atan2` and `acos`. A palm out of reach first takes the shoulder along (`--limb-slide`), then the whole sleeve grows (`--limb-long`) and thins a little (`--limb-slim`): the cloth goes to the wrist whatever he does. `--bend` says to which side the elbow goes. What swings (a walk, a run, a hand that flails or talks) turns the arm's group, not its bones: `--from` and `--to` at the shoulder, `--open` and `--shut` at the elbow for the part in front of him, so that one set of keyframes serves both arms. A palm animated inside the arm has its two angles worked out again for each of its pieces, in each of its copies: 197 elements to style at each frame of a walk, in place of 12. As he smokes, his elbow folds too far for the group to turn: the keyframes turn his joints themselves, by the angles `arms.css` finds for five palms (`monkey-smoke-shoulder` and the four after it), in 97 ms of work a second in place of 171 on a slow machine. The left arm is the right one mirrored.
- **A sleeve** is one shape made of pieces that overlap: a disc at the shoulder, the upper arm, a disc at the elbow, a short piece that has half of the turn at each end (a bend and not a corner), and the forearm to its dark band. It is drawn three times, its shade and its light a little off under its cloth, so that both follow its outline whatever way it goes. Two folds come inside the elbow as it bends.
- **A hand** is at rest, closed, wide open, holding a cigarette or a corner of a frame. The filter is drawn between the palm and the fingers.
- **The arms are drawn twice**, behind his head and in front of it. Low, the upper arm is behind his head and the forearm in front of it. Held up, the whole arm is behind, his face and his ears clear, and only the hand is in front, on what it holds.
- **What the page decides**, the Look writes in the same terms: the palms on the holds of a climb, on the ends of the row of cards or on the edge he hangs on to (`--limb-out`, `--limb-y`), and his feet from each hip (`--right`, `--down`). The rest is attributes.
- **The attributes** (`assets/game/look/look.ts`):
  - `data-pose`: `stand`, `smoke`, `talk`, `light`, `carry`, `tumble`, `kick`, `swat`, `whistle`, `impatient`, `gaze` (his head back, looking up), `hang`, `slip`, `climb`, `pullup`, `shin` (his back to us, up a pipe), `perch` (seated on the edge of a piece), `play` (behind the row of cards), `sit`, `flick`, `frame`, `dust`, `bow`, `transform`, `fly`.
  - `data-mood`: `calm`, `proud`, `cross`, `scared`, `burnt`, over any pose. The last four of a rebuild are proud, and super-monkey is cross, whatever the mood.
  - `data-walking`: how his legs step (`walk`, `run`, or `chase`, which steps as `walk` does), whatever the rest does; absent when he stands.
  - `data-facing`, `data-state` (`held`), `data-reach` (the hand that holds an edge, `left` or `right`), `data-plane` (`back` in the hologram's garden), `data-cigarette` (`lost`, `unlit`), `data-watching` (`sky`, `back`; his head leans by `--lean`) and `data-ducking` (knees bent, hands on his ears).
- **Every animation is a CSS transform or an opacity on those parts**, but for a few gestures done once (the flick, the bow, his fists on his hips), which move the palm itself. A part that moves has its whole place in its `transform`: Chrome paints it without the `translate` or the `scale` beside it, whatever the page measures. None runs under reduced motion, where each pose is a still picture that says the same thing. One that a pose hides is not run: hidden parts cost as much as the others.
- **Seated** (`sit`, `perch`, `play`), he is seen from the front, his knees coming at us (`.lap`). On an edge the whole of him comes down by `--drop`, for his thighs to be on it and his shins to hang over its front. Behind the cards, a clip cuts what is under their top edge, level whatever way he leans (`--seat`, `--turn`).
- **The hour** lights him: the rim of his sleeves and the light strands of his hair are tokens (`--monkey-light`, `--monkey-fur-light`), blue at night and warmer by day.
- **The error pages** ([deploy.md](deploy.md)) show the same file, large. Their scenes draw his arms, which hold what no pose of the game does, and give him a hard hat in the deckchair (`templates/errors/art/`, `assets/styles/blocks/error.css`).
- **The tab's icon** is his head alone, redrawn for 16 px in `public/favicon.svg`: sunglasses, mop and cigarette, on the site's gold. `favicon.ico` (16 and 32 px, for what doesn't read an SVG) and `apple-touch-icon.png` (180 px, square, as iOS rounds it) are drawn from it by `make pictures`, to run again when it changes.
- **The workbench**, [design/monkey/index.html](../design/monkey/index.html), shows every state grouped by the moment that triggers it, at any of his sizes and hours, plus a walk at real size. It draws the site's own files through the Look, so a change there shows here at once: with the dev stack up, it is at https://localhost/build/design/monkey/index.html.

## Animation palette

| Trigger                         | States                                                                                                      |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Idle                            | Calm, smoking, looking around, yawning, impatient, talking                                                  |
| Moving, or sent flying          | Walking, running (from the bomb), jumping, tumbling (thrown), floating (zero gravity), blown away (tornado) |
| Reactions                       | Scared, glasses gone, dizzy, burnt (bomb), sneezing (loses the cigarette), searching, shrugging, waving     |
| Work and rest                   | Hammering, carrying or hanging, lighting up, sitting, coding, napping, celebrating                          |
| The end of a rebuild            | Framing the page, flicking the forgotten letter, dusting his hands, bowing, impatient for the last piece    |
| The visitor keeps his cigarette | Super-monkey: transformation, then flying after it                                                          |
| The page is broken too often    | Rage: power-up, charging, a beam that wipes the page                                                        |

What isn't built yet (napping, coding, hammering, sneezing with a face of its own, the rage) has no drawing.

## Rules

- **The cigarette** is in his mouth by default; in his hand when he talks, tumbles or whistles, and as he smokes; his breath leaves from beside his mouth, clear of his face; its smoke is part of his head and goes where it goes; gone while he searches for it; under an invisible grip (`.cig-grip`), which a mouse takes it by, on the cigarette alone: his fingers, his palm and his sleeve take him; a burnt stub after the bomb.
- **Eyes:** once the glasses lift, his real eyes show: wide and white, with a small red iris. Lifted glasses lose their two white half-moons.
- **Colour:** he stays warm (fur, ember, gold) against the cyan hologram. The rage beam is the hologram's own cyan.

## Decisions

- **Likeable first, dry second.** He is there for the site's public: the hint of a smile at rest, round ears, warm fur and a grin when he is proud. A first version of this drawing, with darker fur, a flat mouth and heavier brows, had more character and was gloomy. He is not a mascot either: he smokes, he sulks, and his half-moon eyes judge.
- **A drawing in vectors, neither 3D nor a picture.** Realistic images cut into a 2D rig drifted between edits and showed halos, wrong angles and a paper-puppet look. A generated 3D model with a scripted rig stayed stiff and wrong (props not held, edges not gripped): doing it well takes an animator. A vector drawing reads at 72 px, animates in CSS, weighs kilobytes, and maps one shape to one body of the physics.
- **One arm, whose hand is where the pose says.** There were five drawings of his arms, one for each way to use them, and angles found by eye for each pose: a new pose meant a new drawing. The stylesheet solves the two joints itself, with no script, because the page of a message sent and the error pages have none. `tests/e2e/arms.spec.ts` checks in a browser that every palm is drawn where its pose says.
- **A mouse takes him where he is drawn.** His frame is wider than he is, and his arms go out of it: a press between his feet used to take him, by nothing. A finger, less precise, still has the whole frame.
- **The scared eyes are white.** On the brown fur a dark eye with a red iris read as a hole. White, they are the first thing seen at 72 px, and funnier than they are frightening.
- **Burnt, he is dazed and not cross.** He lost the cross mouth for the wavy one of a scare: with soot all over him, the anger made him sinister. He is toasted, his hair frizzed, his face still light enough to read.
- **The calm and the proud differ by the mouth.** At 88 px a smile and a wider smile are the same picture: proud, he shows his teeth, lifts his cigarette and tilts his head.
- **As he walks, only his steps move.** His breath, the ember's glow, the drift of his smoke and the shade under his sleeves stop: nobody sees them then, and together they cost a fifth of the walk.
- **Generated source images and models are not kept**: the repository is public, and nothing in the current art derives from them.
- **The special forms are tropes, not copies.** Super-monkey has a cape and a `>_` badge, never a franchise's shield or colours; the rage form is to borrow a golden great ape's colours (gold fur, tan face, red eyes) and keep his shape. No franchise names appear on the site.
- **A bitten pear on the laptop, never an apple.** A wink at the MacBook that stays a parody.
- **His icon has a ground of its own.** A dark tab swallows his fur and a light one the pale frame of his glasses; the gold keeps both readable, and it is his colour on the site (Rebuild).
- **No tail.** He is a chimpanzee, an ape.
- **No reference upload, no artist names.** The owner's avatar inspires his traits and attitude only.
