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
    fontSize: '85px'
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
    backgroundColor: '{colors.card-blue}'
    textColor: '{colors.card-ink}'
    rounded: '{rounded.s}'
    width: '51px'
    height: '44px'
  figure:
    textColor: '#7fdcff'
    typography: '{typography.title}'
  dock-tool:
    textColor: '{colors.fg}'
    fontSize: '19px'
    fontWeight: 700
    padding: '0 12px'
    height: '46px'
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

A dark bench after hours. The light comes from a screen (the cyan of the name) and from a gold Zippo (the contact card); a monkey in a hoodie smokes at the edge of the floor. The room is quiet so that what happens in it can be loud.

The content is a calm frame for a loud toy. The name, the role, and three cards: a single rounded typeface and few colours, which stay readable whatever is thrown at them. All the noise belongs to the game layer: the monkey's poses and lines, the sparks, blasts, scorch marks and the tornado. Density is low, a few words in the sky over a house and a road, and nothing on the page asks for attention except the name.

Behind the content, a drone projects a hologram: a house and its garden, drawn in lines and dots of blue light, with a part of their own colors ([docs/hologram.md](docs/hologram.md)). It dims behind the text and stops at the road. It is decoration: without it the page is complete, and a device that can't show it has the same picture, still.

**Key Characteristics:**

- Flat: nothing floats, and only the cards have an edge under them.
- One typeface, Baloo 2, from 13 px captions to the name in weight 800, as large as the page lets it.
- The tools are signs on the road, not a panel over it.
- Thin 1 px steel borders on panels.
- Content always legible; effects live under it or around it, never across it.

## Colors

A cool, near-black stage lit by one cyan and one gold, with a hot effects palette that only the game uses.

### Primary

- **Screen-Light Cyan** (`accent`): the name, the role, the focus ring, and the hovered link pill. It is the light of the page.

### Secondary

- **Zippo Gold** (`hat`): a page's one action. On a fill it takes **Umber Ink** (`on-hat`).
- **The three cards** (`card-blue`, `card-pale`, `card-gold`): the colours of the site's own hand, the cyan of the name, white (paler at night) and the gold, with **Card Ink** (`card-ink`) on them.

### Tertiary (effects only)

- **Fuse Spark** (`spark-hot`) and **Ember Orange-Red** (`spark-warm`): the bomb's fuse and its sparks.
- **Blast Flash** (`blast-flash`), **Blast Ring** (`blast-ring`) and **Blast Ember** (`blast-ember`): the explosion's flash, its ring and its particles.
- **Dust Grey** (`tornado`): the tornado's dashed funnel.
- **Scorch** (`scorch`): a bomb's mark, a radial fade to transparent, painted under the content in a layer at 70%, and gone within 13 s.
- **Cracks** (`muted`): what a piece stuck in the side of the page does to it, thin broken lines and three falling splinters, painted under the content.

### Neutral

- **Workshop Night** (`bg`): the page.
- **Floor Black** (`ground`): the contact form's fields and the `html` background a phone's toolbar reveals.
- **Bench Slate** (`panel`): pills, the pages of text, the director panel.
- **Steel Seam** (`line`): every 1–2 px border, the road's edge and its dashed line at night.
- **Chalk** (`fg`): text, and the speech bubble's fill.
- **Ash** (`muted`): the secondary text of the pages.

### By time of day

The sky behind the page is France's of the moment, and what sits right on it follows. Panels and the dock never change, and the monkey only takes the light of the hour on his hair and his sleeves.

- **Night:** near-black with a few stars. The name and the role in Screen-Light Cyan, the road in Floor Black.
- **Dusk:** indigo to orange, a glow low on the right. The name and the role turn to a paler cyan (`#8fd9ff`), the road to a violet black.
- **Day:** deep blue to pale, a flat sun and flat clouds. The name and the role are white, the road is grey, dark enough for the white of the tools (4.7:1).

An airliner crosses it now and then, small and high, over the name: white with a trail by day, warm with its lights on by dusk, its lights alone by night. By day, rarely, a grey jet, sometimes two, climbs across it in a second.

They are their own tokens (`name`, `focus`, `road`, `road-edge`, `sign`, `card-pale`, `notice-ink`, `notice-front`), which the night sets from the palette above. The focus ring is white by dusk and by day.

### Named Rules

**The Token-Only Rule.** Every raw colour, length or font lives in `assets/styles/tokens.css`; a block file never holds a hex value. The monkey's own art (`assets/game/look/monkey.svg`) is the one exception, and its burnt state still goes through `--monkey-burnt-*` tokens.

**The Clear-Text Rule.** No cloud, sun or bright patch of sky may pass behind the text that sits on it: the deep part of each sky is at the top, where the text is, and the end-to-end tests measure it.

**The One Action Rule.** A page without the game may give a gold fill to the one thing it is for: the way out of an error page, Send on the contact form. The tools of the game have no fill: a dash of paint says which one is in hand.

**The Warm-Is-Real Rule.** The monkey and what he holds stay warm (fur, ember, gold lighter) against the cyan hologram. He never takes cyan, except the rage beam, which is the hologram's own light. Content keeps its own palette and is neither.

## Typography

**Display Font:** Baloo 2 (with ui-rounded, system-ui, -apple-system, Segoe UI, sans-serif)
**Body Font:** Baloo 2
**Label Font:** Baloo 2

**Character:** One soft, round, heavy-shouldered family does everything. It reads friendly and toy-like at the top (the name could be picked up) and plain and legible at body size, which is what lets sober copy sit next to a cartoon monkey.

Self-hosted woff2, latin subset, three weights (400, 700 and 800, 55 KB in all), `font-display: swap`. A page downloads those it uses; a fourth costs 18 KB before the text has its shape.

### Hierarchy

- **Display** (800, 85 px on a page of 1280 by 800, 0.96): the name only. One line on a wide page, two on the others, and never broken inside a word. Each letter is a physics piece, and an i is two: a stem and its dot.
- **Headline** (700, 38 px on that page, 1.05): the role. The title of a page of text is one too, clamp(26px, 3.2vw, 40px).
- **Title** (700, 18px): section headings.
- **Body** (400, 18px, 1.5): running text.
- **Label** (700, 15px, 1.25): the speech bubble, and the dock tools at 19 px.
- **Caption** (400, 13px, 1.25): the legal notice, the director panel.

### Named Rules

**The One Family Rule.** No second typeface. Hierarchy comes from size and three weights (400, 700, 800), never from a new family.

**The Heavy Name Rule.** Weight 800 belongs to the name. Nothing else on the page is that heavy.

**The Tabular Count Rule.** Live numbers use `font-variant-numeric: tabular-nums` so a counter never jitters as it climbs.

## Layout

The home page is a picture with a few things placed in it, not a column of text: each has its place in the tokens (`--first-x`, `--cards-y`…), a line of text by its baseline. Its three compositions:

- **A wide page** (over 860 px and at least as wide as high): the name on one line at the top left, the role under its first word, the cards after the role. It is drawn on 1280 by 800 px and grows with the window, as large as it fits; the width that is left goes to both sides, a part of the height above the name.
- **A page higher than wide** (over 860 px): the name on two lines, the second one further right and the role under it, the cards at the right. All of it follows the width, from a page of 887 px.
- **A phone** (up to 860 px): the same two lines, the second one against the right edge, then the role and the cards one under the other. The name is 15.5 % of the width, 60 px at most, in a column of 480 px. Under about 790 px high the lines come closer, little by little, so that the cards leave the birds of the power line and a row of figures their height over the wire. Up to 600 px high the name is 46 px.

Its height is that of the window, and never under 540 px on a phone, where it then scrolls. A press goes through the page where it is empty. The pages of text are a panel of at most 720 px. Spacing steps are 2, 4, 8, 10, 16, 24, 32 and 48 px.

The road is 104 px high under the line he walks on (112 px on a phone, where the thumb and the bar are), and goes on for 22 px behind his feet, over the foot of the hologram: he walks on it, not on its edge. The tools stand on it, centred, 27 px above the bottom of the page or over the bar of the phone (`blocks/dock.css`). They belong to the road: on a page higher than its window, one scrolls down to them.

**A low page**, from 640 px wide and up to 500 px high (a phone held sideways, or a window as flat), holds everything on one screen, down to 290 px high: the name on two lines of 46 px, the second one beside the end of the first, the role under it, the cards at the right, the dock as a column of icons at the right edge, and a road of 20 to 46 px by the height, plus the bar of the phone. Under 740 px the cards stand beside the role. The page has a sun and a cloud of its own, smaller, clear of the text.

Every page is drawn under the notch of a phone (`viewport-fit=cover`), and its text, its tools and the monkey at rest stay clear of it (`--safe-left`, `--safe-right`, `--safe-bottom`).

### Named Rules

**The Ground Line Rule.** Content hangs above the road, higher than the monkey is tall, so the standing monkey never covers a line. The road holds only the dock, the monkey and whatever falls there.

**The 44 Rule.** Every pressable thing (pill, card, dock tool, legal notice, director toggle) is at least 44 by 44 px.

## Elevation & Depth

Flat by construction: the one `box-shadow` of the system is the edge under a card, hard and 2 px, by which one tells three cards apart. Depth is tonal, in three steps (Floor Black under Workshop Night under Bench Slate), plus thin Steel Seam borders. Stacking is explicit: the backdrop, the ground and scorch marks paint first, then the legal notice and what is behind the content, then the content; a held piece rises above its neighbours; the dock, the bubble and the director panel sit on top.

### Named Rules

**The No-Shadow Rule.** Surfaces are flat at rest and in every state. A state shows as a fill, a border or a text colour change, never as lift.

**The Under-the-Text Rule.** Effects that mark the page (scorch, cracks) paint below the content and never dim the text.

## Shapes

Gently rounded rectangles throughout: 10 px for small pieces (pills, cards, the director panel) and 12 px for containers (a page of text, the bubble). The circles are the dots of the two i. Borders are 1 px Steel Seam on panels, 2 px for the road's far edge. The road carries a dashed line (28 px dash, 28 px gap, 4 px high) just under that edge.

## Components

### Link pills

Quiet until touched.

- **Shape:** gently rounded (10px), at least 44 px high, 16 px side padding.
- **Default:** Bench Slate fill, 1 px Steel Seam border, Chalk text at body size, bold, no underline.
- **Hover / Focus:** text and border turn Screen-Light Cyan over 200 ms. Hover only where hovering exists (`@media (hover: hover)`), so it never sticks after a tap.

### The name

- **The letters** stand straight on their line, in Baloo 2 at 800, and are each a piece.
- **An i** is drawn: a stem and a dot, two pieces with the shape the font gives them. The letter stays in the page for who reads it, or copies it. The dot is 23 px at most and 8 on a phone: a press takes it from 14 px around its middle.
- **The role** comes apart into letters on a page wider than 860 px and higher than 500 px, and is two words elsewhere.
- **Forced colors and print** keep the two drawn shapes, which are only fills.

### The cards

The links: LinkedIn, GitHub and the page to write to the owner. Three cards held as one holds a hand: an icon each, and the name on the one that is open.

- **Card:** 51 by 44 px, 10px corners, turned by 2 or 3 degrees, 7 px under the next one, on a hard edge of 2 px. Out of its place it isn't turned: the game turns it.
- **Open:** pointed at, focused or touched, a card is upright and as wide as its icon and its name, in Baloo 2 at 700. The left one opens to the left, the right one to the right and the middle one both ways, on springs that go 1 % past their end; at once under reduced motion.
- **Without scripts:** the three names show. On a phone their icons go, so that they fit in a line.
- **Focus:** a 3 px ring inside the card, in its ink, as the next card would hide one around it.

### The legal notice

Two words on two lines, at the far side of the road, on the right: scenery, as if written on a meter box. It is no piece of the game: nothing moves it, it opens whatever tool is in hand (`data-out-of-play`), and what falls there lies in front of it and takes the press.

- **With the hologram or its still picture:** almost white, on a dark front that keeps it readable over the picture.
- **Without either:** in the ink of the hour, with the thin outline of a box and its lid.

### The version of the page

« Version légère » / "Light version", for a visitor whose page has the still picture (« Version complète » / "Full version" for one who asked for everything): two words at the left of the road, 13 px, in the paint of the signs, underlined. They sit between the line he walks on and the tools, with a hit area of 44 px that goes over the line. Scenery, like the legal notice.

- **Open:** a Bench Slate panel with a 1 px Steel Seam border and 12px corners, at most 360 px wide, over the picture: beside the monkey where he starts, or over him on a page under 640 px wide. One or two sentences at 15 px, and a pill. The pill isn't gold: nothing has to be done.

### Document

A page of text (the legal page): one Bench Slate panel with a 1 px Steel Seam border and 12px corners, at most 720 px wide, so that no sky passes behind the words. A pill leads back to the home page, the title is a Headline in the colour of the name, the sections are a Title and Body paragraphs. No game and no hologram; the monkey only signs at the bottom, with the icon of the tab.

### Contact form

On a Document. One field under the other, each with its label above in bold.

- **Field:** Floor Black inside, 10px corners, at least 44 px high, a 1 px border light enough to be seen on the panel (`field-line`, 3:1).
- **Mistake:** in words under the label, after a `!`, in a soft red (`wrong`) that nothing else uses. One that concerns the whole form is above the fields, in a 2 px frame of that red. The first of them has the focus when the page shows.
- **Button:** a pill in Zippo Gold with Umber Ink, 8.9:1: sending is what the page is for, and the way back stays a slate pill.
- **Sent:** the monkey has folded the message into a paper plane, Chalk and Ash, on a dotted trail. It doesn't move.

### The live board

What visitors have done to the site, counted live, in the hologram or its still picture and with them only: no panel. Each count is read in hidden text all the time.

- **Figure:** the tool's own icon and its total on the power line, 21 px bold (17 px on a phone), in the light of the moment: pale cyan at night, cream by day and at dusk (`figure`), with a dark halo. Side by side from the left edge, clear of the right of the wire; over what is there where the page is too narrow. It lights as a jolt passes, stays 3 s and fades in half a second.
- **Jolt:** a white core in two yellow glows that zigzags along the wire for a second. None under reduced motion or on the still picture: the figures only show.
- **Electricity box:** drawn by the hologram, low, with a round yellow bolt button on it that shows the four totals. The button is a key: a 3 px edge under it, that a press flattens. The whole box takes the press.
- **Swallow:** one for each visitor online, up to ten, on the wire: a pale body, a slate back and a russet throat, drawn flat, about 42 cm in the scene. Each has its own size, roundness, fork, tints and posture; one in a while is scruffy or plump. How many they are shows over them in the figures' ink and halo, 18 px bold, when they are pointed at or focused.
- **Water box:** a little taller, at its right: drawn around the legal notice, whose dark front is its door.

### The dock

The visitor's remote: signs and words painted on the road, with no box around them. Hidden until the game runs.

- **Tool:** an icon of 25 px and its word, 19 px bold (17 px on a phone), white by day and by dusk, Chalk at night, 46 px high at least.
- **In hand, or a switch that is on (Zero gravity):** a dash of road paint under it, 5 px high (`aria-pressed`). Nothing else changes, so nothing moves on a wide page.
- **Hover:** the same dash at half strength, where hovering exists.
- **On a phone** (up to 860 px): from the left edge, and only the tool in hand keeps its word. Up to 340 px, none does. **On a low page:** a column of icons at the right edge.
- **Focus:** the ring of the page.
- **Forced colors:** the dash is drawn in ButtonText, as fills vanish there.
- Under reduced motion the Tornado tool is not offered.

### The speech bubble

The monkey's voice. A Chalk bubble with Workshop Night text, 15 px bold, 12px corners, at most 240 px wide. It is always in the page and empty when he is silent, fading in over 120 ms (no fade under reduced motion). A line stays 3.2 s, a long one 60 ms a character.

### The monkey

The one warm, drawn thing on the page: a 56 × 72 vector character shown 0.67 m tall at the scale of the scene and never under 72 px (88 at 1280 by 800, 119 at 1920 by 1080), brown fur, a dark `>_` hoodie, sunglasses with two white half-moons, an orange ember and a gold lighter. States are data attributes (`data-pose`, `data-mood`, `data-facing`, `data-walking`, `data-cigarette`), every animation that lasts is a CSS transform or an opacity, and none runs under reduced motion. His design and rules are in [docs/monkey-art.md](docs/monkey-art.md).

### Focus

One focus style everywhere: a 2 px Screen-Light Cyan outline with a 2 px offset.

## Do's and Don'ts

### Do:

- **Do** take every colour, length and font from `tokens.css`, and name new tokens by role.
- **Do** keep surfaces flat: tone (Floor Black, Workshop Night, Bench Slate) and 1 px Steel Seam borders carry the depth.
- **Do** keep the solid gold for the one action of a page without the game.
- **Do** make every pressable thing at least 44 by 44 px, and guard every hover with `@media (hover: hover)`.
- **Do** express state through data attributes (`data-state`, `data-pressed`, `data-mood`), never modifier classes.
- **Do** turn every animation off under `prefers-reduced-motion`, keeping positions and poses.
- **Do** keep the monkey and his props warm, and give the hologram the cyan.

### Don't:

- **Don't** add a glow, a lift or a soft shadow to a content surface: the hard edge under a card is the only `box-shadow`.
- **Don't** add a second typeface, or use weight 800 on anything but the name.
- **Don't** let an effect cross the content's text: marks paint under it, and the content never sways, glitches or blurs.
- **Don't** put a hex value in a block file.
- **Don't** colour the monkey cyan, except the rage beam.
