#!/bin/sh
# Usage: changed-lines.sh BASE: prints, comma-separated, the lines of the TypeScript sources changed
# since BASE, as Stryker's --mutate takes them (file.ts:FROM-TO). A new file comes whole.
# Tests: `make changed-lines-test`.
set -eu

base=${1:?usage: changed-lines.sh BASE}
# Stryker only makes a mutant that fits in its range whole: 2 lines around a change let in the short
# statements it is a part of. Where lines were only removed, their neighbours are what changed.
around=2

{
	git -c core.quotePath=false diff -U0 --no-color --no-ext-diff --src-prefix=a/ --dst-prefix=b/ \
		--diff-filter=ACMR --merge-base "$base" -- 'assets/*.ts' ':!assets/app.ts'
	git ls-files --others --exclude-standard -- 'assets/*.ts' ':!assets/app.ts' | sed 's/^/untracked /'
} | awk -v around="$around" '
	function add(range) { printf "%s%s", (n++ ? "," : ""), range }
	function flush() { if (to) add(path ":" from "-" to); to = 0 }
	/^untracked / { flush(); add(substr($0, 11)); next }
	/^diff --git / { flush(); header = 1; added = 0; next }
	header && /^new file mode / { added = 1; next }
	header && /^\+\+\+ b\// { path = substr($0, 7); if (added) add(path); next }
	/^@@ / {
		header = 0
		if (added) next
		split(substr($3, 2), at, ",")
		count = at[2] == "" ? 1 : at[2]
		first = at[1] - around
		last = at[1] + (count ? count - 1 : 1) + around
		if (first < 1) first = 1
		if (to && first <= to + 1) { to = last; next }
		flush()
		from = first
		to = last
	}
	END { flush(); if (n) printf "\n" }'
