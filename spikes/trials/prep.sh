#!/bin/bash
# usage: prep.sh <a|b|c> <t1|t2|t3> <1|2>  -> prints the temp dir
set -e
T=/tmp/trial; mkdir -p $T
D=$T/$1-$2-r$3
test -e "$D" && { echo "exists: $D" >&2; exit 1; }
cp -Rc <repo>/spikes/trials/skel-$1 "$D"
echo "$D"
