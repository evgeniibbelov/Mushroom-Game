#!/usr/bin/env bash
# Build the game and push it to Amvera. Needs deploy/amvera/.git with an "origin" remote.
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build
rm -rf deploy/amvera/dist
cp -R dist deploy/amvera/dist
cd deploy/amvera
[ -d .git ] || { git init -q -b master; echo "Add remote: git remote add origin <URL from Amvera 'Репозиторий' tab>"; exit 1; }
git add -A
git commit -m "Deploy $(date -u +%Y-%m-%dT%H:%M:%SZ)" || echo "nothing to commit"
git push origin master
