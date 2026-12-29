#!/bin/sh
# Usage: mutation-stamp.sh record|reuse BASE COMMANDS: runs COMMANDS, and when they pass on a clean
# tree, stamps that state. `reuse` runs nothing where that stamp exists. The stamps are in
# git's common directory, for every worktree. Tests: `make mutation-stamp-test`.
set -eu

usage='usage: mutation-stamp.sh record|reuse BASE COMMANDS'
mode=${1:?$usage}
base=${2:?$usage}
commands=${3:?$usage}
case $mode in record | reuse) ;; *) echo "$usage" >&2; exit 2 ;; esac
stamps=$(git rev-parse --path-format=absolute --git-common-dir)/mutation-stamps
kept=10

# Prints the key of this state, or nothing for one no key can tell: a tree that isn't HEAD's, files
# git is told not to look at, no BASE, no image.
key() {
	git diff --quiet && git diff --cached --quiet || return 0
	[ -z "$(git ls-files --others --exclude-standard)" ] || return 0
	! git ls-files -v | grep -q '^[a-zS]' || return 0
	commit=$(git rev-parse --verify --quiet "$base^{commit}") || return 0
	# The base images have moving tags, so the Dockerfile doesn't say what an image holds.
	images=$(docker image inspect --format '{{json .RootFS.Layers}}' \
		"${IMAGES_PREFIX:-}app-php-dev" "${IMAGES_PREFIX:-}app-node" 2> /dev/null) || return 0
	{
		git rev-parse 'HEAD^{tree}'
		printf '%s\n' "$commit" "$commands" "$images"
		# Symfony reads these, and git ignores them. vendor/ and node_modules/ stand for their lockfiles.
		git ls-files --others --ignored --exclude-standard -- '.env*' config | while IFS= read -r file; do
			echo "$file $(git hash-object "$file")"
		done
	} | git hash-object --stdin
}

before=$(key)
if [ "$mode" = reuse ] && [ -n "$before" ] && [ -f "$stamps/$before" ]; then
	echo "Mutation testing: not run again, it passed $(cat "$stamps/$before") on these exact files, against the same $base."
	exit 0
fi

sh -c "$commands"

# A file changed meanwhile: the run may have read either version. One put back since isn't seen.
if [ -z "$before" ] || [ "$before" != "$(key)" ]; then exit 0; fi
mkdir -p "$stamps"
echo "on $(date '+%Y-%m-%d at %H:%M') in $PWD" > "$stamps/$before"
# shellcheck disable=SC2012
ls -t "$stamps" | tail -n "+$((kept + 1))" | while IFS= read -r old; do rm -f "$stamps/$old"; done
