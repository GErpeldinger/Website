# Docs

Reference for the website, one page per topic, written as the current state. Each topic page ends with a **Decisions** section: the choice, its reason and the alternatives turned down.

| Page                               | Covers                                                                                                   |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------- |
| [architecture.md](architecture.md) | Content and game layers, the monkey's behaviour system, device tiers, lifecycle, long pages, multiplayer |
| [deploy.md](deploy.md)             | The pipeline from GitHub Actions to the VPS, its trust model and the client-IP allowlist                 |
| [hologram.md](hologram.md)         | The picture behind the page: how a scene is written, turned into light, framed and shown, and its limits |
| [i18n.md](i18n.md)                 | French and English: the locale routes, the `/` redirect, `hreflang` and the translation check            |
| [interactions.md](interactions.md) | How the page plays: the cast, the tools, who does what to whom, the reactions and arcs                   |
| [monkey-art.md](monkey-art.md)     | The monkey's design, his animation palette, the workbench, and why                                       |
| [rebuild.md](rebuild.md)           | How the monkey puts the page back: the ways he does it, how he picks one, and their limits               |
| [testing.md](testing.md)           | The browser tests: Playwright in Docker against the production image, axe-core and the 320 px layout     |
| [todo.md](todo.md)                 | Committed work, the backlog                                                                              |
| [ideas.md](ideas.md)               | Ideas and undecided choices. Not planned work: an idea moves to todo.md once decided                     |
