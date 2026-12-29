#!/bin/sh
# Tests heavy-run.sh, in a repository of its own. Run with `make heavy-run-test`.
set -u

here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$(mktemp -d)" && pwd -P)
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
heavy() { sh "$here/heavy-run.sh" "$@"; }
until_line() { # a file, waited for 10 s at most until it holds something
	tries=300
	while [ ! -s "$1" ] && [ "$tries" -gt 0 ]; do sleep 0.1; tries=$((tries - 1)); done
	[ -s "$1" ] || fail "nothing came in $1"
}

# A commit's hook sets GIT_* for the repository it runs in; CI and HEAVY_RUN turn the lock off.
unset GIT_DIR GIT_INDEX_FILE GIT_WORK_TREE GIT_PREFIX CI HEAVY_RUN
git init -q "$root/main"
cd "$root/main" || exit 1
git -c user.name=test -c user.email=test@example.com -c core.hooksPath=/dev/null commit -q --allow-empty -m base
git worktree add -q "$root/other"

check 'runs the command with its arguments' 'a b|c' "$(heavy 'a name' printf '%s|%s' 'a b' c)"
heavy 'a name' sh -c 'exit 7'
check 'gives its exit code' 7 $?
check 'without lockf, runs at once' done "$(LOCKF=/missing heavy 'a name' echo done)"
if heavy 'a name' > /dev/null 2>&1; then fail 'refuses to run nothing'; else pass 'refuses to run nothing'; fi

if [ ! -x /usr/bin/lockf ]; then
	echo 'skip the lock itself: no lockf here'
	[ "$failures" -eq 0 ]
	exit
fi

# Holds the lock until the file `free` exists, 20 s at most, in a child of the command: `$holder` is
# the command itself, as every step to it is an exec.
holder() {
	rm -f "$root/held" "$root/free" "$root/order"
	cat > "$root/child.sh" <<-EOF
		echo held > '$root/held'
		tries=200
		while [ ! -e '$root/free' ] && [ "\$tries" -gt 0 ]; do sleep 0.1; tries=\$((tries - 1)); done
		echo first >> '$root/order'
	EOF
	sh "$here/heavy-run.sh" first sh -c "sh '$root/child.sh'; echo 'the parent lives' >> '$root/order'" &
	holder=$!
	until_line "$root/held"
}

check 'a run inside a run does not wait for itself' inner "$(heavy outer sh "$here/heavy-run.sh" inner echo inner)"

holder
(cd "$root/other" && heavy 'second' sh -c "echo second >> '$root/order'" > "$root/said") &
waiting=$!
until_line "$root/said"
check 'on CI, runs at once' ci "$(CI=1 heavy ci echo ci)"
touch "$root/free"
wait "$holder" "$waiting"
check 'another worktree waits' 'first the parent lives second' "$(tr '\n' ' ' < "$root/order" | sed 's/ $//')"
case $(cat "$root/said") in
	"Waiting for the heavy run of $root/main: first, since "*) pass 'says what it waits for' ;;
	*) fail "says what it waits for: $(cat "$root/said")" ;;
esac

# Only the command is killed: its child goes on, and the lock with it.
holder
kill -9 "$holder"
wait "$holder" 2> /dev/null
heavy next sh -c "echo next >> '$root/order'" > "$root/said" &
waiting=$!
until_line "$root/said"
touch "$root/free"
wait "$waiting"
check 'a killed run keeps the lock until its last process ends' 'first next' "$(tr '\n' ' ' < "$root/order" | sed 's/ $//')"

if [ "$failures" -gt 0 ]; then exit 1; fi
echo "all passed"
