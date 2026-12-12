#!/usr/bin/env bash
set -euo pipefail

mkdir -p /watch
shopt -s nullglob
for torrent in /downloads/complete/*.torrent; do
  cp "$torrent" /watch/
done
chown -R abc:abc /watch
