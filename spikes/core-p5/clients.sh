# usage: clients.sh <script> [INIT]  -- snapshot CLIENT LIST while the spec script is paused before close
D=$(dirname "$0")
docker exec core-p5-redis redis-cli flushall >/dev/null
REDIS_PORT=6398 PAUSE=1500 INIT=$2 NO_COLOR=1 node $D/$1 > $D/logs/paused.log 2>&1 &
P=$!
sleep 0.9
docker exec core-p5-redis redis-cli client list | grep -v 'cmd=client|list' | sed -E 's/.* name=([^ ]*) .* cmd=([^ ]*).*/name=\1 cmd=\2/'
wait $P
grep -E 'mark|fired' $D/logs/paused.log
