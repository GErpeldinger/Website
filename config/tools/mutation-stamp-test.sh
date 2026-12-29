#!/bin/sh
# Tests mutation-stamp.sh, in a repository of its own, with a fake docker. Run with
# `make mutation-stamp-test`.
set -u

here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$(mktemp -d)" && pwd -P)
trap 'rm -rf "$root"' EXIT
failures=0

stamp() { # mode, a mark that tells its commands from others: they note the run, then do $does
	sh "$here/mutation-stamp.sh" "$1" "$base" ": '$2'; echo ran >> '$root/runs'; $does" > "$root/said" 2>&1
}
verdict() { # expected, description, from a reuse that would run
	rm -f "$root/runs"
	stamp reuse "$what"
	if [ -e "$root/runs" ]; then actual=runs; else actual=reuses; fi
	if [ "$1" = "$actual" ]; then
		echo "ok   $1: $2"
	else
		echo "FAIL $1: $2, but it $actual"
		cat "$root/said"
		failures=$((failures + 1))
	fi
}
# Back to the state of the stamp, and only its stamp left: a `reuse` that runs leaves one.
fresh() {
	git checkout -q main && git reset -q --hard start && git clean -qfdx
	rm -rf .git/mutation-stamps
	echo layers > "$root/layers"
	what=files
	base=base
	does=true
	stamp record files
}
commit() { git add -A && git commit -qm "$1"; }

# A commit's hook sets these for the repository it runs in.
unset GIT_DIR GIT_INDEX_FILE GIT_WORK_TREE GIT_PREFIX
mkdir "$root/bin" "$root/repo"
cat > "$root/bin/docker" <<EOF
#!/bin/sh
cat '$root/layers'
EOF
chmod +x "$root/bin/docker"
PATH="$root/bin:$PATH"
cd "$root/repo" || exit 1
git init -qb main
git config user.name test
git config user.email test@example.com
git config core.hooksPath /dev/null
echo '.env.*local' > .gitignore
echo one > source.ts
commit base
git branch base
echo two > source.ts
commit start
git tag start

fresh
verdict reuses 'the same state'
fresh
rm -rf .git/mutation-stamps
verdict runs 'no stamp'
verdict reuses 'after a reuse that ran and passed'

fresh
git commit -q --amend -m 'another message'
verdict reuses 'another commit of the same tree'
git worktree add -q "$root/other" main -f 2> /dev/null
cd "$root/other" || exit 1
verdict reuses 'another worktree on the same tree'
cd "$root/repo" || exit 1
git worktree remove --force "$root/other"

fresh
echo three > source.ts
verdict runs 'an unstaged change'
fresh
echo three > source.ts
git add .
verdict runs 'a staged change'
commit three
verdict runs 'another tree'
fresh
echo x > new.ts
verdict runs 'an untracked file'
fresh
echo x > .env.test.local
verdict runs 'an ignored file Symfony reads'
fresh
git update-index --assume-unchanged source.ts
echo three > source.ts
verdict runs 'a change git is told to ignore'
git update-index --no-assume-unchanged source.ts
fresh
what='more files'
verdict runs 'other files or options'
fresh
git branch -f base start
verdict runs 'another commit of BASE'
git branch -f base start~1
fresh
echo other > "$root/layers"
verdict runs 'other images'

fresh
rm -rf .git/mutation-stamps
does='exit 3'
stamp record files
status=$?
if [ "$status" = 3 ]; then echo 'ok   gives the exit code'; else echo "FAIL exit code $status"; failures=$((failures + 1)); fi
verdict runs 'a run that failed'
fresh
rm -rf .git/mutation-stamps
does='echo three > source.ts'
stamp record files
git checkout -q source.ts
verdict runs 'a file changed during the run'
fresh
rm -rf .git/mutation-stamps
base=missing
stamp record files
verdict runs 'no BASE'
fresh
stamp reuse files && grep -q 'not run again, it passed on ' "$root/said" \
	&& echo 'ok   says it runs nothing' || { echo 'FAIL says it runs nothing'; failures=$((failures + 1)); }

fresh
for i in $(seq 1 12); do stamp record "files $i"; done
kept=$(find .git/mutation-stamps -type f | wc -l | tr -d ' ')
if [ "$kept" = 10 ]; then echo 'ok   keeps the 10 latest stamps'; else echo "FAIL keeps $kept stamps"; failures=$((failures + 1)); fi
what='files 12'
verdict reuses 'the latest of many'

if [ "$failures" -gt 0 ]; then exit 1; fi
echo "all passed"
