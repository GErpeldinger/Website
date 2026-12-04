#!/bin/sh
# Tests shard.sh. Run with `make shard-test`.
set -u

here=$(cd "$(dirname "$0")" && pwd)
shard="$here/shard.sh"
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
failures=0

pass() { echo "ok   $1"; }
fail() {
	echo "FAIL $1"
	failures=$((failures + 1))
}
check() { # description, expected, actual
	if [ "$2" = "$3" ]; then pass "$1"; else fail "$1: expected [$2], got [$3]"; fi
}
bytes() { head -c "$1" /dev/zero | tr '\0' x > "$2"; }

src="$root/assets"
mkdir -p "$src/game/a" "$src/controllers"
bytes 900 "$src/game/a/big.ts"
bytes 500 "$src/game/mid.ts"
bytes 400 "$src/controllers/c.ts"
bytes 300 "$src/game/d.ts"
bytes 100 "$src/zz.ts"
# A file named like the Vite entry, in a subfolder, is a source.
bytes 50 "$src/game/app.ts"
# Never mutated: the Vite entry, declaration files, other extensions.
bytes 5000 "$src/app.ts"
bytes 5000 "$src/types.d.ts"
bytes 5000 "$src/style.css"

cd "$root" || exit 1
all="assets/controllers/c.ts,assets/game/a/big.ts,assets/game/app.ts,assets/game/d.ts,assets/game/mid.ts,assets/zz.ts"
sorted() { tr ',' '\n' | LC_ALL=C sort | paste -sd, -; }

check "one shard holds every source" "$all" "$(sh "$shard" 0 1 | sorted)"

# Contiguous runs of the sorted paths, cut at a third of the 2250 bytes: 750 and 1500.
check "shard 0 of 3" "assets/controllers/c.ts" "$(sh "$shard" 0 3)"
check "shard 1 of 3" "assets/game/a/big.ts,assets/game/app.ts" "$(sh "$shard" 1 3)"
check "shard 2 of 3" "assets/game/d.ts,assets/game/mid.ts,assets/zz.ts" "$(sh "$shard" 2 3)"

parts=$(for i in 0 1 2 3; do sh "$shard" "$i" 4; done | sorted)
check "shards are disjoint and complete" "$all" "$parts"

if sh "$shard" 0 7 > /dev/null 2>&1; then fail "refuses more shards than sources"; else pass "refuses more shards than sources"; fi
if sh "$shard" 0 1 "$root/missing" > /dev/null 2>&1; then fail "refuses a missing root"; else pass "refuses a missing root"; fi

# One file holds every byte, so shard 0 is empty: it must fail, not mutate nothing.
empty="$root/empty"
mkdir "$empty"
bytes 1000 "$empty/a.ts"
: > "$empty/b.ts"
: > "$empty/c.ts"
if sh "$shard" 0 3 "$empty" > /dev/null 2>&1; then fail "refuses an empty shard"; else pass "refuses an empty shard"; fi

# A 40-byte edit moves at most the files at a cut.
before=$(for i in 0 1 2; do sh "$shard" "$i" 3 | tr ',' '\n' | sed "s|^|$i |"; done | LC_ALL=C sort -k2)
bytes 940 "$src/game/a/big.ts"
after=$(for i in 0 1 2; do sh "$shard" "$i" 3 | tr ',' '\n' | sed "s|^|$i |"; done | LC_ALL=C sort -k2)
moved=$(printf '%s\n%s\n' "$before" "$after" | LC_ALL=C sort | uniq -u | wc -l | tr -d ' ')
check "a small edit moves at most one file" "0" "$((moved > 2 ? 1 : 0))"
bytes 900 "$src/game/a/big.ts"

check "the root is an argument" "$src/zz.ts" "$(sh "$shard" 0 1 "$src" | tr "," "\n" | grep zz)"

for bad in "3 3" "0 0" "x 2" "1 y" ""; do
	# shellcheck disable=SC2086
	if sh "$shard" $bad > /dev/null 2>&1; then fail "rejects [$bad]"; else pass "rejects [$bad]"; fi
done

[ "$failures" -eq 0 ] || { echo "$failures failure(s)"; exit 1; }
echo "all passed"
