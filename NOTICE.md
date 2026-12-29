# Notice

This site, its code and its artwork are all rights reserved: see [LICENSE](LICENSE). This page credits what comes from others. Their work stays under its own licence; what was changed or added here is the owner's, and reserved.

## Copied into the repository

- **[Impeccable](https://github.com/pbakaus/impeccable)**, Apache License 2.0 ([text and copyright](.claude/skills/impeccable/LICENSE)): `.claude/skills/impeccable/` and `.claude/agents/impeccable-*.md`.
- **[modern-screenshot](https://github.com/qq15725/modern-screenshot)**, MIT, Copyright (c) 2021-present wxm: `.claude/skills/impeccable/scripts/modern-screenshot.umd.js`.
- **[Lucide](https://lucide.dev)**, ISC: `templates/partials/icons/grab.html.twig` (its “hand”) and the handle in `templates/partials/icons/rebuild.html.twig` (from its “hammer”).

## Starting points, changed since

- **[symfony-docker](https://github.com/dunglas/symfony-docker)**, MIT, by Kévin Dunglas: parts of `Dockerfile`, `compose*.yaml`, `frankenphp/`, `.dockerignore`, `.editorconfig` and `.gitattributes`.
- **[Symfony recipes](https://github.com/symfony/recipes)**, MIT, Copyright (c) 2017-present Fabien Potencier: `bin/console`, `public/index.php`, `src/Kernel.php`, and parts of `.env` and `config/`.

## Shipped with the site

In the browser:

- **[Matter.js](https://github.com/liabru/matter-js)**, MIT, Copyright (c) Liam Brummitt and contributors: `matter-js`.
- **[Stimulus](https://github.com/hotwired/stimulus)**, MIT, Copyright © 2021 Basecamp, LLC: `@hotwired/stimulus`.
- **[Baloo 2](https://github.com/EkType/Baloo2)**, SIL Open Font License 1.1, Copyright 2019 The Baloo 2 Project Authors ([text](public/licenses/baloo-2.txt)): `@fontsource/baloo-2`.

The build writes the notices of the bundled packages in `public/build/licenses.md`.

On the server:

- **[Symfony](https://github.com/symfony/symfony)**, MIT, Copyright (c) 2004-present Fabien Potencier: `symfony/*`.
- **[Doctrine](https://github.com/doctrine)**, MIT, Copyright (c) 2006-2018 Doctrine Project, and 2011 Fabien Potencier for its bundle: `doctrine/*`.
- **[Vite bundle](https://github.com/lhapaipai/vite-bundle)**, MIT, Copyright (c) 2021-present Hugues Tavernier: `pentatrion/vite-bundle`.

The production image keeps the licence of each of these, and of the packages they bring, in `vendor/`.

## Licence texts

### MIT

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

### ISC (Lucide)

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
