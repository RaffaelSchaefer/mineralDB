#!/usr/bin/env bash
# Auf dem virtuellen Desktop der CI auch ohne FUSE das fertige Paket starten.
set -euo pipefail
test "$#" -eq 1
test -s "$1.sig"
export XDG_DATA_HOME
XDG_DATA_HOME=$(mktemp -d)
node scripts/test-mcp.mjs "$1" --appimage-extract-and-run
"$1" --appimage-extract-and-run &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT

for _ in {1..40}; do
  kill -0 "$pid"
  if [[ -s "$XDG_DATA_HOME/de.mineraldb.sammlung/Mineralien.sqlite" ]] &&
    xdotool search --onlyvisible --name '^Crystal journey$' >/dev/null; then
    echo "Crystal journey opened its window and created the collection database."
    exit 0
  fi
  sleep 1
done
echo "AppImage startup timed out." >&2
exit 1
