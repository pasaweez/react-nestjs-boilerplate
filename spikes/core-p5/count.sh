D=$(dirname "$0")
stat() { docker exec core-p5-redis redis-cli info stats | tr -d '\r' | sed -n 's/^total_connections_received://p'; }
for c in "a 0" "a 1" "b 0" "b 1"; do
  set -- $c
  for run in 1 2 3; do
    docker exec core-p5-redis redis-cli flushall >/dev/null
    s=$(stat); REDIS_PORT=6398 INIT=$2 node $D/dist/$1/spec.js >/dev/null 2>&1; e=$(stat)
    echo "option=$1 INIT=$2 run$run newConnections=$((e - s - 1)) keys=$(docker exec core-p5-redis redis-cli --scan | sort | tr '\n' ' ')"
  done
done
