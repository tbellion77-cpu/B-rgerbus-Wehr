#!/usr/bin/env bash
# Baut die App und lädt sie ins Vercel-Projekt "buergerbus-wehr" (immer von diesem Mac, sonst fehlt die 3D-Welt).
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build
D="$(mktemp -d)/buergerbus-wehr"
cp -Rc out "$D"  # Klon spart Platz
cp deploy/vercel.json "$D/vercel.json"
cd "$D"
npx -y vercel@latest link --yes --project buergerbus-wehr >/dev/null
npx -y vercel@latest deploy --prod --yes
rm -rf "$D"
