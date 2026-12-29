# Deploy

On a push to `main`, CI (`.github/workflows/ci.yaml`) builds the production image once, in parallel with the tests, probes that same image with `make prod-test`, and pushes it to GHCR as `ghcr.io/<owner>/<repo>:<sha>`. A second job, in the `production` environment, waits for the tests, the image and the browser tests ([testing.md](testing.md)), then runs `deploy/deploy.sh` on the VPS over SSH. The setup steps and secrets are in [deploy/README.md](../deploy/README.md).

## Flow

1. The `image` job builds `frankenphp_prod`, starts it with `make prod-test` and pushes it. It does not wait for the tests: an image of a commit that fails them is never deployed.
2. The `deploy` job needs the tests, the image and every shard of the `e2e` job, and skips itself when its commit is no longer the head of `main`: `concurrency: production` serialises runs but does not order them, so an older run could otherwise deploy after a newer one and roll back.
3. It sends the commit SHA as the SSH command and a tar of `compose.yaml` and `compose.prod.yaml` on stdin.
4. The key is restricted on the VPS to `deploy.sh`, which checks the SHA (40 hex digits) and the tar (exactly those two regular files), installs them, then runs `docker compose pull`, checks that the site's network publishes a port without `host_ip` on loopback only (creating the network first on a first deploy), runs `up -d --wait --no-build` with `IMAGE` set to that SHA's tag, and prunes unused images.

Nothing host-specific is committed. The host, port, key and known hosts are secrets of the `production` environment, because ssh's own errors print the host into public logs. The user name is its variable `DEPLOY_USER`. The image name, `SERVER_NAME`, `APP_SECRET`, the allowlist, the apex redirect and the settings of the contact form live in `deploy.env`, a file that only exists on the VPS.

## Trust model

- The key cannot get a shell or forward a port: `restrict,command=` runs `deploy.sh` and nothing else, and the script rejects anything but a SHA and the two files.
- It is nevertheless root-equivalent. The deploy user is in the `docker` group, and `deploy.sh` runs whatever the caller's `compose.prod.yaml` says, so a compose file mounting `/` gives root. The deploy user also owns `/srv/website` and `~/.ssh`.
- The protection is the `production` environment: its secrets are restricted to the `main` branch and exposed only to the `deploy` job. Whoever can push to `main` can deploy.

## Client-IP allowlist

`SITE_ALLOWLIST` (space-separated CIDRs) feeds a `client_ip` matcher in the Caddyfile. Clients outside it get a 403, whose page may load its stylesheet and its fonts, and nothing else. Unset, the Caddyfile defaults it to everyone (`0.0.0.0/0 ::/0`), so a bare `docker run` is open. Caddy reads an empty value as "nobody", so `compose.yaml` repeats the default for an unset or empty variable: dev, CI and `make prod-test` are open.

It is in Caddy and not in the firewall because Let's Encrypt's validation must stay reachable, and Caddy answers it before any route.

The site is published on IPv4 only (`host_ip: 0.0.0.0`) and has no AAAA record. Without `enable_ipv6` on the Compose network, Docker's proxy would hand IPv6 clients to Caddy as the bridge gateway's IPv4 address, so the allowlist would not see their real address. Publishing IPv6 means `host_ip: "::"` entries in `compose.yaml` and in `make ports-test`'s expected list, once that is solved. Never allowlist the bridge range.

The apex redirects permanently to `www.erpeldinger.fr` through `CADDY_EXTRA_CONFIG`, which carries a second site block set in `deploy.env`. Host names stay in the environment, as `SERVER_NAME` does.

## Error pages

The 403, 404, 500, 502 and 503 have a page each, in French and in English: a spot of a night road where the monkey has had his way. They have no script, no inline style and no request to PHP.

- **The build** renders them with `bin/console error:dump` into `/app/errors/<language>/<status>.html`, out of the public folder. The templates are `templates/bundles/TwigBundle/Exception/error<status>.html.twig`, on `templates/errors/page.html.twig`. The drawings are in `templates/errors/art/`, twice for each spot (a wide window, a phone); what both show is drawn once. The monkey is the game's own file. The words he painted come from the translations, letter by letter (`config/handwriting.yaml`). The stylesheet is a Vite entry of its own, `assets/errors.css`.
- **Caddy** serves them (`frankenphp/error-pages.caddy`), with the error's own status, the security headers and `no-store`. `intercept` takes the place of PHP's 403, 404 and 500, `handle_errors` covers Caddy's own errors: the allowlist, a PHP that doesn't answer, the site under repair. PHP's 502 and 503 pass as they are: only the contact form answers them, on a page that keeps what the visitor wrote. The other statuses (405, 408, 413) keep their bare answer.
- **The language** is the one of the address (`/fr/`, `/en/`), else the first of the two in `Accept-Language`, else French.
- **What a script asks for** keeps its own answer: `/counts`, the hub, `/build/`.
- **The 403** shows LinkedIn and GitHub, as every page of the site is refused too. It has no icon, which the allowlist refuses with the rest; the other pages have the site's.
- **The 502** has no source today: FrankenPHP runs PHP itself, with no server behind it. Its page is there for the day there is one. While the container is stopped or replaced, nothing answers and no page can show.

To put the site under repair (503, `Retry-After` 5 minutes, all but the healthcheck, the built files, the icons and the hub), in `/srv/website` on the VPS:

```sh
docker compose -p website exec php touch /tmp/repair
docker compose -p website exec php rm /tmp/repair
```

The file lasts as long as the container. It survives a restart of the container or of the server, and a deploy of the version already running, which keeps the container and reports a success, as the healthcheck passes. A deploy of another version makes a new container, and ends the repair.

The hub stays open to a visitor who is let in: an `EventSource` that gets a 503 never tries again by itself, and his counts would stay still for about a minute, until the page opens another.

In dev, Symfony's debug page stays. `/_error/404` previews a page in French, `/en/_error/404` in English. `make prod-test` checks each case on the production image (`deploy/error-pages-test.sh`), and `make e2e` how the pages look ([testing.md](testing.md)).

## The live board: hub, counts and streams

- **The counts** are in the site's database, an SQLite file (`app.sqlite`) in the `counts` volume (`/app/var/data`), which outlives the containers. The image creates that folder for `www-data`, and Docker gives a new volume the owner of the folder it covers; the migrations (below) create the file and its tables. A deploy needs no manual step. Nothing backs the volume up.
- **WAL mode:** `frankenphp/docker-entrypoint.sh` sets it before the server starts, and warns in `docker compose logs php` when it can't; the site then runs in the old mode, only slower. The latest additions may be in `app.sqlite-wal`, next to the file: a copy of the database needs it too, or is made with `VACUUM INTO` or SQLite's `.backup`. Any recent SQLite reads the mode, so an older image still works after a rollback.
- **The hub** is FrankenPHP's own Mercure module, at `/.well-known/mercure`: anonymous readers, in-process publication only (a `POST` gets a 405), so no key in `deploy.env`. Its directive sits in a `route`: on its own, Caddy orders it before the allowlist, and the hub would be open to everyone.
- **The visitors online:** Caddy's own health check asks `https://127.0.0.1/online` every 2 s, from a site that listens on the container's loopback only (`:2020`), and PHP reads the hub's gauge at `localhost:2019/metrics`, Caddy's admin address, on the loopback too. From outside, `/online` is a 404. It goes on under the allowlist and under repair, which let the loopback pass. `SERVER_NAME` must be one bare host name, as for the healthcheck. If the number stays a dash, look for `The visitors online could not be counted` in the log, and at `docker compose exec php php -r 'readfile("http://localhost:2019/metrics");'`. Caddy writes a line at the INFO level for each check that fails: every 2 s while PHP is down, and one or so at each start and stop.
- **Open streams** hold a server that stops. `drain_timeout 2s` closes them; without it, one open tab makes the container wait for Docker's stop timeout and be killed. The browsers connect again by themselves.
- **Memory:** a stream costs about 100 KB, and 500 to 800 KB when compressed (gzip, zstd), so `encode` leaves the hub out. `subscription_limits` caps them at 2,000 in all and 50 an address; beyond, a page works with the numbers it has and tries again about a minute later. With 500 streams, PHP and Caddy took 108 MB at rest and 162 MB with 50 of them playing.
- **Client addresses:** the rate limit reads the address Caddy sees, the one the allowlist matches. No proxy is trusted, so `X-Forwarded-For` changes nothing. An IPv6 client is limited by its /64.
- **Bodies:** the site refuses more than 1 KB with a 413, on every path but the contact form's (72 KB), whether or not the length is announced. PHP reads the whole body in memory: one of 160 MB was a fatal error in a worker.
- **One address per page:** Symfony would answer `/index.php/counts` as `/counts`, past every rule on the path. Caddy hands it nothing under `/index.php/`: those are 404s.
- **Logs:** `log_skip` keeps `/counts`, `/online` and the hub out of the access log, and the hub's own logger only writes warnings and errors, as it names the address of each subscriber at the info level.

`make prod-test` checks the limit on the body, an open stream counted online, the 404 of `/online`, the addresses missing from the log, the clean stop with a stream open, the database in WAL mode with its files written by `www-data`, the counts kept by a new container, and the allowlist on the page, the counts and the hub.

## The legal page

`/<language>/legal` (`templates/legal.html.twig`, its words in `messages`, under `legal`) says who publishes the site, who hosts it and what it keeps. What it says of the site must stay true: a change to one of these changes the page.

- **The access log** has a line for each request but those of the live board: the visitor's address, the date, the address asked for and the headers his browser sends (its name, version and system, its languages, the page he came from). Caddy leaves the value of a cookie out.
- **How long:** it is the container's own log, which Docker deletes with the container. A deploy of another version makes a new one, so no line outlives it. A rotation set in the VPS's Docker (`log-opts` in `daemon.json`) can only shorten that: it bounds a size, not a time.
- **The address in memory:** the rate limit of `/counts` keeps it in APCu when the visitor plays, and stops using it after two minutes at most; APCu frees the entry later, when it needs the room or restarts. The hub counts the open streams of each address, so it holds the visitor's for as long as his page follows the board: until he leaves, or 30 s after he hides the tab. Neither is written to the disk or the log, a refusal included. The counters are four totals, and how many streams are open: a number, without the addresses.
- **A message:** see The contact form, below. Its text and its addresses are in no file and no log of the server. The limit on the messages of one address keeps that address in APCu, and stops using it after two hours at most.
- **In the browser:** no cookie, nothing stored, no request to another site. `tests/e2e/legal.spec.ts` checks it.
- **The host:** its name and address are those of the legal notice of ovhcloud.com. Its telephone isn't there: it is the one OVH SAS gives as a member of the RIPE NCC, and the one of its support.

## The contact form

`/<language>/contact` sends a message to the owner by email, and shows no address. It works without a script. `/<language>/contact/sent` is where a message that left leads.

- **What leaves:** a plain text mail, from the site's own address (`CONTACT_SENDER`) to the owner's (`CONTACT_RECIPIENT`), with the visitor's in `Reply-To`. Its subject is the visitor's after `[Site] `, in both languages, so that a mail filter can find the site's messages.
- **Nothing is stored.** The mail leaves during the request. When it doesn't, the visitor is told and keeps his text, and the log gets one line: the type of the error and a code: the mail server's from 400 up, else curl's (28 is the deadline). The server's own words stay out of it, as they may quote the addresses or the message.
- **Statuses:** 422 for a form to correct, 429 past a limit, 502 when the mail server didn't confirm the message, 503 while a setting is missing, for the page as well.
- **Time:** a mail has 10 s in all, however slowly the server answers (`app.mail_deadline`, `config/services.yaml`). `SmtpTransport` hands it to curl, whose limit covers the name lookup, the encryption and every answer. It is the only path for `smtp://` and `smtps://`, `mailer:test` included. `smtps://` encrypts from the first byte; `smtp://` never does and is for the mail catcher: with a user name, it is refused, as the password would leave in clear.
- **A mail that is late may have left:** the server can take it and be too slow to say so. The page then says that it may not have left, not that it didn't.

**Against robots**, without a captcha nor another site:

- A field that people and screen readers don't get (`empty`). Filled, the message is refused, and the page says why and comes back with the field empty: a password manager may have filled it, and the next try then passes.
- The time the page was opened, signed with `APP_SECRET`. A form sent within 3 s is refused, and so is one older than a day. The visitor is told and keeps his text.
- The site's own page only, from the headers the browser sends (Symfony's stateless CSRF check): no session, no cookie.
- 5 tries an hour from an address (a /64 in IPv6), whether the mail server takes them or not, and 40 messages a day for the whole site, only those it took (`config/packages/rate_limiter.yaml`). Both are in memory: a new version starts them again from zero.
- 150 characters for the subject, 5,000 for the message, 100 for the name. A line break in the subject or in the name is refused: both go into a header of the mail.

A person who pastes adverts by hand gets through, and so does a robot that drives a real browser, waits and leaves the hidden field alone: the limits then cap what arrives. Someone with eight addresses can use up the day's 40 messages, and nobody else can write until the next day.

### Turning it on

1. **DNS.** The sender's domain must allow OVH to send for it: `include:mx.ovh.com` in its single SPF record, and DKIM turned on for the domain in OVH's control panel. Wait until the panel shows DKIM active. Both are done for the site's own domain, whose DMARC policy is `p=reject`: a mail that passes neither SPF nor DKIM for the domain is refused. DKIM matters even with SPF right: a mailbox that forwards its mail breaks SPF.
2. **The settings**, in `/srv/website/deploy.env` on the VPS, as the user who owns the file. `read` asks for the password without showing it, and it never appears in a command, so it is neither in the shell's history nor in the list of processes. OVH takes the mail at `ssl0.ovh.net`, port 465, in TLS. The user name is the whole address, with `%40` for its `@`.

   ```sh
   cd /srv/website
   read -rs PASSWORD
   ENCODED=$(printf %s "$PASSWORD" | docker compose -p website exec -T php php -r 'echo rawurlencode(stream_get_contents(STDIN));')
   [ -z "$(tail -c 1 deploy.env)" ] || echo >> deploy.env
   [ -n "$ENCODED" ] && printf "MAILER_DSN='smtps://%s:%s@ssl0.ovh.net:465'\n" 'site%40example.com' "$ENCODED" >> deploy.env
   unset PASSWORD ENCODED
   ```

   The fourth line ends the file with a new line if it has none. The fifth writes nothing when the password could not be encoded, for example because the site is stopped: check that `grep -c MAILER_DSN deploy.env` says 1.

   Then add these two with an editor:

   ```sh
   CONTACT_SENDER='site@example.com'
   CONTACT_RECIPIENT='owner@example.com'
   ```

   `CONTACT_SENDER` is the mailbox that `MAILER_DSN` signs in to: OVH refuses another one. To change the password, delete the `MAILER_DSN` line first.

3. **Run the last deploy job again.** It makes a new container with these settings.
4. **Test it once.** This one says what is wrong, on the terminal only:

   ```sh
   docker compose -p website exec php bin/console mailer:test --from=site@example.com owner@example.com
   ```

   Then send a message from the page and answer it. In the mail's source, `Authentication-Results` must say `spf=pass`, `dkim=pass` and `dmarc=pass`.

In dev, Mailpit catches everything: http://localhost:8026 (`MAILPIT_PORT` changes the port). `make prod-test` checks the form on the production image (`deploy/contact-test.sh`): settings missing, a message that arrives, a filled hidden field, a mail server that says nothing, one that answers slowly, one that is dead, a name lookup that hangs, and nothing typed in the log.

## Database migrations

The tables come from the migrations in `migrations/` (Doctrine Migrations, without the ORM), and from nowhere else: the code creates none, and the tests build theirs by running the same migrations.

**Writing one**

1. `make run SERVICE=php CMD="bin/console doctrine:migrations:generate"` writes an empty class.
2. Fill `up()` with `$this->addSql('…')`, one statement a call, and delete `down()`: a rollback never runs it. Leave the `$schema` argument alone: Doctrine would write the table from its own model, which doesn't know `STRICT`. `doctrine:migrations:diff` needs the ORM, so it can't be used here.
3. `make test` runs it on an empty database, with the tests of the repository that needs it.
4. In dev, `docker compose restart php` applies it. The worker's file watcher doesn't: the migrations run when the container starts.

**The rule: a migration only adds.** The release before must work on the database this one leaves, since a rollback starts the older image on it. A new table is fine, and so is a new column that is nullable or has a default. A rename or a removal takes two releases: one that stops using the old name, then, once nobody would roll back past it, one that drops it. A migration that has been deployed is never edited: the next one corrects it.

**When they run.** `frankenphp/docker-entrypoint.sh` runs them before the server starts, in every environment, and not for a console command. By then Compose has stopped the old container, so nobody else writes. The wait for a lock is the site's own second: that is enough for a worker's write, and a migration that finds the database locked for longer fails as below. An older image ignores the migrations it doesn't know.

**When one fails.** All the pending ones run in a single transaction, table changes included (SQLite allows it), so the database stays as the release found it. The server still starts: the page shows, with its counters if the code can read them on the old tables, with dashes otherwise. The container is unhealthy, whatever the page answers, because the healthcheck looks for the file the entrypoint left (`/tmp/migrations-failed`). So `up --wait` fails after two minutes and the deploy is red. A database out of reach when the container starts ends the same way. The reason is in `docker compose logs php`. Then fix the migration and push, or roll back; restarting the container tries again.

`make prod-test` runs every migration on a new volume before the image is pushed, then gives the image a wrong one (`tests/Fixtures/Migrations/`) and checks all of this.

## Going back to an older version

CI only deploys the head of `main`, so this is done by hand, from a checkout, by whoever has root on the VPS (`<vps>` below). It goes through the same `deploy.sh`, with the image of that version, which GHCR keeps:

```sh
SHA=$(git rev-parse <version>)
git archive "$SHA" compose.yaml compose.prod.yaml |
  ssh <vps> "sudo -u deploy env SSH_ORIGINAL_COMMAND=$SHA /usr/local/sbin/website-deploy /srv/website"
```

- **Only a commit whose image was pushed can come back**: its "Production image" job was green.
- **The database stays as it is**: a migration only adds (above), so the older code runs on it.
- **It lasts until the next push to `main`.** Revert the faulty commit there first, or the next deploy brings it back.
- Coming forward again is the same command with the newer version.

Tried on 2026-12-28, one version back then forward: 20 s and 10 s in all, the site away for about 11 s and 1 s, the counters unchanged.

## HTTP hardening and healthcheck

The Caddyfile sends `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` and a Content-Security-Policy, and drops `Server`, on the site block (the apex redirect gets none). `compose.prod.yaml` adds HSTS (90 days, no `includeSubDomains`, no preload) and `immutable` caching of `/build/assets/*`, so dev on https://localhost is never pinned.

The CSP is `{$CONTENT_SECURITY_POLICY}` in the Caddyfile, defaulting to `frame-ancestors 'none'` (dev). `compose.prod.yaml` sets the strict policy: `default-src 'self'` with `script-src`, `style-src`, `img-src`, `font-src` and `connect-src` all `'self'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'self'` and `frame-ancestors 'none'`. Nothing allows `unsafe-inline`, `unsafe-eval` or `data:`: the page has one external module script, one stylesheet, self-hosted fonts and no image, the SVGs are inlined into the DOM from TypeScript, and the game moves pieces through CSSOM (`element.style.x = …`), which `style-src` does not govern. A new `<script>`, `<style>`, `style=` attribute or `setAttribute('style', …)` breaks it, and so does a third-party origin. `make prod-test` asserts the exact set of ten directives, the absence of `unsafe-*`, and that the server-rendered HTML of `/fr/` and `/en/` has no inline script, `<style>`, `style=` or event handler. It does not see markup TypeScript injects: a test refuses an inline style in any SVG of `assets/` (`tests/tools/inlined_svg.test.ts`), and ESLint refuses `setAttribute('style', …)` and `cssText`. The browser's own verdict is checked by hand in Chrome for now. Vite's `assetsInlineLimit` is 0, so no small asset becomes a `data:` URI.

Caddy defers the whole `header` block because of its `-Server` line, so its CSP overwrites any the app sends. A Symfony nonce therefore needs that line changed first (for instance `?Content-Security-Policy`, which sets the header only when the app has not).

A request has 5 s to send its whole body (`read_body` in the Caddyfile), then gets a 408. PHP reads the body in its own thread and the VPS has three, so three bodies that never end used to freeze the site. It holds over HTTP/1.1, HTTP/2 and HTTP/3. `make prod-test` sends one over each of the first two; its curl has no HTTP/3.

The image's `HEALTHCHECK` requests the home route over loopback, which the allowlist always lets through: published ports reach Caddy from the bridge gateway, never from loopback. `up --wait` therefore works with any allowlist.

## Compression

The files that only change with the image are compressed when it is built: a stage of the Dockerfile (`config/tools/precompress.ts`) puts a Brotli copy at quality 11 (`.br`) beside each script, stylesheet, SVG and text of `public/`, and beside each error page. Files under 512 bytes, fonts and pictures get none. Caddy's `file_server` sends the copy (`precompressed br`) to a client that accepts Brotli, whatever else it accepts. `encode` compresses the rest for each request, zstd first: the pages PHP renders, the counts, and these same files for a client without Brotli. The address of a copy (`….js.br`) is a 404. Dev has no copies.

On `game-*.js` (225,579 bytes), the copy weighs 66,563 bytes, against 79,729 in zstd and 72,043 in Brotli made for each request.

`make prod-test` checks it (`deploy/precompressed-test.sh`): the copy is sent to a browser, smaller than zstd made on the fly, and every client gets the same file once decoded, with its type, its `Vary` and its cache lifetime.

## Decisions

- **CSP strict in production only, through one environment variable.** Dev needs `unsafe-inline` (Vite's inline preamble and the styles it injects) and a websocket to the dev server, so it keeps `frame-ancestors 'none'` and nothing more; violations show in a browser on the prod-test stack (https://localhost:8443); `prod-test` checks the header and the server-rendered HTML. The header lives in the Caddyfile's site block, fed by `CONTENT_SECURITY_POLICY`, rather than a second `header` in `CADDY_SERVER_EXTRA_DIRECTIVES`, where two directives on one field would depend on their order. Rejected: a nonce from Symfony, with nothing inline to nonce; hashes of the preamble, a dev-only detail.
- **The error pages are files, rendered by Symfony when the image is built and served by Caddy.** One mechanism for every failure: the page of a PHP that is down can't come from PHP, and one page per error in two places would drift. Caddy replaces PHP's own error pages too (`intercept`), so an error looks the same wherever it comes from. What it costs: ten runs of `error:dump` in the build, since it renders one language a run and the Vite bundle writes a stylesheet's tag once a process, and a page a script asked for must be named in `frankenphp/error-pages.caddy`. `intercept` and the matchers run after the rewrite to `index.php`, so the language is worked out first, in a variable. Rejected: pages rendered by PHP on each error, for the reason above, and `Accept: text/html` as the sign of a visitor, which a crawler or a link checker doesn't send.
- **A file switches the site to "under repair".** It is one command, it needs neither a deploy nor PHP, and the next version ends it. Rejected: a variable of `deploy.env`, which needs the container recreated twice.
- **Forced command with the SHA as the command, compose files on stdin.** The job never chooses what runs, and the VPS needs no checkout. Rejected: a general SSH shell, and a webhook on the VPS, which needs another public endpoint.
- **Image tagged by SHA only, built alongside the tests.** A deploy is reproducible and a rollback is one tag. There is no `:latest`: the VPS pulls the SHA and nothing else reads it, so moving it would cost a GHCR login and write access in `deploy` for nothing. Building alongside the tests shortens push-to-deploy. A SHA tag no longer means its tests passed: roll back only to a commit whose CI run is green. `docker image prune --all` runs after each deploy, as SHA tags are never dangling; a prune failure only warns.
- **Skip a stale run instead of cancelling it.** Cancelling a deploy half-way is worse than skipping one that has not started.
- **Allowlist in Caddy.** See above. Rejected: a firewall rule, which blocks ACME validation.
- **IPv4 only for now.** Accepted until client addresses are preserved over IPv6.
- **Loopback always allowed, no separate health port.** The healthcheck goes through the real site (TLS, allowlist, PHP); published ports arrive from the bridge gateway, so loopback is unreachable from outside. Rejected: a second listener only for health.
- **The legal page gives no duration for the log, but the event that ends it.** Nothing in the site measures a time, and a number would be a promise nobody keeps. Rejected: removing the address from the log, which is what tells one visitor who breaks something from many.
- **The contact form sends during the request, and stores nothing.** A queue would answer faster and try again by itself, but it needs a worker process on a server with 2 GB, and it would keep the messages on the disk, which the legal page says the site doesn't. The visitor is the one who tries again, with his text still there. Rejected: a captcha or a mail service's API, which send the visitor's data to a third party, and an address on the page.
- **A filled hidden field is refused out loud.** Telling robots that they succeeded keeps them from learning, but a password manager or a form filler can fill the field for a person, who would then believe that a message left. A robot written for this one site gets through anyway.
- **curl sends the mail, not Symfony's SMTP transport.** That one limits each read, not the whole: a server that answered every 4 s was measured to hold the page until PHP killed it at 30 s, and the text was lost. Rejected: raising PHP's limit, which holds one of a few threads for longer; checking the time between two commands, which misses an answer that comes line by line. The rest of Symfony Mailer stays: the message, its headers, the DSN.
- **Migrations run when the container starts, and a failed one makes it unhealthy instead of stopping it.** The image carries its migrations, so production, dev, `make prod-test` and `make e2e` all run them the same way, and the VPS has nothing to install. By then the old container is gone: stopping would take the site down in a restart loop until somebody rolls back, for four numbers on the page. Rejected: a step in `deploy.sh` before `up`, which would keep the old version running when a migration fails, but covers production only and has to be installed by hand on the VPS. It becomes the better choice once a page can't do without the database.
- **A hard limit on the time a body takes, not an idle timeout.** FrankenPHP's `request_body_timeout` starts when a thread takes the request, so stalled requests that wait for a thread are cut off one wave after the other. An idle timeout alone also lets a byte now and then hold a thread. 5 s suits what the site receives, under 1 KB but for a long message of the contact form: a lost packet can be sent again twice. A form with an upload would need a longer limit. It doesn't stop a client that keeps opening such requests.
- **HSTS and immutable caching in `compose.prod.yaml`.** Dev on https://localhost is never pinned or cached. HSTS has no `includeSubDomains` because only the apex could pin the homelab's `*.home.erpeldinger.fr` names, and the apex sends no HSTS.
- **Brotli ahead of time, and no gzip or zstd copy.** Quality 11 is too slow for each request on one vCore, and costs the build nothing. A gzip copy of the game's script would save 4 % on what `encode` makes, for the few clients without Brotli. The copies have no address through a matcher, not through `hide`: `file_server` doesn't look for a copy that `hide` covers. They stay a year in the browser, as their file does: its name changes with its content.
- **Ports private unless written public.** Docker publishes ports ahead of the firewall: its NAT rule sends the packet through `FORWARD`, where its own accept comes before UFW's chains, so a published port is public whatever UFW says. The daemon therefore publishes a port without `host_ip` on loopback only (for networks created after that setting), `compose.yaml` gives the site's ports `0.0.0.0` explicitly, `make ports-test` fails if production publishes anything else, and `deploy.sh` refuses to start the site on a network that doesn't default to loopback, as on a reinstalled VPS that skipped the setting. Rejected: ufw-docker's rules in `DOCKER-USER`, a second place deciding what is open, and host networking, which removes the container's network isolation.
- **Compose files from the caller.** Accepted for now, with the root-equivalent key above. The hardening is to read them from the image instead (see [todo.md](todo.md)).
