#!/usr/bin/env bash
# Prints the Android native fingerprint of the project (same hash EAS stores on a build).
# With --check, also tells whether an installable APK with this native code exists:
# a GitHub release built by eas-build.yml, or a finished EAS cloud build on the preview channel.
# Writes `fingerprint=` and `has_apk=` to $GITHUB_OUTPUT when it is set.
set -euo pipefail

fp=$(npx expo-updates fingerprint:generate --platform android \
  | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).hash))')
short=${fp:0:12}
echo "Android native fingerprint: $fp"

has_apk=false
if [[ "${1:-}" == "--check" ]]; then
  if gh release list --limit 100 --json name --jq '.[].name' | grep -q "$short"; then
    has_apk=true
    echo "Found a GitHub release APK with fingerprint $short."
  elif eas build:list --platform android --channel preview --status finished --limit 20 --json --non-interactive \
      | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const fp=process.argv[1];process.exit(JSON.parse(s).some(b=>b.fingerprint?.hash===fp)?0:1)})' "$fp"; then
    has_apk=true
    echo "Found an EAS cloud build with fingerprint $short."
  else
    echo "No APK has this native code yet."
  fi
fi

if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
  echo "fingerprint=$fp" >> "$GITHUB_OUTPUT"
  echo "short=$short" >> "$GITHUB_OUTPUT"
  echo "has_apk=$has_apk" >> "$GITHUB_OUTPUT"
fi
