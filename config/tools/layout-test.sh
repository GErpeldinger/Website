#!/bin/sh
# Proves `make layout` refuses a declaration file under assets/. Run with `make layout-test`.
# On a copy of the index: `git ls-files` reads nothing else, so no file is created.
set -u
unset MAKEFLAGS MFLAGS

index=$(mktemp)
output=$(mktemp)
trap 'rm -f "$index" "$output"' EXIT
real=${GIT_INDEX_FILE:-$(git rev-parse --git-path index)}
blob=$(git rev-parse :Makefile)
failures=0

pass() { echo "ok   $1"; }
fail() {
	echo "FAIL $1"
	cat "$output"
	failures=$((failures + 1))
}
layout() { # the path to add to the index, if any
	cp "$real" "$index"
	[ $# -eq 0 ] || GIT_INDEX_FILE=$index git update-index --add --cacheinfo "100644,$blob,$1"
	GIT_INDEX_FILE=$index make layout > "$output" 2>&1
}

if layout; then pass "accepts the tree as it is"; else fail "accepts the tree as it is"; fi

for path in assets/env.d.ts assets/game/tier/tier.d.ts assets/game/x.d.mts assets/x.d.cts assets/styles/app.d.css.ts; do
	if ! layout "$path" && grep -q "declaration file.*$path" "$output"; then pass "refuses $path"; else fail "refuses $path"; fi
done

if layout tests/tools/matter.d.ts; then pass "accepts one outside assets/"; else fail "accepts one outside assets/"; fi

[ "$failures" -eq 0 ]
