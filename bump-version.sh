#!/usr/bin/env bash

set -uo pipefail

main() {
    if [ ! -f VERSION ]; then
        echo "Error: VERSION file not found"
        exit 1
    fi

    CURRENT=$(cat VERSION)
    IFS='.' read -r MAJOR MINOR PATCH <<< "$CURRENT"

    case "$1" in
        major)
            MAJOR=$((MAJOR + 1))
            MINOR=0
            PATCH=0
            ;;
        minor)
            MINOR=$((MINOR + 1))
            PATCH=0
            ;;
        patch)
            PATCH=$((PATCH + 1))
            ;;

        -major)
            (( MAJOR > 0 )) || { echo "Error: major version cannot be negative"; exit 1; }
            MAJOR=$((MAJOR - 1))
            MINOR=0
            PATCH=0
            ;;
        -minor)
            (( MINOR > 0 )) || { echo "Error: minor version cannot be negative"; exit 1; }
            MINOR=$((MINOR - 1))
            PATCH=0
            ;;
        -patch)
            (( PATCH > 0 )) || { echo "Error: patch version cannot be negative"; exit 1; }
            PATCH=$((PATCH - 1))
            ;;

        *)
            echo "Usage: ./bump-version.sh [major|minor|patch|-major|-minor|-patch]"
            exit 1
            ;;
    esac

    NEW="$MAJOR.$MINOR.$PATCH"
    echo "$NEW" > VERSION

    # Railway e Vercel buildam cada subdiretório isolado, então cada um leva sua cópia
    echo "$NEW" > api/VERSION
    echo "$NEW" > admin/VERSION
    echo "$NEW" > app/VERSION

    echo "Bumped $CURRENT → $NEW (and synced monorepo directories)"
}

main "$@"
