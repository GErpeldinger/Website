#!/bin/sh
# Tests in-batches.sh. Run with `make in-batches-test`.
set -u

here=$(cd "$(dirname "$0")" && pwd)
failures=0

check() { # description, expected, actual
	if [ "$2" = "$3" ]; then
		echo "ok   $1"
	else
		echo "FAIL $1: expected [$2], got [$3]"
		failures=$((failures + 1))
	fi
}
# Each run of the command as a line, then the exit code.
batches() { # size, list, command...
	sh "$here/in-batches.sh" "$@" | paste -sd' ' -
}
code() {
	sh "$here/in-batches.sh" "$@" > /dev/null 2>&1
	echo $?
}

check "cuts the list, the last batch shorter" "-m a,b -m c,d -m e" "$(batches 2 a,b,c,d,e echo -m)"
check "leaves no empty batch after a full one" "a,b c,d" "$(batches 2 a,b,c,d echo)"
check "runs a short list at once" "a,b" "$(batches 5 a,b echo)"
check "keeps the lines of a file, and a file named twice" "a.ts:1-3 a.ts:9-9" "$(batches 1 a.ts:1-3,a.ts:9-9 echo)"
check "passes when every batch does" 0 "$(code 1 a,b true)"

fails_on() { batches 1 a,b,c sh -c 'echo "$1"; [ "$1" != '"$1"' ]' sh; }
check "goes on after a batch that fails" "a b c" "$(fails_on a)"
for bad in a b c; do
	check "fails when batch $bad does" 1 "$(code 1 a,b,c sh -c "[ \"\$1\" != $bad ]" sh)"
done
check "refuses an empty list" 0 "$([ "$(code 2 '' true)" -ne 0 ]; echo $?)"
check "refuses to run nothing" 0 "$([ "$(code 2 a)" -ne 0 ]; echo $?)"

[ "$failures" -eq 0 ] || exit 1
