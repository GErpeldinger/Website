#!/bin/sh
# Tests changed-lines.sh, in a repository of its own. Run with `make changed-lines-test`.
set -u

here=$(cd "$(dirname "$0")" && pwd)
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
failures=0

check() { # description, expected
	actual=$(sh "$here/changed-lines.sh" HEAD)
	if [ "$2" = "$actual" ]; then
		echo "ok   $1"
	else
		echo "FAIL $1: expected [$2], got [$actual]"
		failures=$((failures + 1))
	fi
	git reset -q --hard && git clean -qfd
}
edit() { # sed script, file
	sed "$1" "$2" > "$root/edited" && cat "$root/edited" > "$2" && rm "$root/edited"
}

# A commit's hook sets these for the repository it runs in.
unset GIT_DIR GIT_INDEX_FILE GIT_WORK_TREE GIT_PREFIX
cd "$root" || exit 1
git init -q
git config user.name test
git config user.email test@example.com
git config core.hooksPath /dev/null
mkdir -p assets/game src
seq 1 40 > assets/game/a.ts
seq 101 140 > assets/game/b.ts
seq 1 9 > assets/app.ts
seq 1 9 > src/other.ts
git add . && git commit -qm base

check 'nothing changed' ''

edit 's/^20$/x/' assets/game/a.ts
check 'a line, with those around it' 'assets/game/a.ts:18-22'

edit 's/^1$/x/' assets/game/a.ts
check 'never before the first line' 'assets/game/a.ts:1-3'

edit 's/^10$/x/;s/^15$/x/;s/^30$/x/' assets/game/a.ts
check 'close changes in one range, far ones apart' 'assets/game/a.ts:8-17,assets/game/a.ts:28-32'

edit '20,25d' assets/game/a.ts
check 'the neighbours of removed lines' 'assets/game/a.ts:17-22'

edit 's/^20$/++ b\/x.ts/' assets/game/a.ts
edit 's/^120$/x/' assets/game/b.ts
check 'two files, one with a line that looks like a header' 'assets/game/a.ts:18-22,assets/game/b.ts:18-22'

seq 1 5 > assets/game/new.ts
check 'an untracked file, whole' 'assets/game/new.ts'

seq 1 5 > assets/game/new.ts && git add .
edit 's/^20$/x/' assets/game/a.ts
check 'a staged new file, whole' 'assets/game/a.ts:18-22,assets/game/new.ts'

git mv assets/game/a.ts assets/game/moved.ts
edit 's/^20$/x/' assets/game/moved.ts
check 'a renamed file, under its new name' 'assets/game/moved.ts:18-22'

git rm -q assets/game/a.ts
edit 's/^5$/x/' assets/app.ts
edit 's/^5$/x/' src/other.ts
check 'neither a removed file, nor the entry, nor another folder' ''

if [ "$failures" -gt 0 ]; then exit 1; fi
