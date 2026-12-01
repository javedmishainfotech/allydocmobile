#!/bin/zsh
# Open Android Studio with a shell PATH that includes Homebrew's node.
# Android Studio launched from Dock/Spotlight often has no /usr/local/bin on PATH,
# which breaks Expo/RN Gradle scripts that call bare `node`.

set -euo pipefail

export PATH="/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin:${PATH:-}"
export JAVA_HOME="${JAVA_HOME:-/usr/local/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}"

PROJECT_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ANDROID_DIR="$PROJECT_ROOT/android"

if [[ ! -d "$ANDROID_DIR" ]]; then
  echo "Missing $ANDROID_DIR — run: npx expo prebuild --platform android"
  exit 1
fi

# Stop Gradle daemons that may have been started with a bad PATH
if [[ -x "$ANDROID_DIR/gradlew" ]]; then
  (cd "$ANDROID_DIR" && ./gradlew --stop >/dev/null 2>&1 || true)
fi

# Restart Android Studio so it inherits this shell PATH
osascript -e 'tell application "Android Studio" to quit' >/dev/null 2>&1 || true
sleep 1

open -a "Android Studio" "$ANDROID_DIR"
echo "Opened Android Studio with PATH including node at: $(command -v node)"
