#!/usr/bin/env bash
# Build the game and upload dist/ to Layero (https://understory.layero.app/).
# Needs a one-time login: npx layero@latest login
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build
npx layero@latest deploy --prebuilt dist --name "Understory" --address understory -y
