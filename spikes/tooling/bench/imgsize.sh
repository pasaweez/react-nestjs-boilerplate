#!/usr/bin/env bash
# Image size three ways: unpacked disk usage (docker images), docker save tar bytes, gzip of that tar (about registry pull size).
# Usage: bench/imgsize.sh <image>...
for i in "$@"; do
  unpacked=$(docker images "$i" --format '{{.Size}}' | head -1)
  tar=$(docker save "$i" | wc -c | tr -d ' ')
  gz=$(docker save "$i" | gzip -6 | wc -c | tr -d ' ')
  echo "$i unpacked=$unpacked save_tar_MB=$((tar/1000000)) gzip_MB=$((gz/1000000))"
done
