# The rebuild

How the monkey puts the page back together. The design; what runs today is in [architecture.md](architecture.md).

It is directed like a short circus number, not a series of random moves:

1. **Letters come home in crowds.** Of the 39 pieces of a wide page, 32 are letters and 4 the halves of an i: a move drawn per piece would show the same throw all along. The unit of variety is the _number_, which sends 3 to 9 letters.
2. **A fixed shape, variable contents:** opener, letters, middleweights, the board, finale.
3. **One engine primitive:** a piece is sent home and flies there by itself while he moves on.
4. **What people notice never repeats back to back,** by construction.

After three bombs (32 of the 39 pieces loose, 1280 by 800): 10 pieces home by 3 s, the page whole in about 18 s, then up to 2 s of finale.

## The numbers

| Class  | Pieces today                          | Rule                                        | Moves                                                                                      |
| ------ | ------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Letter | the name, the role                    | kind `letter`                               | stomp, armful, frisbee, kick run, whistle                                                  |
| Sign   | a stem, a word of the role on a phone | `block`, light                              | helicopter throw, shouldered                                                               |
| Pill   | the cards                             | kind `link`                                 | kicked up, one under each arm                                                              |
| Wheel  | the dots of the i                     | `data-shape="round"`                        | rolled along the floor, hops up at the end                                                 |
| Haul   | board                                 | `block`, heavy, the largest over a set size | dragged, a failed heave, "On three. One, two… Hang on.", heaved: never thrown, always last |

- **Stomp:** he jumps; on landing, up to 9 light pieces within 250 px bounce up and fly home, 60 ms apart. Needs 4 of them.
- **Armful:** 3 to 5 light pieces within 400 px, scooped on the run into a wobbling stack, then dealt home like cards, 100 ms apart. The last 5 light pieces or fewer need only be 2, at any distance: one trip rather than one each.
- **Frisbee:** flat, spinning, curving in. Needs 180 px across.
- **Kick run:** three light pieces booted home from the floor on the run, one swing of the leg each.
- **Roll:** a dot, on the floor and 120 px from home or more, kicked from behind.
- **Whistle:** he whistles through his fingers, and the loose letters stand up and hop home in reading order, 70 ms apart, the stem and the dot of an i with them. A rare number: about 1 full show in 8, never the first of a page, and it needs 8 letters that lie still: right after a blast, most would fly home from the air, and nothing would stand up. It comes first, while they all lie there, and its line takes the place of the opening one.
- **Landings:** each piece squashes for 180 ms and nudges its neighbours.
- **The board** (no page has a block that large since the counters left theirs: nothing plays this row for now)**:** an edge lifted twice while he counts, then heaved (always the first of a page); one heave, a failure, then carried; or, when it lies 40 to 400 px from under its home, pulled there by the edge and heaved. In full it has a pause; in short, none. A phone's board fills the width: he strains at it from the wall, and never drags it, as it is always under its home. Over 40,000 square px (the board has 62,000 at 320 px wide and 72,000 at 1280, the next block 27,000).
- **Finales,** from 6 pieces on: he frames the page with his hands (1.8 s, and always the first of a page); the forgotten letter, flicked in over his shoulder without looking; dusts his hands and lights up (2 s); a bow (1.6 s). Each has its line. In zero gravity, always the frame.
- **Mishaps,** one at most, once half the page is home, in 3 full shows out of 10: the typo (the two closest letters of an armful, both of the name or both of the role, swapped, noticed, fixed: 1 in 20), a crooked letter slapped straight (never a dot: it would look straight), the stack topples. Each is an armful that ends otherwise, and costs 1 to 2 s.
- **What he put back badly** on the way to his cigarette, crooked or upside down, he slaps straight once nothing is loose, before the board: the gesture of the crooked letter, about 1.5 s each, in a pressed rebuild and in his own tidying.

The show scales to the job: one piece gets a look and one neat move; 2 to 5 get no opener and no struggle; 6 to 14 an opener if 4 light pieces are close, and a short board; 15 or more the full show.

## How it varies

- **The programme, fixed when it starts:** `programme(seed, count, scene)` gives the style, the opener (drawn among those that fit when he starts) and, in a full show, perhaps a mishap or the whistle; the board's gag and the finale are drawn from the same seed and number when their turn comes. Each slot is a shuffle bag computed from a seed drawn once per page and the rebuild's number, so nothing is remembered, a test fixes the seed, and the director can replay any rebuild. The first rebuild is curated, not drawn.
- **The next number, chosen live,** since the page changes under him: base weight × style × fit (distance, cluster, viewport, class) × novelty. Never the same twice running while another fits, and at most 3 stomps.
- **Texture:** spin, arc height ±15%, gaps ±20 ms. It decides nothing.
- **Styles:** showman (frisbees, proud), foreman (armfuls, looks the site over first), grump (stomps and kicks, cross). Shown on his face and by a line. The page wrecked again within 10 s of a rebuild makes him a grump.
- **The cause** picks the opening line: a bomb, a tornado, zero gravity, one stray piece.

Weights, caps, distances and budgets are data (`rebuild/repertoire.json`).

## How it fits the engine

- **A delivery** (`physics/delivery.ts`, pure): from a start, a home and a path (`arc`, `disc`, `roll`, `hop`, `straight`), the position and angle at a time, ending exactly at home, upright. The world owns the running ones, so they outlive a flee; the gap between two pieces is counted by the Motor, so one that waits its turn is an ordinary loose piece. A hand, a blast or a tornado turns the piece loose again.
- **The `send` request:** the wind-up, the release, `done` once the last piece has left, not landed.
- **The loop:** while there is work, choose a number that fits and run it. Every attempt counts as a try until the piece is home; after 3 it is sent from where it lies, and after 6 he leaves it. Then wait for the flights, then for a piece in the visitor's hand (6 s at most: arms crossed, foot tapping, he asks for it at once and again after 3.5 s), then the finale. Given back or let go, it is brought home and the finale plays; kept, he says so and there is none. So every piece gets home and the loop ends. The exceptions are a piece the visitor keeps and one he gave up on, and he says so.
- **The second press** speeds him up, once: a stomp for every letter left, throws for the rest, a short board. Under reduced motion he only answers.
- **Interruptions:** a bomb makes him flee and the rebuild resumes, but not the number it cut: the loop chooses again, so what the bomb broke goes before the board; a blast that catches him spills the stack; a page measured again pins everything, and the loop finds nothing left.
- **Zero gravity:** he swims to a piece and pushes it home in a straight line, drifting back. No stomp, roll or armful.
- **Reduced motion:** each piece carried home, as before; no spin, squash, stomp or struggle.
- **Lite tier:** the same numbers, 6 pieces in the air at most, no dust.
- **Unprompted:** as before, one by one with grumbles. The contrast is the joke.

## Timing

Until the page is whole, medians in s, from the real world, body and Motor stepped in Node on a stand-in layout (the live site measured about 35 s where it gives 31.6). Lines, mishaps and the finale are not in it: measure again on the page.

| Loose pieces                | Before, 1280 px | Target, 1280 px | Before, 375 px | Target, 375 px |
| --------------------------- | --------------- | --------------- | -------------- | -------------- |
| 1                           | 1.3             | 1.7             | 1.0            | 1.6            |
| 5                           | 6.3             | 5.5             | 4.7            | 3.3            |
| 12                          | 14.8            | 8.6             | 12.0           | 5.7            |
| 27, a bomb                  | 31.6            | 18.3            | 25.0           | 12.6           |
| 27, zero gravity            | 79.5            | 21.8            | 52.6           | 18.0           |
| 27, stacks (reduced motion) | 31.6            | 23.8            | 25.0           | 18.2           |

## Decisions

- **Groups, not single throws.** Letters thrown one by one give 21.0 s, armfuls 19.3 s, an opening stomp 18.3 s: he still walks to every piece, so time falls when one action sends many.
- **About 18 s, then the finale.** Under 15 s would cost the board's struggle, his best moment.
- **Flights are computed, not simulated,** so a piece always lands; but they follow the page's gravity, since an eased path looks weightless, and they can be broken, since a bomb passing through one looks wrong.
- **He may misspell the owner's name, or his role,** rarely, never in the first two rebuilds, and not under reduced motion. Accepted: a screenshot can catch it, for 2 s. The letters are on their way home all along, and go on without him if he is stopped. Two that look alike (the l's, the e's) are not swapped, as nobody would see it, nor is half of an i, which is no letter.
- **One surprise at most: a mishap or the whistle.** They share a bag, so neither has to know of the other, and each stays rare. The whistle sends every letter at once and saves 3.5 s at 1280 px (2 on the lite tier), 1 s at 375 and nothing on a phone of that tier: often, it would take the place of the show.
- **A mishap is an armful that ends otherwise,** not a step of the loop: it brings home what the armful would have, so it costs only the joke, and nothing else has to know of it. When no armful fits in the second half, as in 1 show out of 5, the mishap drawn does not happen. Nor does it when the visitor switches gravity off as he scoops or deals: the gags need the ground, so the letters go straight home. How pieces go home is read as each group is sent, never kept from when the number was chosen.
- **The visitor may catch a piece in the air, not take it from his hands.** The second would block him rather than play with him, and suits the patience meter.
- **Rebuild pressed again speeds him up,** with a line: everything left leaves as fast numbers.
- **The forgotten letter is the one nearest to where the board goes,** as he ends there, or the farthest from him when the board is not out. It is chosen again at each turn until everything else is home: 1.2 to 1.4 s then pass before the page is whole, against 2.6 s with the farthest whatever the board does. That finale costs its time before the page is whole, not after.
- **The struggle costs 2.8 s at most,** after a bomb: medians of 2.8 s for the count, 2.5 for the failure and 0.4 for the drag at 1280 px, 1.5 and 1.2 at 375 px. With 12 pieces, 2.1 s at most.
- **The board waits only where he struggles for show.** In zero gravity it goes in its turn, and an unprompted rebuild takes the nearest piece, whatever it is.
- **A fresh mess ends the finale, it does not restart it.** The page was whole, and he said so: what breaks next is another rebuild. So the finale is an activity of its own, which does not resume: as the last steps of the rebuild, a bomb left them waiting for the end of his flight, and a press on Rebuild in the meantime was refused as one already on.
- **No time budget per phase.** Weights, caps and fit alone keep the page whole in about 18 s, and a clock would be one more thing to replay.
- **A style, not a mood.** `Mood` is his face. A careful style was dropped: the unprompted rebuild already is that.
