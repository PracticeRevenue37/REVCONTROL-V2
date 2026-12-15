#!/bin/bash
set -euo pipefail
# Keep application code outside public_html; cPanel supplies HOME for the account.
APP_ROOT="${CPANEL_APP_ROOT:-$HOME/apps/revcontrol}"
case "$APP_ROOT" in ""|/|"$HOME"|*/public_html|*/public_html/*) echo "Use a private app folder, not public_html or the account root." >&2; exit 1;; esac
if [ -x /opt/cpanel/ea-nodejs22/bin/node ]; then
  export PATH="/opt/cpanel/ea-nodejs22/bin:$PATH"
fi
node -e 'if (Number(process.versions.node.split(".")[0]) < 22) { console.error("Node.js 22 or newer is required."); process.exit(1); }'
test -f package.json
npm install --package-lock=false
NITRO_PRESET=node-server npm run build
test -f .output/server/index.mjs
# A failed earlier copy must not nest the new output under stale files.
mkdir -p "$APP_ROOT"
# Copy only runtime output, never the repository, secrets, or .git metadata.
test ! -L "$APP_ROOT/.output-next"
rm -rf "$APP_ROOT/.output-next"
cp -R .output "$APP_ROOT/.output-next"
cp package.json .npmrc "$APP_ROOT/"
if [ -d "$APP_ROOT/.output" ]; then
  rm -rf "$APP_ROOT/.output-previous"
  mv "$APP_ROOT/.output" "$APP_ROOT/.output-previous"
fi
mv "$APP_ROOT/.output-next" "$APP_ROOT/.output"
mkdir -p "$APP_ROOT/tmp"
touch "$APP_ROOT/tmp/restart.txt"
printf 'Application ready at %s. Register this folder in cPanel Node.js Application Manager.\n' "$APP_ROOT"
