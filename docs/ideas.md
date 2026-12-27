# Ideas

Not planned work. An idea moves to [todo.md](todo.md) once decided.

## Undecided choices

- How players join a session: private links shared with friends (simpler to secure) or open sessions any visitor can join.
- Session lifetime: closed when everyone has left, or after a fixed time. No history kept either way.
- Whether a wrecked page stays wrecked across navigation (recommended: rebuild it).
- Page navigation with Turbo, where the group follows the host between pages.
- What future pages hold: notes or articles, a page about the old site, a "now" page.
- A link to the public EVS front office.
- Phones: a composition that fits one screen. With the placeholders the page fits from about 770 px of height; on a shorter screen (a phone with its browser's bars shown) or with a longer intro it scrolls, the fixed dock covers the board on first view, and the monkey is below the fold.

## The monkey

- **How he moves through the page, designed as one topic:**
  - One collision rule for walking, jumping, falling and flying: when he breaks a piece, passes it or lands on it. Today his jumps knock pinned pieces loose, and super-monkey flies in front of the page without touching any, which looks odd.
  - Moving like a real monkey: jumping onto pieces, grabbing hold of them, climbing (hanging and climbing are already in [interactions.md](interactions.md)). It needs that rule first, since a hard landing frees the piece he would hold.
  - A rubber form, as an alternative to super-monkey: arms that stretch to snatch the cigarette, or to fling him across the page. A trope, with no franchise names or marks ([monkey-art.md](monkey-art.md)).
- When fallen pieces are in his way to the cigarette, he puts them back in place on the spot, then goes on. Today he walks through them. It would also give him back the holds he climbs by ([todo.md](todo.md), his next moves).
- Idle life: smoke rings, polishing his sunglasses, sitting on a word with his legs dangling, watching the cursor, straightening a slightly crooked letter, checking the time.
- A hammock strung between two elements as his bed.
- Ghost monkeys for other players' cursors in multiplayer.
- A life in the projected house, for later: he goes in by the front door to sleep, take a shower, watch TV or sit at the computer. Seen from outside through the windows: a light that goes on in the room he is in, his shadow behind the curtain, the blue flicker of a screen, steam on the glass. A bomb, or a cigarette taken from him, brings him out. The drone going out leaves him standing where the house was, in whatever he was doing. Each room has its gag for that moment:
  - The shower: he stands there bare and wet, a block of coarse pixels over his hips, covers himself, shouts at the visitor and runs for cover behind the nearest piece or a towel. Played for laughs, like an old cartoon.
  - The bed: he drops with it, still asleep, then wakes up furious ([interactions.md](interactions.md)).
  - The TV or the computer: he sits on nothing for a second, the remote or the mouse in hand, then falls.
- After the burnt line "That was my last cigarette.", he takes his car to go and buy cigarettes. It ties in with the planned car, and perhaps with the cigarette arc.
- In a multiplayer session, players' screens differ in size: he can walk off a smaller screen while the player with the largest one still sees him, and comments on the small-screen player.
- Remarks when the page size changes: the visitor resizes the window, or opens the developer tools.

## The hologram

- The live stats projected by the drone as part of the scene, in place of the board, which takes too much room. The figures would go out when the drone falls, so they stay in the HTML for a screen reader and for a browser without the game; the page loses a heavy piece to throw, and the `boardGrab` line with it.
- Several scenes the drone switches between: a scene is data (its shapes, and the spots where the monkey can stand), the projector is shared.

## The dock

- Rework it once the hologram and the drone are in: it was drawn for five tools and will have more to offer.
- A button that shows and hides the projected stats.
- More interactions. Candidates: the time of day, the scene the drone projects, the monkey's own tools. A phone's width only takes five icons, so the rework decides first what stays in sight and what goes behind one button.

## Physics

- The physics steps at a fixed 60 Hz with no interpolation between steps, so a piece may judder on a 144 Hz screen. Interpolating the drawn position between the last two steps would fix it.

## For developers

- Find the tests that detect nothing the others miss: Stryker with `disableBail` lists every test that kills each mutant. Slow, so folder by folder, and each candidate is read before it goes: some describe a behaviour worth stating.
- `curl erpeldinger.fr` answers a clean text version of the page.
- A short message in the browser console.
- A "served in N ms" line in the footer.
