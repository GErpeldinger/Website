# Deploy

On a push to `main`, CI (`.github/workflows/ci.yaml`) builds the production image once, in parallel with the tests, probes that same image with `make prod-test`, and pushes it to GHCR as `ghcr.io/<owner>/<repo>:<sha>`. A second job, in the `production` environment, waits for the tests, the image and the browser tests ([testing.md](testing.md)), then runs `deploy/deploy.sh` on the VPS over SSH. The setup steps and secrets are in [deploy/README.md](../deploy/README.md).

## Flow

1. The `image` job builds `frankenphp_prod`, starts it with `make prod-test` and pushes it. It does not wait for the tests: an image of a commit that fails them is never deployed.
2. The `deploy` job needs the tests, the image and the `e2e` job, and skips itself when its commit is no longer the head of `main`: `concurrency: production` serialises runs but does not order them, so an older run could otherwise deploy after a newer one and roll back.
3. It sends the commit SHA as the SSH command and a tar of `compose.yaml` and `compose.prod.yaml` on stdin.
4. The key is restricted on the VPS to `deploy.sh`, which checks the SHA (40 hex digits) and the tar (exactly those two regular files), installs them, then runs `docker compose pull`, checks that the site's network publishes a port without `host_ip` on loopback only (creating the network first on a first deploy), runs `up -d --wait --no-build` with `IMAGE` set to that SHA's tag, and prunes unused images.

Nothing host-specific is committed. The host, port, key and known hosts are secrets of the `production` environment, because ssh's own errors print the host into public logs. The user name is its variable `DEPLOY_USER`. The image name, `SERVER_NAME`, `APP_SECRET`, the allowlist and the apex redirect live in `deploy.env`, a file that only exists on the VPS.

## Trust model

- The key cannot get a shell or forward a port: `restrict,command=` runs `deploy.sh` and nothing else, and the script rejects anything but a SHA and the two files.
- It is nevertheless root-equivalent. The deploy user is in the `docker` group, and `deploy.sh` runs whatever the caller's `compose.prod.yaml` says, so a compose file mounting `/` gives root. The deploy user also owns `/srv/website` and `~/.ssh`.
- The protection is the `production` environment: its secrets are restricted to the `main` branch and exposed only to the `deploy` job. Whoever can push to `main` can deploy.

## Client-IP allowlist

`SITE_ALLOWLIST` (space-separated CIDRs) feeds a `client_ip` matcher in the Caddyfile. Clients outside it get a 403. Unset, the Caddyfile defaults it to everyone (`0.0.0.0/0 ::/0`), so a bare `docker run` is open. Caddy reads an empty value as "nobody", so `compose.yaml` repeats the default for an unset or empty variable: dev, CI and `make prod-test` are open.

It is in Caddy and not in the firewall because Let's Encrypt's validation must stay reachable, and Caddy answers it before any route.

The site is published on IPv4 only (`host_ip: 0.0.0.0`) and has no AAAA record. Without `enable_ipv6` on the Compose network, Docker's proxy would hand IPv6 clients to Caddy as the bridge gateway's IPv4 address, so the allowlist would not see their real address. Publishing IPv6 means `host_ip: "::"` entries in `compose.yaml` and in `make ports-test`'s expected list, once that is solved. Never allowlist the bridge range.

The apex redirects permanently to `www.erpeldinger.fr` through `CADDY_EXTRA_CONFIG`, which carries a second site block set in `deploy.env`. Host names stay in the environment, as `SERVER_NAME` does.

## The live board: hub, counts and streams

- **The counts** are an SQLite file in the `counts` volume (`/app/var/data`), which outlives the containers. The image creates that folder for `www-data`, and Docker gives a new volume the owner of the folder it covers; the table is created at the first use, on a new volume or an existing one. A deploy needs no manual step. Nothing backs the volume up.
- **The hub** is FrankenPHP's own Mercure module, at `/.well-known/mercure`: anonymous readers, in-process publication only (a `POST` gets a 405), so no key in `deploy.env`. Its directive sits in a `route`: on its own, Caddy orders it before the allowlist, and the hub would be open to everyone.
- **Open streams** hold a server that stops. `drain_timeout 2s` closes them; without it, one open tab makes the container wait for Docker's stop timeout and be killed. The browsers connect again by themselves.
- **Memory:** a stream costs about 100 KB, and 500 to 800 KB when compressed (gzip, zstd), so `encode` leaves the hub out. `subscription_limits` caps them at 2,000 in all and 50 an address; beyond, a page works with the numbers it has.
- **Client addresses:** the rate limit reads the address Caddy sees, the one the allowlist matches. No proxy is trusted, so `X-Forwarded-For` changes nothing. An IPv6 client is limited by its /64.
- **Bodies:** the site refuses more than 1 KB with a 413, on every path, whether or not the length is announced. PHP reads the whole body in memory: one of 160 MB was a fatal error in a worker.
- **One address per page:** Symfony would answer `/index.php/counts` as `/counts`, past every rule on the path. Caddy hands it nothing under `/index.php/`: those are 404s.
- **Logs:** `log_skip` keeps `/counts` and the hub out of the access log, and the hub's own logger only writes warnings and errors, as it names the address of each subscriber at the info level.

`make prod-test` checks the limit on the body, the addresses missing from the log, the clean stop with a stream open, the counts kept by a new container, and the allowlist on the page, the counts and the hub.

## HTTP hardening and healthcheck

The Caddyfile sends `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` and a Content-Security-Policy, and drops `Server`, on the site block (the apex redirect gets none). `compose.prod.yaml` adds HSTS (90 days, no `includeSubDomains`, no preload) and `immutable` caching of `/build/assets/*`, so dev on https://localhost is never pinned.

The CSP is `{$CONTENT_SECURITY_POLICY}` in the Caddyfile, defaulting to `frame-ancestors 'none'` (dev). `compose.prod.yaml` sets the strict policy: `default-src 'self'` with `script-src`, `style-src`, `img-src`, `font-src` and `connect-src` all `'self'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'self'` and `frame-ancestors 'none'`. Nothing allows `unsafe-inline`, `unsafe-eval` or `data:`: the page has one external module script, one stylesheet, self-hosted fonts and no image, the SVGs are inlined into the DOM from TypeScript, and the game moves pieces through CSSOM (`element.style.x = …`), which `style-src` does not govern. A new `<script>`, `<style>`, `style=` attribute or `setAttribute('style', …)` breaks it, and so does a third-party origin. `make prod-test` asserts the exact set of ten directives, the absence of `unsafe-*`, and that the server-rendered HTML of `/fr/` and `/en/` has no inline script, `<style>`, `style=` or event handler. It does not see markup TypeScript injects (the three `?raw` SVGs set through `innerHTML` in `look.ts`, `bombs.ts` and `lost_cigarette.ts`), nor the browser's own verdict: that is checked by hand in Chrome for now. Vite's `assetsInlineLimit` is 0, so no small asset becomes a `data:` URI.

Caddy defers the whole `header` block because of its `-Server` line, so its CSP overwrites any the app sends. A Symfony nonce therefore needs that line changed first (for instance `?Content-Security-Policy`, which sets the header only when the app has not).

A request has 5 s to send its whole body (`read_body` in the Caddyfile), then gets a 408. PHP reads the body in its own thread and the VPS has three, so three bodies that never end used to freeze the site. It holds over HTTP/1.1, HTTP/2 and HTTP/3. `make prod-test` sends one over each of the first two; its curl has no HTTP/3.

The image's `HEALTHCHECK` requests the home route over loopback, which the allowlist always lets through: published ports reach Caddy from the bridge gateway, never from loopback. `up --wait` therefore works with any allowlist.

## Decisions

- **CSP strict in production only, through one environment variable.** Dev needs `unsafe-inline` (Vite's inline preamble and the styles it injects) and a websocket to the dev server, so it keeps `frame-ancestors 'none'` and nothing more; violations show in a browser on the prod-test stack (https://localhost:8443); `prod-test` checks the header and the server-rendered HTML. The header lives in the Caddyfile's site block, fed by `CONTENT_SECURITY_POLICY`, rather than a second `header` in `CADDY_SERVER_EXTRA_DIRECTIVES`, where two directives on one field would depend on their order. Rejected: a nonce from Symfony, with nothing inline to nonce; hashes of the preamble, a dev-only detail.
- **Symfony's error pages render unstyled in production for now.** Their fallback template (`vendor/symfony/error-handler/Resources/views/error.html.php`) carries an inline `<style>` the policy blocks, so a 404 or 500 shows as bare text. Accepted until the custom error templates in [todo.md](todo.md) exist; loosening `style-src` for them is not worth it.
- **Forced command with the SHA as the command, compose files on stdin.** The job never chooses what runs, and the VPS needs no checkout. Rejected: a general SSH shell, and a webhook on the VPS, which needs another public endpoint.
- **Image tagged by SHA only, built alongside the tests.** A deploy is reproducible and a rollback is one tag. There is no `:latest`: the VPS pulls the SHA and nothing else reads it, so moving it would cost a GHCR login and write access in `deploy` for nothing. Building alongside the tests shortens push-to-deploy. A SHA tag no longer means its tests passed: roll back only to a commit whose CI run is green. `docker image prune --all` runs after each deploy, as SHA tags are never dangling; a prune failure only warns.
- **Skip a stale run instead of cancelling it.** Cancelling a deploy half-way is worse than skipping one that has not started.
- **Allowlist in Caddy.** See above. Rejected: a firewall rule, which blocks ACME validation.
- **IPv4 only for now.** Accepted until client addresses are preserved over IPv6.
- **Loopback always allowed, no separate health port.** The healthcheck goes through the real site (TLS, allowlist, PHP); published ports arrive from the bridge gateway, so loopback is unreachable from outside. Rejected: a second listener only for health.
- **A hard limit on the time a body takes, not an idle timeout.** FrankenPHP's `request_body_timeout` starts when a thread takes the request, so stalled requests that wait for a thread are cut off one wave after the other. An idle timeout alone also lets a byte now and then hold a thread. 5 s suits what the site receives, under 1 KB: a lost packet can be sent again twice. A form with an upload would need a longer limit. It doesn't stop a client that keeps opening such requests.
- **HSTS and immutable caching in `compose.prod.yaml`.** Dev on https://localhost is never pinned or cached. HSTS has no `includeSubDomains` because only the apex could pin the homelab's `*.home.erpeldinger.fr` names, and the apex sends no HSTS.
- **Ports private unless written public.** Docker publishes ports ahead of the firewall: its NAT rule sends the packet through `FORWARD`, where its own accept comes before UFW's chains, so a published port is public whatever UFW says. The daemon therefore publishes a port without `host_ip` on loopback only (for networks created after that setting), `compose.yaml` gives the site's ports `0.0.0.0` explicitly, `make ports-test` fails if production publishes anything else, and `deploy.sh` refuses to start the site on a network that doesn't default to loopback, as on a reinstalled VPS that skipped the setting. Rejected: ufw-docker's rules in `DOCKER-USER`, a second place deciding what is open, and host networking, which removes the container's network isolation.
- **Compose files from the caller.** Accepted for now, with the root-equivalent key above. The hardening is to read them from the image instead (see [todo.md](todo.md)).
