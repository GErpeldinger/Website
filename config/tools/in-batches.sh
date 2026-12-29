#!/bin/sh
# Usage: in-batches.sh SIZE LIST COMMAND [ARGUMENT...]: runs COMMAND with, as its last argument, at
# most SIZE items of the comma-separated LIST at a time. Every batch runs; one that fails fails the
# whole. Tests: `make in-batches-test`.
set -eu

size=${1:?usage: in-batches.sh SIZE LIST COMMAND [ARGUMENT...]}
list=${2:?usage: in-batches.sh SIZE LIST COMMAND [ARGUMENT...]}
shift 2
: "${1:?usage: in-batches.sh SIZE LIST COMMAND [ARGUMENT...]}"

status=0
while [ -n "$list" ]; do
	batch=$(echo "$list" | cut -d, -f"1-$size")
	list=${list#"$batch"}
	list=${list#,}
	"$@" "$batch" || status=1
done
exit "$status"
