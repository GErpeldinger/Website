#!/bin/sh
# Usage: quick-check.sh TARGET LOGS COMMAND [ARGUMENT...]: runs one check among others at once. Its
# output goes to LOGS/TARGET.log, and is only printed, in one piece, when it fails.
# Tests: `make quick-check-test`.
set -eu

usage='usage: quick-check.sh TARGET LOGS COMMAND [ARGUMENT...]'
target=${1:?$usage}
logs=${2:?$usage}
shift 2
: "${1:?$usage}"

start=$(date +%s)
status=0
"$@" > "$logs/$target.log" 2>&1 || status=$?
took="$(($(date +%s) - start)) s"
if [ "$status" -eq 0 ]; then
	echo "ok   $target ($took)"
	exit 0
fi
{
	printf '\n===== FAIL %s (%s)\n' "$target" "$took"
	cat "$logs/$target.log"
	printf '===== end of FAIL %s\n\n' "$target"
} >&2
exit "$status"
