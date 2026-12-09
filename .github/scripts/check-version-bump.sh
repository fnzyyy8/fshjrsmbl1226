#!/usr/bin/env bash
# Stops the APK build when an APK with the same app version but other native code already exists.
# runtimeVersion follows the app version (policy appVersion), so that build would let OTA updates
# reach old APKs that lack the new native code. Usage: check-version-bump.sh <android fingerprint>
set -euo pipefail

fp="${1:?usage: check-version-bump.sh <android fingerprint>}"
short=${fp:0:12}
version=$(node -p "require('./app.json').expo.version")

# GitHub releases made by eas-build.yml: "JARS preview <version> #<run> (native <short>)"
if ! releases=$(gh release list --limit 100 --json name --jq '.[].name'); then
  echo "::error::Could not list GitHub releases."
  exit 1
fi
# EAS cloud builds on the preview channel
if ! builds=$(eas build:list --platform android --channel preview --status finished --limit 50 --json --non-interactive); then
  echo "::error::Could not list EAS builds. Is the EXPO_TOKEN repository secret set?"
  exit 1
fi

conflict=$(VERSION="$version" FP="$fp" SHORT="$short" RELEASES="$releases" BUILDS="$builds" node -e '
const {VERSION, FP, SHORT, RELEASES, BUILDS} = process.env;
const fromReleases = RELEASES.split("\n")
  .map((name) => name.match(/^JARS preview (\S+) #\d+ \(native (\w+)\)/))
  .filter((m) => m && m[1] === VERSION && m[2] !== SHORT)
  .map((m) => m[0]);
const fromBuilds = JSON.parse(BUILDS)
  .filter((b) => b.appVersion === VERSION && b.fingerprint?.hash && b.fingerprint.hash !== FP)
  .map((b) => `EAS build ${b.id} (native ${b.fingerprint.hash.slice(0, 12)})`);
console.log([...fromReleases, ...fromBuilds].join("\n"));
')

if [[ -n "$conflict" ]]; then
  echo "::error::Native code changed but the app version is still $version. Raise \"version\" in app.json."
  echo "APKs with version $version and other native code:"
  echo "$conflict"
  exit 1
fi
echo "No APK with version $version and other native code."
