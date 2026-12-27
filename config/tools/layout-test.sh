#!/bin/sh
# Proves `make layout` refuses a declaration file under assets/, a class outside <Domain>/<Role> and
# a domain named after a role. Run with `make layout-test`.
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
stage() { # a path and the blob it holds, in the copy of the index
	GIT_INDEX_FILE=$index git update-index --add --cacheinfo "100644,$2,$1"
}
run() { GIT_INDEX_FILE=$index make layout > "$output" 2>&1; }
layout() { # the path to add to the index, if any
	cp "$real" "$index"
	[ $# -eq 0 ] || stage "$1" "$blob"
	run
}
# Adds each class to the index with its test, so that only the rule at stake can refuse it.
classes() { # the paths under src/ without .php
	cp "$real" "$index"
	code=$(printf '<?php\n' | git hash-object -w --stdin)
	for class in "$@"; do
		stage "src/$class.php" "$code"
		stage "tests/${class}Test.php" "$blob"
	done
	run
}

if layout; then pass "accepts the tree as it is"; else fail "accepts the tree as it is"; fi

for path in assets/env.d.ts assets/game/tier/tier.d.ts assets/game/x.d.mts assets/x.d.cts assets/styles/app.d.css.ts; do
	if ! layout "$path" && grep -q "declaration file.*$path" "$output"; then pass "refuses $path"; else fail "refuses $path"; fi
done

if layout tests/tools/matter.d.ts; then pass "accepts one outside assets/"; else fail "accepts one outside assets/"; fi

# Sky is a domain the Makefile has never heard of.
if classes Sky/Service/Daylight Sky/Enum/TimeOfDay Sky/Twig/SkyExtension; then
	pass "accepts a new domain"
else
	fail "accepts a new domain"
fi

for class in Thing Board/Thing Board/Model/Thing Board/Service/Deeper/Thing Controller/Service/Thing; do
	if ! classes "$class" && grep -q "<Domain>/<Role>.*src/$class.php" "$output"; then
		pass "refuses the place of src/$class.php"
	else
		fail "refuses the place of src/$class.php"
	fi
done

[ "$failures" -eq 0 ]
