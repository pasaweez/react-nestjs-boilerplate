D=$(dirname "$0")
for o in a b; do for run in 1 2 3; do
  docker rm -f core-p5-late >/dev/null 2>&1
  REDIS_PORT=6397 RUN_MS=3000 NO_COLOR=1 node $D/dist/$o/main.js > $D/logs/late-$o-$run.log 2>&1 &
  P=$!
  sleep 6
  before=$(grep -c '^listening' $D/logs/late-$o-$run.log)
  docker run -d --rm --name core-p5-late -p 127.0.0.1:6397:6379 redis:8 >/dev/null
  ( sleep 40; kill -9 $P 2>/dev/null ) >/dev/null 2>&1 & K=$!
  wait $P; code=$?
  kill $K 2>/dev/null
  echo "option=$o run$run listeningBeforeRedis=$before listeningAtEnd=$(grep -c '^listening' $D/logs/late-$o-$run.log) fired=$(grep -c '^fired' $D/logs/late-$o-$run.log) closed=$(grep -c '^closed' $D/logs/late-$o-$run.log) exit=$code"
done; done
docker rm -f core-p5-late >/dev/null 2>&1
