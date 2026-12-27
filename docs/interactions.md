# Interactions

How the page plays: who is on it, what the visitor can do, and how everyone reacts. The code structure behind it is in [architecture.md](architecture.md), the monkey's look in [monkey-art.md](monkey-art.md). The behaviour kinds used below (reflex, activity, ambient, line) are the ones architecture.md defines.

> Draft. The open points are listed at the end; each moves to Decisions, to [ideas.md](ideas.md) or out once settled.

## Scope

This page is the target. The first version is the prototype's game in the real codebase, without the new cast:

- **Look:** two columns, the ground strip and the dock, under the sky of the moment, with the hologram behind ([hologram.md](hologram.md)). The drone that projects it doesn't move yet.
- **Visitor:** grab and throw any content piece (a long press on touch), bomb, tornado, zero gravity, Rebuild.
- **Monkey:** walks, smokes in idle time, comments on grabs, drops and hits (French and English lines), flinches when hit, flees a bomb and is burnt when it catches him, loses his cigarette (a hit, a hard fall, a sneeze), searches for it and relights it, chases it and snatches it back when the visitor holds it, turns super-monkey and flies at it when it is held where he can't jump, and puts every piece back on Rebuild.
- **Development:** the director panel, in development builds only.

Next, each as new behaviour files on the same engine: hanging and climbing, then the drone's play, the life in the hologram, Naïa, the birds and the planes, patience and the first-visit tutorial.

## Cast

| Who          | What it is                                                                                                                                 | Can the visitor grab it?       |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| Content      | The real website, in front: name, role, links, photo, intro, live counters. Real colours, always readable, made of physics pieces.         | Yes, every piece               |
| Background   | A hologram the drone projects behind the content: a house and its garden, where the monkey lives, trees, the drive.                        | No, it follows the drone       |
| Monkey       | Real. Looks after the site, comments on everything, walks on both planes. The only voice, in French and English.                           | Yes                            |
| Drone        | Real. Hovers at the top and projects the background. Mute: it reacts with its eyes and small beeps drawn as cues.                          | Yes                            |
| Naïa         | The owner's cat. Real and invincible.                                                                                                      | No, she is always one step off |
| Car          | The monkey's, parked on the drive: the owner's red 2022 Peugeot 308 hybrid, drawn without its badge. How he leaves when he has had enough. | No                             |
| Birds        | Real, a different kind for each time of day. Fly over, land on the content, the drone or the sleeping monkey.                              | No, they fly off               |
| Airliners    | Real, high in the sky behind the hologram, on the air route above the owner's home. Slow, blinking lights, a contrail.                     | No                             |
| Fighter jets | Real, rare: low and fast, with a rumble that shakes the whole page.                                                                        | No                             |

## Two planes

- **Foreground:** the content and the ground strip under it. The physics world: pieces fall, collide and get carried here.
- **Background:** the hologram, behind the content. The monkey and Naïa can walk into it along a path, getting smaller, and stand, sit or sleep on what it shows.
- The drone projects only the background. The content never sways, glitches or blurs, whatever happens to the hologram.
- When the background goes out, whatever stood on it falls to the foreground floor.
- **Sky:** the real sky behind the hologram, where the birds and planes fly. It stays when the background goes out.

## Time of day

The scene follows the sun over France, whoever looks at it: day while it is up, night once it is 12 degrees under the horizon, and dusk between the two, morning and evening (an hour to an hour and a half each).

**Built:** the sky, the road and the colours of what sits right on the sky. The birds and the planes come later.

- **The server decides.** `App\Sky\Service\Daylight` computes the sun's times from the date, for the middle of the country, and the page is rendered with `data-time-of-day` on `<html>`: the first paint has the right sky, with no script.
- **The page follows.** It also carries the next four changes, a whole day of them. The `sky` controller turns the attribute at each one, and again when a sleeping tab wakes, then says `sky:changed`. It repeats the same day for as long as the tab is open, which drifts by 3 minutes a day at most.
- **The stylesheet does the rest:** one layer for each sky (`blocks/sky.css`), cross-faded in 0.7 s, at once under reduced motion, and the tokens that change (`tokens.css`).

| Time  | Sky                                 | Birds                                                    | Planes                                     |
| ----- | ----------------------------------- | -------------------------------------------------------- | ------------------------------------------ |
| Day   | Blue, with a sun and a few clouds   | Sparrows and pigeons; a magpie now and then              | Airliners with contrails; the fighter jets |
| Dusk  | Warm, then darkening                | Swallows, then bats                                      | Airliners, lights coming on                |
| Night | Dark, the hologram at its brightest | An owl on the house roof, turning its head to the cursor | Airliners as blinking lights only          |

## The living content

The content is a real page, but it is never inert:

- **Weight:** a pinned piece gives a few pixels and springs back when something bumps into it: the monkey's jump or landing, a piece dropped or dragged on it (built). Only a violent shock breaks it off: a throw, or super-monkey at full speed. Naïa too, when she comes; letters squash under his steps.
- **Light:** pieces cast shadows away from the drone. Drag the drone and the shadows swing with it.
- **Care:** the monkey maintains it in idle time: he straightens a crooked letter, polishes the photo frame, pushes back a link that slipped.
- **Traces:** a bomb leaves scorch marks until the next rebuild.
- **Live data:** the board counts what every visitor does, live (his own number moves with the blast, not when the server answers), and will show how many are online (not built yet). The hologram projects it: the board is then no piece to grab or break, and where there is no hologram it is one of the page's. An action counts once, and only the visitor's: a bomb when it blows, a tornado when it starts, a throw when a piece leaves his hand fast (a grab or a gentle drop does not), a repair when he presses Rebuild with something broken that no repair has been counted for. What the monkey throws or tidies up by himself does not count.

## What the visitor can do

The dock is a real remote, not part of the hologram. It is plain buttons, hidden until the game runs. With Bomb or Tornado chosen, a press on the scene places it there; picking either with the keyboard fires it at the centre of the content piece nearest the middle of the screen (among those whose centre is on screen, the middle itself when none is), since the middle is often an empty gap between columns; Escape goes back to Grab. Under reduced motion the Tornado is not offered.

| Tool         | Effect                                                                               |
| ------------ | ------------------------------------------------------------------------------------ |
| Grab         | The default. Drag and throw a content piece, the monkey, the drone or his cigarette. |
| Bomb         | Place a bomb; it blows up after a short fuse.                                        |
| Tornado      | A vortex that sweeps loose pieces around.                                            |
| Zero gravity | Everything floats until switched off.                                                |
| Rebuild      | The monkey puts the page back together, swimming if zero gravity is on.              |

## Reactions

| The visitor…                     | Monkey                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Drone and background                                                                                                                                              | Counter   |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| grabs a content piece            | Line ("Repose ça." / "Put that back."), with special lines for a letter of the name, a link. Walks under the held piece.                                                                                                                                                                                                                                                                                                                               | —                                                                                                                                                                 | —         |
| throws a content piece           | The line of a piece let go.                                                                                                                                                                                                                                                                                                                                                                                                                            | —                                                                                                                                                                 | Throws    |
| throws a piece at the monkey     | Reflex: flinch, "Aïe !" / "Ouch!". Half the time, from 7 px per step, he loses his cigarette instead (see the cigarette arc).                                                                                                                                                                                                                                                                                                                          | —                                                                                                                                                                 | Throws    |
| grabs the monkey                 | Line ("Lâche-moi !" / "Let go of me!"). Grabs the edge of any element he is dragged past; a hard pull frees it; let go, he climbs on it and perches.                                                                                                                                                                                                                                                                                                   | —                                                                                                                                                                 | —         |
| grabs the drone                  | If asleep in the house, falls with the bed, lands and comes to the front to tell the visitor off ("Je DORMAIS !" / "I was SLEEPING!").                                                                                                                                                                                                                                                                                                                 | Startled eyes. The background follows its cone and shears; dragged far or shaken, it goes out. Released, the drone drifts back and re-projects with a scan sweep. | —         |
| tries to grab Naïa               | "Hé ! Joue pas avec mon chat !" / "Hey! Don't play with my cat!"                                                                                                                                                                                                                                                                                                                                                                                       | —                                                                                                                                                                 | —         |
| grabs his dropped cigarette      | Chases it, jumps for it, snatches it back if the cursor comes close. Held out of his reach for 8 s: super-monkey. See the cigarette arc.                                                                                                                                                                                                                                                                                                               | —                                                                                                                                                                 | —         |
| places a bomb                    | Runs for it ("ÇA VA PÉTER !" / "IT'S GONNA BLOW!").                                                                                                                                                                                                                                                                                                                                                                                                    | Panics upwards; the background flickers.                                                                                                                          | Bombs     |
| bombs the monkey himself         | Reflex: burnt for a few seconds (soot, frizzed hair, a cracked lens, a stub for a cigarette, a cough), "C’était ma dernière clope." / "That was my last cigarette."                                                                                                                                                                                                                                                                                    | —                                                                                                                                                                 | —         |
| throws the monkey off the page   | After 1.5 s out of it (top or a side) he is put back, with a line that depends on where he went ("J’ai vu le soleil de près. Il fume moins que moi." / "I’ve seen the sun up close. It smokes less than I do.").                                                                                                                                                                                                                                       | —                                                                                                                                                                 | —         |
| starts a tornado                 | Holds on to something, "Il y a du vent, non ?" / "Is it me, or is it windy?"                                                                                                                                                                                                                                                                                                                                                                           | Pulled in, spins; the background spins with it.                                                                                                                   | Tornadoes |
| switches gravity off             | Floats, cigarette in hand, "Qui a coupé la gravité ?" / "Who turned off gravity?"                                                                                                                                                                                                                                                                                                                                                                      | Unaffected.                                                                                                                                                       | —         |
| presses Rebuild                  | "A bomb. How original.", then a show that varies: a stomp for the letters around him, armfuls of others, the rest carried. Now and then something goes wrong: two letters swapped, one crooked, a stack on his head. More rarely, he whistles and the letters hop home by themselves. Pressed again while he dawdles, he hurries; while he hurries, he throws everything home (a word only under reduced motion). In zero gravity he pushes each home. | Projects a ghost outline of each piece's home.                                                                                                                    | Repairs   |
| leaves him to it, and he slips   | He knocks a piece loose himself: rarely, "Oups. Personne n’a vu." / "Oops. Nobody saw that." He blames nobody.                                                                                                                                                                                                                                                                                                                                         | —                                                                                                                                                                 | —         |
| catches a piece flying home      | Reflex: startled, "Joli réflexe. Maintenant, rends-la." / "Nice catch. Now give it back." Cross the second and the third time in a rebuild, then he lets it go.                                                                                                                                                                                                                                                                                        | —                                                                                                                                                                 | —         |
| keeps the last piece             | Arms crossed, tapping his foot: "Il ne manque que celle-là. Donne." / "Just that one left. Hand it over." Given back, he finishes and has his finale. After 6 s he gives up, says so, and has none.                                                                                                                                                                                                                                                    | —                                                                                                                                                                 | —         |
| wrecks something he just rebuilt | "Sérieusement ?! Je venais de finir ça !" / "Seriously?! I just finished that!"                                                                                                                                                                                                                                                                                                                                                                        | —                                                                                                                                                                 | —         |

Naïa ignores all of it: a bomb throws her and she lands on her feet and licks a paw, she sits calmly in the middle of a tornado, and she floats asleep, curled up, in zero gravity.

Birds fly off when the cursor comes close and scatter at a bomb or a tornado. The planes take no part: no tool reaches the sky.

## Arcs

### Idle life

Ambient behaviours, all giving way to anything the visitor does:

- **Monkey:** smokes, watches the cursor, polishes his sunglasses, does his chores on the content. Now and then he sneezes his cigarette out, which starts the cigarette arc.
- **Naïa:** roams both planes, falls asleep on a content piece (that piece cannot be grabbed while she is on it), pushes a letter off the page now and then, and sometimes takes the monkey's bed.
- **Birds:** land on a letter, the drone or the sleeping monkey's head. The monkey shoos them off the content; Naïa stalks them and never catches one. The magpie goes for shiny things: it can make off with his lighter, and he chases it.
- **Airliners:** cross the sky now and then, high and slow. Sometimes the monkey looks up and follows one.
- **Fighter jets:** by day only, rare, at most once every few minutes. A low pass with a rumble: the content trembles and a crooked piece may fall, the drone wobbles, the birds scatter, the monkey ducks and covers his ears (and may drop his cigarette). Naïa does not even look up.
- **Bedtime:** after a long quiet, the monkey walks into the background, into the house, and goes to sleep. Once the scene is still, the loop stops (see architecture.md, Lifecycle).

### The cigarette

**Built (part 1).** He loses it to a loose piece faster than 7 px per step (one time in two), to a fall onto the floor faster than 10 (six times in ten), or to a sneeze while he is idle (every 45 to 75 s, never in the first interval), and never while he rebuilds, is out of the page or is held. A blast does not make him lose it: it leaves him a burnt stub. The cigarette falls on the page, a small stick with an ember and a wisp of smoke that a bomb nudges and a tornado sweeps up. He cries out, scared for 1.6 s, stands still for 0.7 s (0.9 after a sneeze), looks about for 1.5 s turning every 0.4 s, looks the wrong way first, then walks to it and, if it is over his head, jumps for it. Reached, he says so, lights it with his gold lighter for 1.9 s, and is proud for 1.8 s. A flee, a trip out of the page or a pressed Rebuild, finale included, only delays the search, which goes on afterwards; after 12 s without reaching it (too high, say) he gives up in a puff of smoke and lights another. Measuring the page again gives him his cigarette back.

**Built (part 2).** A press within 22 px of the dropped cigarette takes it in hand, whatever the tool: it follows the cursor and is thrown on release. He is cross for 2.5 s ("Hé ! Rends-moi ça !" / "Hey! Give that back!", "C’est MA clope !" / "That’s MY smoke!", "Tu fumes, toi ?" / "Since when do you smoke?"), skips what remains of the notice and the look, and goes for it faster (4.2 px per step against 3), jumping when it is over his head. Once it comes within 30 px of his head he takes it, says "Ha ! Récupérée." / "Ha! Got it back." or "Trop lent." / "Too slow.", is proud and lights it. If the visitor keeps it 12 s within his reach, always dodging, he gives up as before (a puff of smoke, a new cigarette). Let go and lying again, the search goes on with 12 s of its own.

**Built (part 3).** Held higher than he can jump (some 355 px over the floor: his height, his highest jump and the snatch) for 8 s without a break, he turns super-monkey: "Tu l’auras voulu." / "You asked for it.", once he is back on his feet, a cape and a badge in 1.6 s, then he flies at the cigarette, faster and faster, through the page and wherever it goes, until he has it: the pieces he meets as he takes off only give, those he strikes at full speed come loose. A moment within his reach starts the 8 s again. He drops back to the floor and lights it as after any search. Let go of while he comes, it is picked up where it lies. A bomb ends the form, and 8 s more of the same bring it back. While it is held up there he never gives up. Under reduced motion and on a weak device he doesn't fly: he gives up after 12 s as before.

### Patience

One meter ties the escalation together. Annoyances fill it: grabbing him, waking him, wrecking a fresh rebuild, keeping his cigarette, bombing in a row. Leaving him alone drains it.

| Level   | How it shows                                                                             |
| ------- | ---------------------------------------------------------------------------------------- |
| Calm    | Normal lines, rebuilds lazily when he starts on his own.                                 |
| Annoyed | Cross face, sharper lines.                                                               |
| Fed up  | Leaves in the car (below).                                                               |
| Rage    | Transforms (gold fur, red eyes), charges, and fires the beam that blasts the page apart. |

### Leaving in a huff

He walks to his car and drives out of frame: "Je rentre. Appelle-moi quand t'as fini." / "I'm going home. Call me when you're done." Naïa sometimes rides along. The page stays as it is. After a while he drives back to peek ("C'est fini ? Il y a un bouton Reconstruire, tu sais." / "Are you done? There's a Rebuild button, you know."); pressing Rebuild brings him back with a honk.

### The beam-up

The drone fetches him and lowers him back with its beam: after a rage, or when he falls asleep in the foreground instead of the house.

## The director panel

The panel that fires any event or behaviour on demand, built for development, ships in production as an easter egg.

- **Built so far:** the development version, a plain panel in development builds only (see architecture.md, The behaviour engine). The easter-egg version below comes later, on the same engine.
- **Where:** behind a maintenance hatch on the drone, opened by clicking or tapping the small screw beside it.
- **Found:** the monkey rushes over: "Hé hé hé, touche pas à ça, c'est pour le développement !" / "Hey hey hey, don't touch that, it's for development!" A beat later he gives up ("Bon… mais tu dis rien à personne." / "Fine… but you didn't see this.") and the panel opens.
- **Used:** whatever the visitor fires, he reacts as if it were real, with a line now and then about cheating.
- **Local only:** events fired from the panel never reach the shared counters and never go over the network to other players.

## Open points

- Patience as the backbone of the escalation, as above?
- Pure sandbox, or something to discover (hidden reactions counted somewhere)? Proposed: sandbox.
- After the rage beam: does he rebuild, or does the drone fetch him and the visitor rebuild?
- Does Naïa ever "speak" (a "Mrrp" bubble), or stay silent like the drone?

## Decisions

- **The content is a real website, the background a hologram.** The page stays readable and accessible whatever happens, and the fiction explains why the background can vanish while the content only breaks.
- **The drone is the source of the hologram**, over a stage rig or a pillar from orbit: it is a character the gags can use, and it only takes the top of the page. The study is in `design/scene/`.
- **One voice.** Only the monkey talks; the drone and Naïa act. It keeps the copy to one character in two languages.
- **The owner's real surroundings.** His car, his cat, the air route above his home and the fighter jets that pass make the scene his rather than a generic playground. The car is drawn without its badge, as the special forms carry no franchise marks.
- **The sky is France's, not the visitor's.** Everyone sees the same scene, at the same moment. The visitor's own clock would show a night to nobody who visits by day, which is when most do.
- **The sun's times come from the date, on the server.** PHP computes them (`date_sun_info`), so there is no table, no request and one computation: the client only counts down. It trusts the visitor's clock from then on, as a page restored from the browser's history says nothing true about the present. Rejected: fixed hours, wrong by hours in June or in December, and the same computation in TypeScript, for a first paint that would still need the server's.
- **No tool reaches the planes.** Bombing or throwing things at aircraft, airliners above all, is not a joke the page makes.
- **The director panel ships, local only.** One tool serves development and makes a reward for the curious. Keeping its events off the counters and the network means a visitor can't inflate the shared numbers or spam other players with it.
- **Naïa is invincible.** A character the visitor cannot break gives the monkey something to protect, and the page a constant amid the chaos.
