D=$(dirname "$0")
for c in "q3-A-noinit dist/a/spec.js" "q3-A-init dist/a/spec.js INIT=1" "q3-B-noinit dist/b/spec.js" "q3-B-init dist/b/spec.js INIT=1"; do
  docker exec core-p5-redis redis-cli flushall >/dev/null
  node $D/harness.mjs $c REDIS_PORT=6398 STATS=1
done
for c in "a INIT=0" "a INIT=1" "b INIT=0" "b INIT=1"; do
  set -- $c
  echo "--- clients $1 $2"; sh $D/clients.sh dist/$1/spec.js ${2#INIT=}
done
