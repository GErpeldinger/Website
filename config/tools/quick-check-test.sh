#!/bin/sh
# Tests quick-check.sh. Run with `make quick-check-test`.
set -u

here=$(cd "$(dirname "$0")" && pwd)
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
failures=0

check() { # description, expected, actual
	if [ "$2" = "$3" ]; then
		echo "ok   $1"
	else
		echo "FAIL $1: expected [$2], got [$3]"
		failures=$((failures + 1))
	fi
}
quick() { sh "$here/quick-check.sh" "$@" > "$root/out" 2> "$root/err"; }
seconds() { sed 's/([0-9]* s)/(N s)/'; }

quick good "$root" sh -c 'echo noise; echo more >&2'
check 'passes' 0 $?
check 'says so in one line' 'ok   good (N s)' "$(seconds < "$root/out")"
check 'keeps the rest for the log' 'noise more' "$(paste -sd' ' - < "$root/good.log")"
check 'prints no error' '' "$(cat "$root/err")"

quick bad "$root" sh -c 'echo "a b"; echo why >&2; exit 3'
check 'gives the exit code' 3 $?
check 'does not say it passes' '' "$(cat "$root/out")"
check 'prints the output of a failure, between its names' '|===== FAIL bad (N s)|a b|why|===== end of FAIL bad|' \
	"$(seconds < "$root/err" | paste -sd'|' -)"

quick good "$root" true
check 'replaces the log of the last run' '' "$(cat "$root/good.log")"

if quick bad "$root"; then status=0; else status=1; fi
check 'refuses to run nothing' 1 "$status"

if [ "$failures" -gt 0 ]; then exit 1; fi
echo "all passed"
