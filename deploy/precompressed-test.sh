#!/bin/sh
# The files compressed when the image is built, on a running production image (make prod-test).
# Usage: precompressed-test.sh SITE SCRIPT COMPOSE, SCRIPT being the path of the site's script and
# COMPOSE the command of the stack. curl must decode Brotli and zstd.
set -eu

site=$1
script=$2
compose=$3
folder=$(mktemp -d)
trap 'rm -rf "$folder"' EXIT

fail() {
	echo "precompressed files: $*" >&2
	exit 1
}

get() { # get PATH ENCODINGS [curl option...]: the headers in head, the body as it is sent in body
	path=$1
	accepted=$2
	shift 2
	curl --insecure --silent --show-error --max-time 10 --header "Accept-Encoding: $accepted" \
		--dump-header "$folder/head" --output "$folder/body" "$@" "$site$path"
	tr -d '\r' < "$folder/head" > "$folder/headers"
	label="$path for '$accepted'"
}

status() { sed -n '1s/^[^ ]* \([0-9]*\).*/\1/p' "$folder/headers"; }

header() { sed -n "s/^$1: //Ip" "$folder/headers"; }

size() { wc -c < "$folder/body" | tr -d ' '; }

encoded() { # encoded ENCODING: how the last answer is encoded, once
	[ "$(status)" = 200 ] || fail "$label answers HTTP $(status)"
	[ "$(header content-encoding)" = "$1" ] || fail "$label comes in '$(header content-encoding)', not '$1'"
}

# The site's file, from the image.
original() { $compose exec -T php cat "public$1" > "$folder/original"; }

# As the browsers ask, in their order: Brotli wins, though they accept zstd too.
browser='gzip, deflate, br, zstd'

serves() { # serves PATH TYPE: the whole file to every client, in the encoding it reads
	original "$1"
	for case in "$browser=br" 'br=br' 'zstd=zstd' 'gzip=gzip' 'br;q=0, gzip=gzip' 'identity='; do
		get "$1" "${case%=*}"
		encoded "${case##*=}"
		header content-type | grep -q "^$2" || fail "$label has the type $(header content-type)"
		[ -n "$(header etag)" ] || fail "$label has no ETag"
		header vary | grep -iq accept-encoding || fail "$label does not vary with Accept-Encoding"
		get "$1" "${case%=*}" --compressed
		cmp -s "$folder/original" "$folder/body" || fail "$label is not the file once decoded"
	done
}

serves "$script" text/javascript
[ "$(header cache-control)" = 'public, max-age=31536000, immutable' ] || fail "$label is not immutable"

# Made ahead of time: the very bytes of the image, fewer than what Caddy makes for each request.
get "$script" zstd
flying=$(size)
get "$script" "$browser"
[ "$(size)" -lt "$flying" ] || fail "$label weighs $(size) bytes, and $flying in zstd on the fly"
[ "$(header content-length)" = "$(size)" ] || fail "$label does not say its length"
$compose exec -T php cat "public$script.br" | cmp -s - "$folder/body" || fail "$label is not the file of the image"
weight=$(size)

# An encoding has its own ETag, and the one it was given is still right.
tag=$(header etag)
get "$script" "$browser" --header "If-None-Match: $tag"
[ "$(status)" = 304 ] || fail "$label is sent again: HTTP $(status)"
get "$script" identity
[ "$(header etag)" != "$tag" ] || fail "$label has the ETag of the Brotli file"

stylesheet=$(curl --insecure --silent "$site/fr/" | sed -n 's|.*<link [^>]*rel="stylesheet" href="\(/build/[^"]*\)".*|\1|p' | head -1)
[ -n "$stylesheet" ] || fail 'the page has no stylesheet'
serves "$stylesheet" text/css
serves /favicon.svg image/svg+xml

# The compressed copies are no addresses of the site.
for path in "$script.br" /favicon.svg.br; do
	get "$path" "$browser"
	[ "$(status)" = 404 ] || fail "$path answers HTTP $(status)"
	! header cache-control | grep -q immutable || fail "the 404 of $path is kept for a year"
done

# A page is still compressed as it is made, and an error's page comes compressed ahead of time.
get /fr/ "$browser"
encoded zstd
get /fr/nowhere "$browser" --compressed
[ "$(status) $(header content-encoding)" = '404 br' ] || fail "$label answers $(status) in '$(header content-encoding)'"
grep -q '<html lang="fr">' "$folder/body" || fail "$label is not the page once decoded"

echo "built files sent in Brotli made ahead of time ($weight bytes for the script, $flying in zstd on the fly), right for every client"
