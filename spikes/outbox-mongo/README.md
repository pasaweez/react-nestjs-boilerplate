# outbox-mongo spike

Report: `docs/research/outbox-mongo.md`. Results: `results/outbox-mongo.json`.

```sh
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
cd spikes/outbox-mongo && npm i prisma@6.19.3 @prisma/client@6.19.3 standardwebhooks@1.4.2
docker run -d --name ob-mongo-rs -p 57401:57401 --cpus 2 --memory 2g mongo:8 mongod --port 57401 --replSet rs0 --bind_ip_all --wiredTigerCacheSizeGB 0.5
docker run -d --name ob-mongo-sa -p 57402:57402 --cpus 1 --memory 1g mongo:8 mongod --port 57402 --bind_ip_all --wiredTigerCacheSizeGB 0.25
docker exec ob-mongo-rs mongosh --port 57401 --quiet --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:57401"}]}).ok'
RS='mongodb://localhost:57401/ob?replicaSet=rs0'; SA='mongodb://localhost:57402/ob'
DATABASE_URL=$RS npx prisma db push; DATABASE_URL=$SA npx prisma db push; DATABASE_URL=$RS npx prisma generate
mkdir -p raw
DATABASE_URL=$RS STANDALONE_URL=$SA node run-cases.mjs 5 > raw/cases.json 2> raw/cases.err   # items 1-4
STANDALONE_URL=$SA RS_URL=$RS node native-tx.mjs > raw/native-tx.json                         # item 4b
DATABASE_URL=$RS node run-race.mjs 5 > raw/race.json 2> raw/race.err                          # items 5-6
node summarize.mjs ../../../results/outbox-mongo.json
docker rm -f ob-mongo-rs ob-mongo-sa
```

Ports 57401 (replica set), 57402 (standalone), 57410 and 57411 (receivers).
