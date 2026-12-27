#!/bin/sh
# The error pages of a running production image (make prod-test).
# Usage: error-pages-test.sh SITE CASE [SCRIPT], SCRIPT being the path of the site's script, for denied.
# The case says in which state the caller put the site: open, denied (allowlist), repair or broken (PHP).
set -eu

site=$1
answer=$(mktemp)
trap 'rm -f "$answer"' EXIT

fail() {
	echo "error page: $*" >&2
	exit 1
}

get() { # get PATH [curl option...]: the headers and the body, without carriage returns
	path=$1
	shift
	curl --insecure --silent --show-error --max-time 10 --include "$@" "$site$path" | tr -d '\r' > "$answer"
}

status() { sed -n '1s/^[^ ]* \([0-9]*\).*/\1/p' "$answer"; }

page() { # page STATUS LOCALE PATH [curl option...]: expects the page of the error
	code=$1
	locale=$2
	shift 2
	get "$@"
	label="$1 ($code, $locale)"
	[ "$(status)" = "$code" ] || fail "$label answers HTTP $(status)"
	grep -q "<html lang=\"$locale\">" "$answer" || fail "$label is not the page, or not in its language"
	grep -qE "(Erreur|Error) $code" "$answer" || fail "$label shows another error"
	[ "$(grep -ic '^cache-control:' "$answer")" = 1 ] && grep -iqx 'cache-control: no-store' "$answer" || fail "$label may be stored"
	for header in 'content-type: text/html' 'vary: accept-language' "content-security-policy: default-src 'self'" \
		'x-content-type-options: nosniff' 'x-frame-options: DENY' 'referrer-policy: ' 'strict-transport-security: '; do
		grep -iq "^$header" "$answer" || fail "$label has no header $header"
	done
	! grep -iqE '^(server|x-powered-by):' "$answer" || fail "$label names the server"
	! grep -qE '<script|<style|[[:space:]]style=|[[:space:]]on[a-z]+=' "$answer" || fail "$label has something inline or a script"
	stylesheet=$(sed -n 's|.*<link [^>]*rel="stylesheet" href="\(/build/assets/errors-[^"]*\)".*|\1|p' "$answer")
	[ -n "$stylesheet" ] || fail "$label has no stylesheet"
	[ "$(wc -c < "$answer")" -lt 100000 ] || fail "$label weighs $(wc -c < "$answer") bytes"
}

own() { # own STATUS PATH [curl option...]: expects an answer that is not a page
	code=$1
	shift
	get "$@"
	[ "$(status)" = "$code" ] || fail "$1 answers HTTP $(status), not $code"
	! grep -q '<main class="error"' "$answer" || fail "$1 gets a page, and a script asked for it"
}

case $2 in
open)
	page 404 fr /fr/nowhere
	page 404 en /en/nowhere --header 'Accept-Language: fr'
	page 404 fr /nowhere
	page 404 fr /nowhere --header 'Accept-Language: fr-FR,fr;q=0.9,en;q=0.8'
	page 404 en /nowhere --header 'Accept-Language: en'
	page 404 en /nowhere --header 'Accept-Language: es-ES,de;q=0.9,en-GB;q=0.8,fr;q=0.7'
	page 404 fr /fr/nowhere --request POST --data name=value
	page 404 fr /errors/fr/404.html
	own 404 /build/assets/nowhere.js
	own 404 /build/.vite/manifest.json
	own 405 /counts --request DELETE
	;;
denied)
	page 403 fr /fr/
	page 403 en /en/
	page 403 en / --header 'Accept-Language: en-US,en;q=0.9'
	own 200 "$stylesheet" --output /dev/null --dump-header -
	font=$(curl --insecure --silent "$site$stylesheet" | grep -o '/build/assets/baloo-2-[^)"]*\.woff2' | head -1)
	own 200 "$font" --output /dev/null --dump-header -
	own 403 "$3"
	own 403 "$stylesheet/../${3##*/}" --path-as-is
	own 403 "$stylesheet%2F..%2F${3##*/}" --path-as-is
	page 403 fr /images/portrait-128.webp
	page 403 fr /favicon.svg
	own 403 /counts
	own 403 '/.well-known/mercure?match=board'
	;;
repair)
	page 503 fr /fr/
	grep -iqx 'retry-after: 300' "$answer" || fail 'the repair does not say when to come back'
	page 503 en /en/nowhere
	own 200 "$stylesheet" --output /dev/null --dump-header -
	own 200 /favicon.svg
	own 503 /counts
	own 200 '/.well-known/mercure?match=board' --no-show-error --max-time 2
	;;
broken)
	page 500 fr /fr/
	page 500 en /en/
	;;
*) fail "unknown case $2" ;;
esac
echo "error pages right when the site is $2"
