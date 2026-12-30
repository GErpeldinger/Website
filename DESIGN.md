---
name: Guillaume Erpeldinger
description: A real, readable page that doubles as a playable 2D scene, on a flat night-dark stage.
colors:
  bg: '#15171b'
  ground: '#0f1114'
  panel: '#1d2026'
  line: '#343943'
  fg: '#f5f5f5'
  muted: '#c3c7cf'
  accent: '#47bdf4'
  on-accent: '#06202e'
  accent-tint: '#2a3f4e'
  hat: '#f4b547'
  on-hat: '#2b1e04'
  scorch: 'rgb(0 0 0 / 80%)'
  spark-hot: '#ffd166'
  spark-warm: '#ff6b4a'
  blast-flash: '#fff0d2'
  blast-ring: '#ffe1aa'
  blast-ember: '#ffc35a'
  tornado: '#c3cddc'
  field-line: '#848b98'
  wrong: '#ff9b8a'
typography:
  display:
    fontFamily: "'Baloo 2', ui-rounded, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: 'clamp(50px, 8.6vw, 118px)'
    fontWeight: 800
    lineHeight: 0.96
    letterSpacing: '-0.02em'
  headline:
    fontFamily: "'Baloo 2', ui-rounded, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: 'clamp(26px, 3.2vw, 40px)'
    fontWeight: 700
    lineHeight: 1.1
  lead:
    fontFamily: "'Baloo 2', ui-rounded, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: 'clamp(20px, 2.2vw, 28px)'
    fontWeight: 400
    lineHeight: 1.5
  title:
    fontFamily: "'Baloo 2', ui-rounded, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: '18px'
    fontWeight: 700
    lineHeight: 1.5
  body:
    fontFamily: "'Baloo 2', ui-rounded, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: '18px'
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "'Baloo 2', ui-rounded, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: '15px'
    fontWeight: 700
    lineHeight: 1.25
  caption:
    fontFamily: "'Baloo 2', ui-rounded, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: '13px'
    fontWeight: 400
    lineHeight: 1.25
rounded:
  s: '10px'
  m: '12px'
  round: '50%'
spacing:
  3xs: '2px'
  2xs: '4px'
  xs: '8px'
  s: '10px'
  m: '16px'
  l: '24px'
  xl: '32px'
  2xl: '48px'
components:
  pill:
    backgroundColor: '{colors.panel}'
    textColor: '{colors.fg}'
    rounded: '{rounded.s}'
    padding: '2px 16px'
    height: '44px'
  pill-hover:
    textColor: '{colors.accent}'
  card:
    backgroundColor: '{colors.panel}'
    textColor: '{colors.fg}'
    typography: '{typography.body}'
    rounded: '{rounded.m}'
    padding: '10px 16px'
    width: '360px'
  board:
    backgroundColor: '{colors.ground}'
    textColor: '{colors.fg}'
    rounded: '{rounded.s}'
    padding: '10px 16px'
    width: '360px'
  photo:
    backgroundColor: '{colors.panel}'
    rounded: '{rounded.round}'
    size: '124px'
  dock:
    backgroundColor: '{colors.panel}'
    rounded: '{rounded.m}'
    padding: '8px'
  dock-tool:
    textColor: '{colors.fg}'
    typography: '{typography.label}'
    rounded: '{rounded.s}'
    padding: '0 10px'
    height: '44px'
  dock-tool-hover:
    backgroundColor: '{colors.line}'
  dock-tool-selected:
    backgroundColor: '{colors.accent}'
    textColor: '{colors.on-accent}'
  dock-tool-switch-on:
    backgroundColor: '{colors.accent-tint}'
    textColor: '{colors.accent}'
  dock-tool-action:
    backgroundColor: '{colors.hat}'
    textColor: '{colors.on-hat}'
  dock-tool-action-hover:
    backgroundColor: '{colors.fg}'
    textColor: '{colors.on-hat}'
  bubble:
    backgroundColor: '{colors.fg}'
    textColor: '{colors.bg}'
    typography: '{typography.label}'
    rounded: '{rounded.m}'
    padding: '8px 10px'
    width: '240px'
---

# Design System: Guillaume Erpeldinger

## Overview

**Creative North Star: "The Night Workshop"**

A dark bench after hours. The light comes from a screen (the cyan of the name and the selected tool) and from a gold Zippo (the board, the Rebuild key); a monkey in a hoodie smokes at the edge of the floor. The room is quiet so that what happens in it can be loud.

The content is a calm frame for a loud toy. Pills, the card, the board and the dock are flat panels with thin borders, a single rounded typeface and very little colour: they stay readable whatever is thrown at them. All the noise belongs to the game layer: the monkey's poses and lines, the sparks, blasts, scorch marks and the tornado. Density is low, two columns hanging above a ground strip, and nothing on the page asks for attention except the name.

Behind the content, a drone projects a hologram: a house and its garden, drawn in lines and dots of blue light, with a part of their own colors ([docs/hologram.md](docs/hologram.md)). It dims behind the text and stops at the road. It is decoration: without it the page is complete.

**Key Characteristics:**

- Night-dark, flat, tonal: no shadows anywhere.
- One typeface, Baloo 2, from 13 px captions to a 118 px name in weight 800.
- Two solid fills only: cyan for the visitor's selected tool, gold for the monkey's Rebuild. A page without the game may give the gold to its one action.
- Thin 1 px steel borders on panels; a 2–4 px coloured border marks the two signature pieces (the photo and the board).
- Content always legible; effects live under it or around it, never across it.

## Colors

A cool, near-black stage lit by one cyan and one gold, with a hot effects palette that only the game uses.

### Primary

- **Screen-Light Cyan** (`accent`): the name, the photo's ring, the focus ring, the hovered link pill and the selected dock tool. It is the light of the page; on a fill it takes **Deep Cyan Ink** (`on-accent`) as its text. Its tint, **Cyan Glow** (`accent-tint`, 22% cyan into Bench Slate), lights a switch that is on.

### Secondary

- **Zippo Gold** (`hat`): the live board's border and title, and the Rebuild key, the one action that is the monkey's rather than the visitor's. On a fill it takes **Umber Ink** (`on-hat`).

### Tertiary (effects only)

- **Fuse Spark** (`spark-hot`) and **Ember Orange-Red** (`spark-warm`): the bomb's fuse and its sparks.
- **Blast Flash** (`blast-flash`), **Blast Ring** (`blast-ring`) and **Blast Ember** (`blast-ember`): the explosion's flash, its ring and its particles.
- **Dust Grey** (`tornado`): the tornado's dashed funnel.
- **Scorch** (`scorch`): a bomb's mark, a radial fade to transparent, painted under the content.
- **Cracks** (`muted`): what a piece stuck in the side of the page does to it, thin broken lines and three falling splinters, painted under the content.

### Neutral

- **Workshop Night** (`bg`): the page.
- **Floor Black** (`ground`): the ground strip, the live board's inside, and the `html` background a phone's toolbar reveals.
- **Bench Slate** (`panel`): pills, the card, the dock, the photo, the director panel.
- **Steel Seam** (`line`): every 1–2 px border, the ground's edge and its dashed line, the hover fill of a dock tool.
- **Chalk** (`fg`): text, and the speech bubble's fill.
- **Ash** (`muted`): the greeting, the board's labels and note.

### By time of day

The sky behind the page is France's of the moment, and what sits right on it follows. Panels, the board, the dock and the monkey never change.

- **Night:** near-black with a few stars. The name and the photo's ring in Screen-Light Cyan, the greeting in Ash, the road in Floor Black.
- **Dusk:** indigo to orange, a glow low on the right. The name and the ring turn to a paler cyan (`#8fd9ff`), the greeting to a warm white (`#e6e4f0`), the road to a violet black.
- **Day:** deep blue to pale, a flat sun and flat clouds. The name, the greeting and the ring are white, the road is grey.

An airliner crosses it now and then, small and high, over the greeting: white with a trail by day, warm with its lights on by dusk, its lights alone by night. By day, rarely, a grey jet, sometimes two, climbs across it in a second.

They are their own tokens (`name`, `greeting`, `photo-ring`, `focus`, `road`, `road-edge`), which the night sets from the palette above. The focus ring is white by dusk and by day.

### Named Rules

**The Token-Only Rule.** Every raw colour, length or font lives in `assets/styles/tokens.css`; a block file never holds a hex value. The monkey's own art (`assets/game/look/monkey.svg`) is the one exception, and its burnt state still goes through `--monkey-burnt-*` tokens.

**The Clear-Text Rule.** No cloud, sun or bright patch of sky may pass behind the text that sits on it: the deep part of each sky is at the top, where the text is, and the end-to-end tests measure it.

**The Two Fills Rule.** Only two things on the page are solid colour: the selected tool (cyan) and Rebuild (gold), or a page's one action where there is no game. A page without the game has neither, and may give the gold to the one thing it is for: the way out of an error page, Send on the contact form. Everything else is a slate panel with a border; colour elsewhere is a ring, a border or text. A switch that is on (Zero gravity) is lit by the Cyan Glow tint inside a cyan border, never the solid fill.

**The Warm-Is-Real Rule.** The monkey and what he holds stay warm (fur, ember, gold lighter) against the cyan hologram. He never takes cyan, except the rage beam, which is the hologram's own light. Content keeps its own palette and is neither.

## Typography

**Display Font:** Baloo 2 (with ui-rounded, system-ui, -apple-system, Segoe UI, sans-serif)
**Body Font:** Baloo 2
**Label Font:** Baloo 2

**Character:** One soft, round, heavy-shouldered family does everything. It reads friendly and toy-like at the top (the name could be picked up) and plain and legible at body size, which is what lets sober copy sit next to a cartoon monkey.

Self-hosted woff2, latin subset, three weights (400, 700 and 800, 55 KB in all), `font-display: swap`. A page downloads those it uses; a fourth costs 18 KB before the text has its shape.

### Hierarchy

- **Display** (800, clamp(50px, 8.6vw, 118px), 0.96, -0.02em): the name only, in cyan, one word per line, never broken inside a word. Each letter is a physics piece.
- **Headline** (700, clamp(26px, 3.2vw, 40px), 1.1): the role line.
- **Lead** (400, clamp(20px, 2.2vw, 28px)): the greeting above the name, in Ash.
- **Title** (700, 18px): section headings such as the board's, in gold there.
- **Body** (400, 18px, 1.5; 1.35 in the card): the intro and running text.
- **Label** (700, 15px, 1.25): dock tools and the speech bubble; the board's labels at 400.
- **Caption** (400, 13px, 1.25): the board's note, the director panel.

### Named Rules

**The One Family Rule.** No second typeface. Hierarchy comes from size and three weights (400, 700, 800), never from a new family.

**The Heavy Name Rule.** Weight 800 belongs to the name. Nothing else on the page is that heavy.

**The Tabular Count Rule.** Live numbers use `font-variant-numeric: tabular-nums` so a counter never jitters as it climbs.

## Layout

The page is a stage, `min-height: 100svh`, with the content above a ground strip (92 px, 84 px from 860 px down) that runs the full width at the bottom. A fifth of the free height goes above the content and the rest below it, where the hologram shows (on a short phone all of it goes below); on a page with none, nothing moves. Content sits in a centred container of at most 1180 px, two columns (1.55fr and 0.85fr, the second at least 260 px) with a 32 px row and 48 px column gap; from 860 px down it collapses to one column, as wide as its widest piece and centred, with a 16 px row gap (10 px on a short phone) and tighter stacks. The side panels (card, board) cap at 360 px.

Four layout primitives place things and style nothing: a stack (16 px gap, children as wide as their content), a cluster (wrapping row, 10 px gap), an aside (the photo above the intro; beside it from 860 px down, where height is scarce) and the two-column stage. Spacing steps are 2, 4, 8, 10, 16, 24, 32 and 48 px.

The dock is fixed 16 px above the bottom edge (or above the bar of the phone, if that is higher), centred, over the ground strip. Above 860 px its tools show icon and label; below, icon only, the label kept for screen readers. A focused link scrolls clear of it (`scroll-padding-bottom`).

**A low page**, from 640 px wide and up to 500 px high (a phone held sideways, or a window as flat), holds everything on one screen, down to 290 px high: the two columns of the desktop at the top, tightened (6 px in a stack, the name from 32 to 66 px by the height), the dock as a column at the right edge, 44 px tools with their icon only, and a road of 20 px plus the bar of the phone. Under 740 px the photo (72 px instead of 88) stands over the intro, and the board has two counters a line. The page has a sun and a cloud of its own, smaller, clear of the text.

Every page is drawn under the notch of a phone (`viewport-fit=cover`), and its text, its tools and the monkey at rest stay clear of it (`--safe-left`, `--safe-right`, `--safe-bottom`).

### Named Rules

**The Ground Line Rule.** Content hangs above the ground strip and stops the monkey's height plus 10 px above it, so the standing monkey never covers a line. The strip holds only the dock, the monkey and whatever falls there.

**The 44 Rule.** Every pressable thing (pill, dock tool, director toggle) is at least 44 by 44 px.

## Elevation & Depth

Flat by construction: there is no `box-shadow` or drop shadow in the system. Depth is tonal, in three steps (Floor Black under Workshop Night under Bench Slate), plus thin Steel Seam borders. Stacking is explicit: the backdrop, the ground and scorch marks paint behind the content; a held piece rises above its neighbours; the dock, the bubble and the director panel sit on top.

### Named Rules

**The No-Shadow Rule.** Surfaces are flat at rest and in every state. A state shows as a fill, a border or a text colour change, never as lift.

**The Under-the-Text Rule.** Effects that mark the page (scorch, cracks) paint below the content and never dim the text.

## Shapes

Gently rounded rectangles throughout: 10 px for small pieces (pills, dock tools, the board, the director panel) and 12 px for containers (the card, the dock, the bubble). The one circle is the photo, a 124 px disc (112 px from 860 px down) with a 4 px cyan ring. Borders are 1 px Steel Seam on panels, 2 px for the two signature borders (the board's gold, the ground's edge). The ground carries a dashed line (28 px dash, 28 px gap, 4 px high) just under its edge.

## Components

### Link pills

Quiet until touched.

- **Shape:** gently rounded (10px), at least 44 px high, 16 px side padding.
- **Default:** Bench Slate fill, 1 px Steel Seam border, Chalk text at body size, bold, no underline.
- **Hover / Focus:** text and border turn Screen-Light Cyan over 200 ms. Hover only where hovering exists (`@media (hover: hover)`), so it never sticks after a tap.

### Small print

The link to the legal page, at the end of the row of pills: a 13 px underlined link in the greeting's colour, 44 px high, without a panel. It is no piece of the game: nothing moves it, and it opens whatever tool is in hand (`data-out-of-play`). A fallen piece can still cover it. On the narrowest phones it takes two lines rather than a row of its own.

### Document

A page of text (the legal page): one Bench Slate panel with a 1 px Steel Seam border and 12px corners, at most 720 px wide, so that no sky passes behind the words. A pill leads back to the home page, the title is a Headline in the colour of the name, the sections are a Title and Body paragraphs. No game and no hologram; the monkey only signs at the bottom, with the icon of the tab.

### Contact form

On a Document. One field under the other, each with its label above in bold.

- **Field:** Floor Black inside, 10px corners, at least 44 px high, a 1 px border light enough to be seen on the panel (`field-line`, 3:1).
- **Mistake:** in words under the label, after a `!`, in a soft red (`wrong`) that nothing else uses. One that concerns the whole form is above the fields, in a 2 px frame of that red. The first of them has the focus when the page shows.
- **Button:** a pill in Zippo Gold with Umber Ink, 8.9:1: sending is what the page is for, and the way back stays a slate pill.
- **Sent:** the monkey has folded the message into a paper plane, Chalk and Ash, on a dotted trail. It doesn't move.

### Card

- **Corner Style:** 12px.
- **Background:** Bench Slate with a 1 px Steel Seam border.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Internal Padding:** 10 px by 16 px; body text at 1.35 line height; at most 360 px wide.

### The live board

What visitors have done to the site, counted live. It has two looks of the same size: a gold box on the page, and a panel of the hologram's light while the hologram is there (`data-projected`).

- **Shape:** 10px corners, 2 px Zippo Gold border, Floor Black inside, at most 360 px wide.
- **Projected:** no box, only the corners of a frame in Beam (`beam`), over a dark haze (`haze`) that keeps the text readable by day. Title in Beam, labels and note in its soft tint, values almost white. It fades from one look to the other in 0.7 s.
- **On a phone** (up to 860 px): two counters a line, the label over the value, which leaves the house its room.
- **On a short phone** (up to 480 px wide and 780 px high): the four counters on one line, their labels at 13 px, and the note only read out by a screen reader. About half as high (83 px instead of 158), so the roof of the house shows. Five digits a counter fit at 320 px, six from 360 px: a longer number overflows.
- **On a low page:** the four counters on one line as well, or two lines of two under 740 px, the label and the value side by side; at most 360 px wide.
- **Content:** a title, then one counter a line, its label at the left and its value at the right (Ash labels at 15 px, Chalk values at 18 px bold, tabular, grouped as the language does), 2 px apart, then a 13 px Ash note. A number of any length fits its line, so none changes the board's height (but on a short phone).
- **Change:** a value that goes up flashes in the color of the title and swells by a fifth for 450 ms, from its outer edge. Under reduced motion only the text changes. No screen reader announces it; a counter without a value shows a dash and says so in hidden text.

### The dock

The visitor's remote: plain buttons, not part of the scene.

- **Shape:** a Bench Slate strip, 12px corners, 1 px Steel Seam border, 8 px padding and gap. Hidden until the game runs.
- **Tool:** transparent, 44 px minimum, 10px corners, icon plus 15 px bold label (icon only below 861 px).
- **Hover:** Steel Seam fill over 150 ms, where hovering exists.
- **Selected:** Screen-Light Cyan fill, Deep Cyan Ink text (`aria-pressed`).
- **Switch on (Zero gravity):** Screen-Light Cyan text and 1 px border on Cyan Glow, never the solid fill: it is a state of the world, not the selected tool.
- **Rebuild:** always Zippo Gold fill, Umber Ink text; its hover turns Chalk.
- **Focus:** 2 px cyan outline, 2 px offset.
- **Forced colors:** backgrounds and tints vanish, so the selected tool is a Highlight fill with HighlightText, a switch that is on a 3 px Highlight border, and Rebuild has a ButtonText border. The focus ring is a CanvasText outline, the only state drawn as a ring. Hover underlines the label and dashes the border, keeping its colour and width, so nothing resizes and icon-only tools still show it. The selected tool has no icon-only cue, since a dashed border vanishes on its Highlight fill: a trade-off, as WCAG doesn't require hover feedback and touch devices don't match `(hover: hover)`.
- Under reduced motion the Tornado tool is not offered.

### The photo

A 124 px disc, Bench Slate, 4 px cyan ring. It holds the owner's portrait, a pen and watercolour drawing whose violet and teal stay inside the ring.

### The speech bubble

The monkey's voice. A Chalk bubble with Workshop Night text, 15 px bold, 12px corners, at most 240 px wide. It is always in the page and empty when he is silent, fading in over 120 ms (no fade under reduced motion).

### The monkey

The one warm, drawn thing on the page: a 56 × 72 vector character shown 72 px tall, warm grey fur, a dark `>_` hoodie, sunglasses with two white dots, an orange ember and a gold lighter. States are data attributes (`data-pose`, `data-mood`, `data-facing`, `data-walking`, `data-cigarette`), every animation is a CSS transform, and none runs under reduced motion. His design and rules are in [docs/monkey-art.md](docs/monkey-art.md).

### Focus

One focus style everywhere: a 2 px Screen-Light Cyan outline with a 2 px offset.

## Do's and Don'ts

### Do:

- **Do** take every colour, length and font from `tokens.css`, and name new tokens by role.
- **Do** keep surfaces flat: tone (Floor Black, Workshop Night, Bench Slate) and 1 px Steel Seam borders carry the depth.
- **Do** reserve solid fills for the selected tool (cyan) and Rebuild (gold).
- **Do** make every pressable thing at least 44 by 44 px, and guard every hover with `@media (hover: hover)`.
- **Do** express state through data attributes (`data-state`, `data-pressed`, `data-mood`), never modifier classes.
- **Do** turn every animation off under `prefers-reduced-motion`, keeping positions and poses.
- **Do** keep the monkey and his props warm, and give the hologram the cyan.

### Don't:

- **Don't** add a `box-shadow`, glow or lift to a content surface.
- **Don't** add a second typeface, or use weight 800 on anything but the name.
- **Don't** let an effect cross the content's text: marks paint under it, and the content never sways, glitches or blurs.
- **Don't** put a hex value in a block file.
- **Don't** colour the monkey cyan, except the rage beam.
