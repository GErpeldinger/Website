#!/bin/sh
# Usage: heavy-run.sh NAME COMMAND [ARGUMENT...]: runs COMMAND once no other heavy run is going on in
# a checkout of this repository, and says what it waits for. No lock on CI, without lockf (macOS), or
# inside a heavy run. Tests: `make heavy-run-test`.
set -eu

name=${1:?usage: heavy-run.sh NAME COMMAND [ARGUMENT...]}
shift
: "${1:?usage: heavy-run.sh NAME COMMAND [ARGUMENT...]}"
lockf=${LOCKF:-/usr/bin/lockf}

if [ -n "${CI:-}" ] || [ -n "${HEAVY_RUN:-}" ] || [ ! -x "$lockf" ]; then exec "$@"; fi

lock=$(git rev-parse --path-format=absolute --git-common-dir)/heavy-run.lock
export HEAVY_RUN=1
# The lock is on this descriptor, which COMMAND and its children inherit: the system frees it with the
# last of them, however they end. A container is not one: it may outlive its docker client.
exec 9>> "$lock"
"$lockf" -s -t 0 9 || {
	echo "Waiting for the heavy run of $(cat "$lock")"
	"$lockf" 9
}
echo "$PWD: $name, since $(date +%H:%M)" > "$lock"
exec "$@"
