#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
rm -rf rr/app/shared tsr/src/shared
mkdir -p rr/app tsr/src
cp -R shared/src rr/app/shared
cp -R shared/src tsr/src/shared
echo synced
