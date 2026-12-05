# Deploy

On a push to `main`, CI (`.github/workflows/ci.yaml`) builds the production image once, in parallel with the tests, probes that same image with `make prod-test`, and pushes it to GHCR as `ghcr.io/<owner>/<repo>:<sha>`. A second job, in the `production` environment, waits for both the tests and the image, then runs `deploy/deploy.sh` on the VPS over SSH. The setup steps and secrets are in [deploy/README.md](../deploy/README.md).

## Flow

1. The `image` job builds `frankenphp_prod`, starts it with `make prod-test` and pushes it. It does not wait for the tests: an image of a commit that fails them is never deployed.
2. The `deploy` job needs the tests and the image, and skips itself when its commit is no longer the head of `main`: `concurrency: production` serialises runs but does not order them, so an older run could otherwise deploy after a newer one and roll back.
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

## HTTP hardening and healthcheck

The Caddyfile sends `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` and a `frame-ancestors 'none'` CSP, and drops `Server`, on the site block (the apex redirect gets none). `compose.prod.yaml` adds HSTS (90 days, no `includeSubDomains`, no preload) and `immutable` caching of `/build/assets/*`, so dev on https://localhost is never pinned. The image's `HEALTHCHECK` requests the home route over loopback, which the allowlist always lets through: published ports reach Caddy from the bridge gateway, never from loopback. `up --wait` therefore works with any allowlist.

## Decisions

- **Forced command with the SHA as the command, compose files on stdin.** The job never chooses what runs, and the VPS needs no checkout. Rejected: a general SSH shell, and a webhook on the VPS, which needs another public endpoint.
- **Image tagged by SHA only, built alongside the tests.** A deploy is reproducible and a rollback is one tag. There is no `:latest`: the VPS pulls the SHA and nothing else reads it, so moving it would cost a GHCR login and write access in `deploy` for nothing. Building alongside the tests shortens push-to-deploy. A SHA tag no longer means its tests passed: roll back only to a commit whose CI run is green. `docker image prune --all` runs after each deploy, as SHA tags are never dangling; a prune failure only warns.
- **Skip a stale run instead of cancelling it.** Cancelling a deploy half-way is worse than skipping one that has not started.
- **Allowlist in Caddy.** See above. Rejected: a firewall rule, which blocks ACME validation.
- **IPv4 only for now.** Accepted until client addresses are preserved over IPv6.
- **Loopback always allowed, no separate health port.** The healthcheck goes through the real site (TLS, allowlist, PHP); published ports arrive from the bridge gateway, so loopback is unreachable from outside. Rejected: a second listener only for health.
- **HSTS and immutable caching in `compose.prod.yaml`.** Dev on https://localhost is never pinned or cached. HSTS has no `includeSubDomains` because only the apex could pin the homelab's `*.home.erpeldinger.fr` names, and the apex sends no HSTS.
- **Ports private unless written public.** Docker publishes ports ahead of the firewall: its NAT rule sends the packet through `FORWARD`, where its own accept comes before UFW's chains, so a published port is public whatever UFW says. The daemon therefore publishes a port without `host_ip` on loopback only (for networks created after that setting), `compose.yaml` gives the site's ports `0.0.0.0` explicitly, `make ports-test` fails if production publishes anything else, and `deploy.sh` refuses to start the site on a network that doesn't default to loopback, as on a reinstalled VPS that skipped the setting. Rejected: ufw-docker's rules in `DOCKER-USER`, a second place deciding what is open, and host networking, which removes the container's network isolation.
- **Compose files from the caller.** Accepted for now, with the root-equivalent key above. The hardening is to read them from the image instead (see [todo.md](todo.md)).
