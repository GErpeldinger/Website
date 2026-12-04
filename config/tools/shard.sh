#!/bin/sh
# Usage: shard.sh INDEX COUNT [ROOT]: prints, comma-separated, the sources of shard INDEX (from 0) of COUNT.
# An empty shard fails: Stryker with nothing to mutate exits 0, which would turn the shard green.
# Tests: `make shard-test`.
set -euo pipefail

index=${1:?usage: shard.sh INDEX COUNT [ROOT]}
count=${2:?usage: shard.sh INDEX COUNT [ROOT]}
root=${3:-assets}

case $index$count in *[!0-9]* | '') echo "INDEX and COUNT must be whole numbers" >&2; exit 2 ;; esac
if [ "$count" -lt 1 ] || [ "$index" -ge "$count" ]; then
	echo "INDEX must be below COUNT, and COUNT at least 1" >&2
	exit 2
fi

LC_ALL=C find "$root" -name '*.ts' ! -name '*.d.ts' ! -path "$root/app.ts" | LC_ALL=C sort \
	| while IFS= read -r file; do printf '%s %s\n' "$(wc -c < "$file" | tr -d ' ')" "$file"; done \
	| awk -v index_="$index" -v count="$count" '
		{
			size[NR] = $1
			path[NR] = substr($0, length($1) + 2)
			total += $1
		}
		END {
			if (NR < count) {
				printf "COUNT is %d but there are only %d sources\n", count, NR > "/dev/stderr"
				exit 2
			}
			for (i = 1; i <= NR; i++) {
				shard = int((done + size[i] / 2) * count / total)
				if (shard >= count) shard = count - 1
				done += size[i]
				if (shard == index_) printf "%s%s", (n++ ? "," : ""), path[i]
			}
			if (!n) {
				printf "shard %d of %d has no source\n", index_, count > "/dev/stderr"
				exit 1
			}
			printf "\n"
		}'
