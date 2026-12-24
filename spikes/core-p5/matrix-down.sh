D=$(dirname "$0")
node $D/harness.mjs q1-A-noinit dist/a/spec.js
node $D/harness.mjs q2-A-init dist/a/spec.js INIT=1
node $D/harness.mjs q2-A-init-noupsert dist/a/spec.js INIT=1 UPSERT=0
node $D/harness.mjs q4-B-noinit dist/b/spec.js
node $D/harness.mjs q4-B-init dist/b/spec.js INIT=1
