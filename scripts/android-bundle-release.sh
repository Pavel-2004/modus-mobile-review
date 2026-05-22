#!/usr/bin/env bash
# Build Play Store AAB with your upload keystore (password never stored in repo).
# Requires: android/keystore.properties with storeFile + keyAlias (passwords can be empty here).

set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/android"

if [[ ! -f keystore.properties ]]; then
  echo "Missing android/keystore.properties — copy keystore.properties.example"
  exit 1
fi

# Empty password: press Enter (same as keytool with no password).
# ${VAR+x} is empty only when VAR is unset (set-but-empty counts as set).
if [ -z "${MODUS_STORE_PASSWORD+x}" ]; then
  read -r -s -p "Keystore password (Enter if empty, like keytool): " MODUS_STORE_PASSWORD
  echo
  export MODUS_STORE_PASSWORD
fi

if [ -z "${MODUS_KEY_PASSWORD+x}" ]; then
  export MODUS_KEY_PASSWORD="${MODUS_STORE_PASSWORD}"
fi

./gradlew bundleRelease

echo
echo "AAB: $ROOT/android/app/build/outputs/bundle/release/app-release.aab"
