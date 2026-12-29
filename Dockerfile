#syntax=docker/dockerfile:1

# Versions. The Debian release is pinned: the production stage runs on debian:13-slim (trixie),
# so the binaries built here must come from the same release.
FROM dunglas/frankenphp:1-php8.6-trixie AS frankenphp_upstream

# Node for the Vite dev server and the JS checks, and the stage that builds the assets for production.
# Here so Dependabot updates it. Node 25 and later ship no Corepack: npm installs the exact pnpm
# that package.json pins, so a new pnpm release never runs before it is pinned.
FROM node:26-alpine AS node_tools
COPY package.json /tmp/package.json
RUN npm install --global "$(node -p "require('/tmp/package.json').packageManager")" \
    && rm /tmp/package.json

# Builds the front-end assets. Only /app/public/build leaves this stage: production has no Node.
FROM node_tools AS assets_builder
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY assets ./assets
COPY config/tools/vite.config.ts ./config/tools/
RUN pnpm run build

# The different stages of this Dockerfile are meant to be built into separate images
# https://docs.docker.com/build/building/multi-stage/#stop-at-a-specific-build-stage
# https://docs.docker.com/reference/compose-file/build/#target


# Base FrankenPHP image
FROM frankenphp_upstream AS frankenphp_base

SHELL ["/bin/bash", "-euxo", "pipefail", "-c"]

WORKDIR /app

# persistent deps
# hadolint ignore=DL3008
RUN <<-EOF
	apt-get update
	apt-get install -y --no-install-recommends \
		file \
		git
	install-php-extensions \
		@composer \
		apcu \
		intl \
		mbstring \
		opcache \
		zip
	rm -rf /var/lib/apt/lists/*
EOF

# https://getcomposer.org/doc/03-cli.md#composer-allow-superuser
ENV COMPOSER_ALLOW_SUPERUSER=1

ENV PHP_INI_SCAN_DIR=":$PHP_INI_DIR/app.conf.d"

###> recipes ###
###< recipes ###

COPY --link frankenphp/conf.d/10-app.ini $PHP_INI_DIR/app.conf.d/
COPY --link --chmod=755 frankenphp/docker-entrypoint.sh /usr/local/bin/docker-entrypoint
COPY --link frankenphp/Caddyfile /etc/frankenphp/Caddyfile

ENTRYPOINT ["docker-entrypoint"]

HEALTHCHECK --start-period=60s CMD ["php", "-r", "exit(is_file('/tmp/migrations-failed') || false === @file_get_contents('http://localhost:2019/metrics', context: stream_context_create(['http' => ['timeout' => 5]])) ? 1 : 0);"]
CMD [ "frankenphp", "run", "--config", "/etc/frankenphp/Caddyfile" ]

# Dev FrankenPHP image
FROM frankenphp_base AS frankenphp_dev

# Repeated until hadolint inherits the parent stage SHELL: https://github.com/hadolint/hadolint/pull/1258
SHELL ["/bin/bash", "-euxo", "pipefail", "-c"]

ENV APP_ENV=dev

# turbocov 0.2.0 gives Pest the coverage its mutation testing and impact analysis need. Built in its
# PCOV mode (Pest only detects pcov or Xdebug), so php --ri pcov must report it. Pinned by commit
# and by the SHA-256 of its archive, which is the code that gets compiled.
ARG TURBOCOV_COMMIT=9c55c459f7808aaa935b3f3057f3265de9a63bdf
ARG TURBOCOV_SHA256=38f5edbf099fe8071cf7f72c496e0d3709721b04ebe4aa48d9a4e8f3369eb580

# dev dependencies
RUN <<-EOF
	mv "$PHP_INI_DIR/php.ini-development" "$PHP_INI_DIR/php.ini"
	curl -fsSL -o /tmp/turbocov.tar.gz "https://github.com/shipmonk-rnd/turbocov/archive/${TURBOCOV_COMMIT}.tar.gz"
	echo "${TURBOCOV_SHA256}  /tmp/turbocov.tar.gz" | sha256sum --check --strict -
	mkdir /tmp/turbocov
	tar -xzf /tmp/turbocov.tar.gz -C /tmp/turbocov --strip-components=1
	(cd /tmp/turbocov && phpize && ./configure --enable-turbocov-impersonate-pcov && make -j"$(nproc)" && make install)
	rm -rf /tmp/turbocov /tmp/turbocov.tar.gz
	git config --system --add safe.directory /app
EOF

COPY --link frankenphp/conf.d/20-app.dev.ini $PHP_INI_DIR/app.conf.d/
RUN php --ri pcov | grep 'Registered as => pcov' >/dev/null

CMD [ "frankenphp", "run", "--config", "/etc/frankenphp/Caddyfile", "--watch" ]

# Builder for the prod FrankenPHP image
FROM frankenphp_base AS frankenphp_prod_builder

# Repeated until hadolint inherits the parent stage SHELL: https://github.com/hadolint/hadolint/pull/1258
SHELL ["/bin/bash", "-euxo", "pipefail", "-c"]

ENV APP_ENV=prod

RUN mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"

COPY --link frankenphp/conf.d/20-app.prod.ini $PHP_INI_DIR/app.conf.d/

# prevent the reinstallation of vendors at every changes in the source code
COPY --link composer.* symfony.* ./
RUN composer install --no-cache --prefer-dist --no-dev --no-autoloader --no-scripts --no-progress

# copy sources; the front-end sources and tooling stay in assets_builder, only its output comes
COPY --link --exclude=frankenphp/ --exclude=assets/ --exclude=package.json --exclude=pnpm-lock.yaml --exclude=config/tools/ . ./
COPY --link --from=assets_builder /app/public/build public/build
# The error pages show the game's monkey.
COPY --link assets/game/look/monkey.svg assets/game/look/

RUN <<-EOF
	mkdir -p var/cache var/data var/log var/share
	composer dump-autoload --classmap-authoritative --no-dev
	composer dump-env prod
	composer run-script --no-dev post-install-cmd
	# The error pages, as files Caddy serves without PHP. A run a page: the bundle writes the tag of
	# the stylesheet once a process.
	for locale in fr en; do
		for code in 403 404 500 502 503; do
			DEFAULT_LOCALE=$locale bin/console error:dump --no-interaction "errors/$locale" "$code"
		done
	done
	chmod +x bin/console
	chmod -R g=u var
	sync
EOF

# Collect shared libraries needed by FrankenPHP and PHP extensions
# hadolint ignore=DL3008,SC3054
RUN <<-'EOF'
	apt-get update
	apt-get install -y --no-install-recommends libtree
	mkdir -p /tmp/libs
	BINARIES=(frankenphp php file)
	for target in $(printf '%s\n' "${BINARIES[@]}" | xargs -I{} which {}) \
		$(find "$(php -r 'echo ini_get("extension_dir");')" -maxdepth 2 -name "*.so"); do
		libtree -pv "$target" 2>/dev/null | grep -oP '(?:── )\K/\S+(?= \[)' | while IFS= read -r lib; do
			[ -f "$lib" ] && cp -n "$lib" /tmp/libs/
		done
	done
	rm -rf /var/lib/apt/lists/*
EOF

# The Brotli copies of the files that only change with the image: the public ones and the error pages.
FROM node_tools AS precompressor
COPY config/tools/precompress.ts /tmp/
COPY --from=frankenphp_prod_builder /app/public /app/public
COPY --from=frankenphp_prod_builder /app/errors /app/errors
RUN node /tmp/precompress.ts /app/public /compressed/public \
    && node /tmp/precompress.ts /app/errors /compressed/errors

# Prod FrankenPHP image
FROM debian:13-slim AS frankenphp_prod

SHELL ["/bin/bash", "-euxo", "pipefail", "-c"]

ENV APP_ENV=prod
ENV PHP_INI_SCAN_DIR=":/usr/local/etc/php/app.conf.d"

COPY --from=frankenphp_prod_builder /usr/local/bin/frankenphp /usr/local/bin/frankenphp
COPY --from=frankenphp_prod_builder /usr/local/bin/php /usr/local/bin/php
COPY --from=frankenphp_prod_builder /usr/local/bin/docker-php-entrypoint /usr/local/bin/docker-php-entrypoint
COPY --from=frankenphp_prod_builder /usr/local/lib/php/extensions /usr/local/lib/php/extensions
COPY --from=frankenphp_prod_builder /tmp/libs /usr/lib

COPY --from=frankenphp_prod_builder /usr/local/etc/php/conf.d /usr/local/etc/php/conf.d
COPY --from=frankenphp_prod_builder /usr/local/etc/php/php.ini /usr/local/etc/php/php.ini
COPY --from=frankenphp_prod_builder /usr/local/etc/php/app.conf.d /usr/local/etc/php/app.conf.d

COPY --from=frankenphp_prod_builder /etc/frankenphp/Caddyfile /etc/frankenphp/Caddyfile
COPY --link frankenphp/error-pages.caddy /etc/frankenphp/error-pages.caddy

# CA certificates for TLS, file/libmagic for Symfony MIME type detection
COPY --from=frankenphp_prod_builder /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --from=frankenphp_prod_builder /etc/ssl/openssl.cnf /etc/ssl/openssl.cnf
COPY --from=frankenphp_prod_builder /usr/bin/file /usr/bin/file
COPY --from=frankenphp_prod_builder /usr/lib/file/magic.mgc /usr/lib/file/magic.mgc

ENV  OPENSSL_CONF=/etc/ssl/openssl.cnf XDG_CONFIG_HOME=/config XDG_DATA_HOME=/data SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt

RUN <<-EOF
	mkdir -p /data/caddy /config/caddy
	chown -R www-data:www-data /data /config
	# Remove setuid/setgid bits
	find / -perm /6000 -type f -exec chmod a-s {} + 2>/dev/null || true
EOF

COPY --link --exclude=var --from=frankenphp_prod_builder /app /app
COPY --link --from=precompressor /compressed /app
# Group 0 + g=u for arbitrary-UID runtimes (e.g. OpenShift).
COPY --chown=www-data:0 --from=frankenphp_prod_builder /app/var /app/var
RUN chmod g=u /app/var

COPY --link --chmod=755 frankenphp/docker-entrypoint.sh /usr/local/bin/docker-entrypoint

# www-data, numeric so runtimes can verify runAsNonRoot
USER 33

WORKDIR /app

ENTRYPOINT ["docker-entrypoint"]

# The home route through Caddy (TLS, allowlist, PHP); one bare host name assumed. The dev stage keeps
# the metrics probe on purpose.
HEALTHCHECK --start-period=60s CMD ["php", "-r", "$h = getenv('SERVER_NAME') ?: 'localhost'; exit(is_file('/tmp/migrations-failed') || false === @file_get_contents('https://127.0.0.1/', context: stream_context_create(['http' => ['timeout' => 5, 'header' => \"Host: $h\"], 'ssl' => ['verify_peer' => false, 'verify_peer_name' => false, 'peer_name' => $h]])) ? 1 : 0);"]
CMD [ "frankenphp", "run", "--config", "/etc/frankenphp/Caddyfile" ]
