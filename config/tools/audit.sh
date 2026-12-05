#!/bin/sh
# `audit.sh composer|pnpm`: audits the production dependencies. Neither tool expires an ignore, so
# audit-ignore.txt (tool, ID, last day, reason) holds them and this script hands them to the tool on a
# temporary copy of the manifests. An entry past its last day is not applied and fails the run.
set -eu

tool=${1-}
here=$(cd "$(dirname "$0")" && pwd)
list=${AUDIT_IGNORE_FILE:-$here/audit-ignore.txt}
today=$(printf '%s' "${AUDIT_TODAY:-$(date +%F)}" | sed 's/-//g')

# pnpm's level: the production dependencies are the browser bundle's, so a low or moderate
# advisory (a ReDoS, say) is noise, and a high one is worth a fix.
PNPM_LEVEL=high

case $tool in
	composer | pnpm) ;;
	*)
		echo "usage: audit.sh composer|pnpm" >&2
		exit 2
		;;
esac

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/copy"
status=0

fail() {
	echo "audit-ignore.txt: $1" >&2
	exit 2
}
# One JSON object, id to reason, from a file of "id<TAB>reason" lines.
json_map() {
	awk -F'\t' 'BEGIN { printf "{" } { printf "%s\"%s\":\"%s\"", (NR > 1 ? "," : ""), $1, $2 } END { printf "}" }' "$1"
}

# Validates every entry, whichever tool it is for. This tool's live ones are kept, in a file named
# after the column: composer's "abandoned" entries are Composer's too.
while read -r entry_tool id until reason || [ -n "$entry_tool" ]; do
	case $entry_tool in '' | '#'*) continue ;; esac
	case $entry_tool in
		composer | pnpm | abandoned) ;;
		*) fail "unknown tool '$entry_tool' (composer, pnpm or abandoned)" ;;
	esac
	case $entry_tool:$id in
		pnpm:GHSA-* | abandoned:*/*) ;;
		composer:*[!A-Za-z0-9-]* | composer:) fail "$id: a composer advisory ID is letters, digits and dashes" ;;
		composer:*) ;;
		pnpm:*) fail "$id: pnpm only ignores a GHSA" ;;
		*) fail "$id: an abandoned entry names a vendor/package" ;;
	esac
	month=${until#*-}
	month=${month%-*}
	day=${until##*-}
	case $until:$month:$day in
		[0-9][0-9][0-9][0-9]-??-??:0[1-9]:0[1-9] | [0-9][0-9][0-9][0-9]-??-??:0[1-9]:[12][0-9] | [0-9][0-9][0-9][0-9]-??-??:0[1-9]:3[01]) ;;
		[0-9][0-9][0-9][0-9]-??-??:1[0-2]:0[1-9] | [0-9][0-9][0-9][0-9]-??-??:1[0-2]:[12][0-9] | [0-9][0-9][0-9][0-9]-??-??:1[0-2]:3[01]) ;;
		*) fail "$id needs a valid YYYY-MM-DD last day, got '$until'" ;;
	esac
	case $reason in
		'' | *'"'* | *'\'*) fail "$id needs a reason without a double quote or backslash" ;;
	esac
	[ "$entry_tool" = "$tool" ] || { [ "$tool:$entry_tool" = composer:abandoned ] || continue; }
	if [ "$(printf '%s' "$until" | sed 's/-//g')" -lt "$today" ]; then
		echo "audit-ignore.txt: the ignore of $id ended on $until ($reason): fix it, extend it or remove it" >&2
		status=1
		continue
	fi
	printf '%s\t%s\n' "$id" "$reason" >> "$tmp/$entry_tool"
done < "$list"

case $tool in
	composer)
		cp composer.json composer.lock "$tmp/copy/"
		if [ -s "$tmp/composer" ]; then
			composer config --working-dir="$tmp/copy" --json audit.ignore "$(json_map "$tmp/composer")"
		fi
		if [ -s "$tmp/abandoned" ]; then
			composer config --working-dir="$tmp/copy" --json audit.ignore-abandoned "$(json_map "$tmp/abandoned")"
		fi
		# --no-dev: the production image installs without the dev packages. The abandoned policy
		# is audit.abandoned in composer.json.
		composer audit --working-dir="$tmp/copy" --locked --no-dev || status=1
		;;
	pnpm)
		# Assumes the project has no pnpm-workspace.yaml (none is tracked): the copy gets only ours.
		cp package.json pnpm-lock.yaml "$tmp/copy/"
		if [ -s "$tmp/pnpm" ]; then
			{
				echo 'audit:'
				echo '  ignore:'
				cut -f1 "$tmp/pnpm" | sed 's/^/    - /'
			} > "$tmp/copy/pnpm-workspace.yaml"
		fi
		(cd "$tmp/copy" && pnpm audit --prod --audit-level="$PNPM_LEVEL") || status=1
		;;
esac

exit "$status"
