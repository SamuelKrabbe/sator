#!/usr/bin/env bash

set -euo pipefail

main() {
    if [ ! -f VERSION ]; then
        echo "Error: VERSION file not found"
        exit 1
    fi

    CURRENT=$(cat VERSION)
    IFS='.' read -r MAJOR MINOR PATCH <<< "$CURRENT"

    case "$1" in
      major)   MAJOR=$((MAJOR + 1)); MINOR=0; PATCH=0 ;;
      minor) MINOR=$((MINOR + 1)); PATCH=0 ;;
      patch)  PATCH=$((PATCH + 1)) ;;
      *)
        echo "Usage: ./bump-version.sh [major|minor|patch]"
        exit 1
        ;;
    esac

    NEW="$MAJOR.$MINOR.$PATCH"
    echo "$NEW" > VERSION

    # Update the master version
    echo "$NEW" > VERSION
    
    # Sync version to subdirectories for isolated Railway and Vercel builds
    echo "$NEW" > api/VERSION
    echo "$NEW" > admin/VERSION
    echo "$NEW" > app/VERSION
    
    echo "Bumped $CURRENT → $NEW (and synced monorepo directories)"
}

main "$@"
