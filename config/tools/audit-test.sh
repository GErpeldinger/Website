#!/bin/sh
# Tests audit.sh against a fake `composer` and `pnpm`. Run with `make audit-test`.
set -u

here=$(cd "$(dirname "$0")" && pwd)
audit="$here/audit.sh"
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

# The fakes log what they were given. The fake composer only knows `config --json <key> <value>`
# for the two audit keys, and applies it to files next to the manifest as the real one does to
# composer.json; `audit` prints them.
mkdir "$root/bin"
cat > "$root/bin/composer" <<'COMPOSER'
#!/bin/sh
dir=
for arg in "$@"; do
	case $arg in --working-dir=*) dir=${arg#--working-dir=} ;; esac
done
case $1 in
	config)
		[ "$3" = --json ] || exit 99
		case $4 in
			audit.ignore) printf '%s' "$5" > "$dir/ignore.json" ;;
			audit.ignore-abandoned) printf '%s' "$5" > "$dir/abandoned.json" ;;
			*) exit 99 ;;
		esac
		;;
	audit)
		echo "composer $*" >> "$FAKE_LOG"
		echo "ignore: $(cat "$dir/ignore.json" 2> /dev/null)" >> "$FAKE_LOG"
		echo "abandoned: $(cat "$dir/abandoned.json" 2> /dev/null)" >> "$FAKE_LOG"
		echo "files: $(cd "$dir" && ls | grep -v -e ignore.json -e abandoned.json | paste -sd, -)" >> "$FAKE_LOG"
		exit "${FAKE_FAIL:-0}"
		;;
	*) exit 99 ;;
esac
COMPOSER
cat > "$root/bin/pnpm" <<'PNPM'
#!/bin/sh
echo "pnpm $*" >> "$FAKE_LOG"
echo "workspace: $(cat pnpm-workspace.yaml 2> /dev/null | paste -sd'|' -)" >> "$FAKE_LOG"
echo "files: $(ls | paste -sd, -)" >> "$FAKE_LOG"
exit "${FAKE_FAIL:-0}"
PNPM
chmod +x "$root/bin/composer" "$root/bin/pnpm"
export PATH="$root/bin:$PATH" FAKE_LOG="$root/log"

# A project to audit; the script reads its manifests from the current directory.
mkdir "$root/project"
cd "$root/project" || exit 1
echo '{}' > composer.json
echo '{}' > composer.lock
echo '{"name":"x"}' > package.json
echo 'lockfileVersion: 1' > pnpm-lock.yaml
manifests() { cksum composer.json composer.lock package.json pnpm-lock.yaml; }
before=$(manifests)

export AUDIT_TODAY=2026-06-15
list="$root/ignore.txt"
export AUDIT_IGNORE_FILE="$list"

# The log of the run is in $FAKE_LOG, its output in $root/out, and it returns its status.
run() { # tool
	: > "$FAKE_LOG"
	sh "$audit" "$1" > "$root/out" 2>&1
}
log() { sed -n "$1p" "$FAKE_LOG"; }

: > "$list"
run composer
check "composer: no entry, exit 0" 0 $?
check "composer: audits the locked production packages" "--locked --no-dev" "$(log 1 | sed 's/.*--working-dir=[^ ]* //')"
check "composer: no entry, nothing ignored" "ignore: " "$(log 2)"
check "composer: the copy holds the manifest and lock only" "files: composer.json,composer.lock" "$(log 4)"

run pnpm
check "pnpm: audits production dependencies at the high level" "pnpm audit --prod --audit-level=high" "$(log 1)"
check "pnpm: no entry, no workspace file" "workspace: " "$(log 2)"
check "pnpm: the copy holds the manifest and lockfile only" "files: package.json,pnpm-lock.yaml" "$(log 3)"

cat > "$list" <<'LIST'
# a comment

composer PKSA-aaaa-bbbb 2026-06-15 Reachable only from the admin, which is not shipped.
composer CVE-2026-0001 2026-12-31 Awaiting an upstream release.
abandoned acme/old-lib 2026-07-01 Replaced next sprint.
pnpm GHSA-xxxx-yyyy-zzzz 2026-09-01 Build-time only.
LIST

run composer
check "composer: its entries become audit.ignore, an entry on its last day included" \
	'ignore: {"PKSA-aaaa-bbbb":"Reachable only from the admin, which is not shipped.","CVE-2026-0001":"Awaiting an upstream release."}' \
	"$(log 2)"
check "composer: abandoned entries become audit.ignore-abandoned" 'abandoned: {"acme/old-lib":"Replaced next sprint."}' "$(log 3)"
run pnpm
check "pnpm: only its entries become audit.ignore" "workspace: audit:|  ignore:|    - GHSA-xxxx-yyyy-zzzz" "$(log 2)"
[ ! -e pnpm-workspace.yaml ] && pass "the audit writes no workspace file in the project" || fail "the audit writes no workspace file in the project"
check "the audit leaves the manifests as they were" "$before" "$(manifests)"

cat > "$list" <<'LIST'
composer PKSA-old 2026-06-14 Was waiting for a fix.
composer PKSA-new 2026-06-15 Still waiting.
abandoned acme/old-lib 2026-06-14 Was replaced.
LIST
run composer
check "an expired entry fails the run" 1 $?
check "an expired entry is not applied" 'ignore: {"PKSA-new":"Still waiting."}' "$(log 2)"
check "an expired abandoned entry is not applied" 'abandoned: ' "$(log 3)"
grep -q 'PKSA-old ended on 2026-06-14' "$root/out" && pass "the expired entry is named" || fail "the expired entry is named"

run pnpm
check "another tool's expired entry does not fail this one" 0 $?

# A real audit failure, with no expired entry to explain the status.
: > "$list"
export FAKE_FAIL=1
run composer
check "composer's failure fails the run" 1 $?
run pnpm
check "pnpm's failure fails the run" 1 $?
unset FAKE_FAIL

# No newline after the last entry.
printf 'composer PKSA-last 2026-06-30 No newline.' > "$list"
run composer
check "a last line without a newline still applies" 'ignore: {"PKSA-last":"No newline."}' "$(log 2)"

invalid() { # entry
	printf '%s\n' "$1" > "$list"
	run composer
	check "refuses [$1]" 2 $?
}
invalid 'composer PKSA-x soon Reason.'
invalid 'composer PKSA-x 2026-06-30'
invalid 'composer PKSA-x 2026-06-30 A "quoted" reason.'
invalid 'composer PKSA-x 2026-06-30 A back\slash reason.'
invalid 'composer PKSA-x 2026-6-30 Short date.'
invalid 'composer PKSA-x 2026-13-01 No such month.'
invalid 'composer PKSA-x 2026-00-10 No such month.'
invalid 'composer PKSA-x 2026-06-32 No such day.'
invalid 'composer PKSA-x 2026-06-00 No such day.'
invalid 'npm PKSA-x 2026-06-30 Unknown tool.'
invalid 'composer PKSA/x 2026-06-30 Not an advisory ID.'
invalid 'pnpm CVE-2026-0001 2026-06-30 Not a GHSA.'
invalid 'abandoned acme 2026-06-30 Not a vendor/package.'
# Another tool's entry is checked too, so a typo is caught whichever audit runs first.
printf 'pnpm CVE-2026-0001 2026-06-30 Not a GHSA.\n' > "$list"
run pnpm
check "refuses a bad entry of its own tool" 2 $?
printf 'composer PKSA-x 2026-13-30 Bad month.\n' > "$list"
run pnpm
check "refuses a bad entry of the other tool" 2 $?

printf 'composer PKSA-x 2026-06-30 Reason.\n' > "$list"
sh "$audit" npm > /dev/null 2>&1
check "refuses an unknown tool argument" 2 $?
sh "$audit" > /dev/null 2>&1
check "refuses no tool argument" 2 $?

[ "$failures" -eq 0 ] || {
	echo "$failures failed"
	exit 1
}
echo "all passed"
