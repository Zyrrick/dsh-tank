#!/usr/bin/env bash
set -euo pipefail
if [ "$#" != 2 ]; then echo "Usage: $0 <BOJI checkout> <absolute output binary>" >&2; exit 2; fi
checkout="$(cd "$1" && pwd)"
out="$2"
if [[ "$out" != /* ]] || [[ -e "$out" ]]; then echo 'Output must be an unused absolute path.' >&2; exit 2; fi
commit=734d98d52493a143482bd3aeefb918cd7a8d2ddc
patch="$(cd "$(dirname "$0")" && pwd)/boji-observer.patch"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
git -C "$checkout" archive "$commit" | tar -x -C "$tmp"
(cd "$tmp" && git apply --check "$patch" && git apply "$patch" && go build -buildvcs=false -o "$out" ./src)
