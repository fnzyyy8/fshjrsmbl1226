#!/usr/bin/env bash
# Stops the build or update when EXPO_PUBLIC_API_URL (the server address baked into the bundle,
# see src/services/api.ts) is missing or not HTTPS: release builds would then fail every request.
# Warns when the server does not answer /up. The value comes from the EXPO_PUBLIC_API_URL
# repository variable (Settings > Secrets and variables > Actions > Variables).
set -euo pipefail

url="${EXPO_PUBLIC_API_URL:-}"
url="${url%/}"

if [ -z "$url" ]; then
  echo "::error::Set the EXPO_PUBLIC_API_URL repository variable (Settings > Secrets and variables > Actions > Variables), e.g. https://jars.jargas-pgas.my.id"
  exit 1
fi

if [[ ! "$url" =~ ^https:// ]]; then
  echo "::error::EXPO_PUBLIC_API_URL must start with https:// (Android release builds block plain HTTP): $url"
  exit 1
fi

if curl -fsS -o /dev/null --max-time 15 "$url/up"; then
  echo "Server: $url (/up answered)"
else
  echo "::warning::$url/up did not answer. The app is still built with this address."
fi

echo "Server address in this bundle: \`$url\`" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
