#!/bin/sh
set -eu

project="$(CDPATH='' cd -P -- "$(dirname -- "$0")/.." && pwd -P)"
portal_site="${PARLIAMENT_WATCH_PORTAL_SITE:-$project/../../../lajh87/repos/mac-mini-portal/site}"
test -f "$portal_site/index.html"
target="$portal_site/parliament-watch"
mkdir -p "$target"
for asset in index.html styles.css app.mjs parliament.mjs snapshot.json; do
    install -m 644 "$project/dist/$asset" "$target/$asset"
done
mkdir -p "$target/briefings"
for briefing in "$project"/dist/briefings/*.html; do
    install -m 644 "$briefing" "$target/briefings/"
done
