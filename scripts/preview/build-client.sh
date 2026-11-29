#!/bin/bash
# Headless preview without Vite: bundles the client and the REAL wild-rose
# engine class with esbuild, for machines where Vite's native binaries are
# missing (CI, Linux sandboxes). On Windows just use `npm run dev`.
#
#   ESBUILD=/path/to/esbuild ENGINE=../engine scripts/preview/build-client.sh
#   node scripts/preview/server.mjs .preview/site     # http://localhost:5199/?engine=http://localhost:5199
#   node scripts/preview/shoot.mjs <url> 1600 900 base|power|freespins|buypower
set -e
# Git Bash on Windows: keep "/" defines and the engine path out of MSYS path conversion.
export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL="*"
cd "$(dirname "$0")/../.."
ESBUILD=${ESBUILD:-npx esbuild}
ENGINE=${ENGINE:-../engine}
OUT=.preview/site
rm -rf .preview && mkdir -p $OUT
cp -r public/assets $OUT/assets
sed 's#<script type="module" src="/src/main.ts"></script>#<script type="module" src="/main.js"></script>#' index.html > $OUT/index.html
$ESBUILD src/main.ts --bundle --format=esm --target=es2022 --outfile=$OUT/main.js \
  --define:import.meta.env.BASE_URL='"/"' --define:import.meta.env.DEV=true --define:import.meta.env.PROD=false --define:import.meta.env.MODE='"development"' --log-level=warning
case "$ENGINE" in /*) ENGINE_IMPORT=$ENGINE;; *) ENGINE_IMPORT=../$ENGINE;; esac
echo "export { WildRose } from '$ENGINE_IMPORT/src/engines/wild-rose/engine';" > .preview/engine-entry.ts
$ESBUILD .preview/engine-entry.ts --bundle --platform=node --format=esm --outfile=.preview/engine.bundle.mjs --log-level=warning
echo "built .preview/"
