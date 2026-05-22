#!/usr/bin/env bash
# Run from repo root: bash scripts/android-release-bundle.sh
# Fixes: wrong rm paths when cwd is android/, CMake clean failures, file locks in node_modules.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "==> Stopping Gradle daemons (releases file locks)"
(cd android && ./gradlew --stop) 2>/dev/null || true

echo "==> Removing Android & native caches (paths relative to repo root)"
rm -rf android/app/.cxx android/app/build android/build

echo "==> Removing locked / stale node_modules/*/android/build (common macOS issue)"
rm -rf node_modules/expo-modules-core/android/build
rm -rf node_modules/@react-native-async-storage/async-storage/android/build
rm -rf node_modules/react-native-gesture-handler/android/build

echo "==> bundleRelease (do NOT use ./gradlew clean before this — it breaks CMake codegen)"
export NODE_ENV="${NODE_ENV:-production}"
cd android
./gradlew bundleRelease "$@"

echo "==> Done: app/build/outputs/bundle/release/app-release.aab"
