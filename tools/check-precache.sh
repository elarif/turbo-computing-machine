#!/usr/bin/env bash
set -euo pipefail

# Vérifie le site préparé comme le fait le workflow Pages :
# sw.js doit référencer exactement les fichiers présents.
cd "$(dirname "${BASH_SOURCE[0]}")/.."

mkdir -p _site
cp index.html styles.css manifest.webmanifest sw.js _site/
cp -R js icons _site/
touch _site/.nojekyll

missing=$(sed -n "s|^  '\./\(.*\)',$|_site/\1|p" sw.js |
  while read -r f; do [ -e "$f" ] || echo "absent: $f"; done)
if [ -n "$missing" ]; then
  echo "$missing" >&2
  exit 1
fi
grep -q "kakooma-v1" _site/sw.js
echo "assets precache : tous présents"
