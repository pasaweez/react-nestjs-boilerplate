#!/usr/bin/env bash
# Fetch raw sources for sources.py. Run from this directory. Raw files are gitignored.
set -u
mkdir -p results/raw && cd results/raw
f(){ curl -sL -m 60 -o "$1" -w "$1 %{http_code}\n" "$2"; }
f sw-spec.md https://raw.githubusercontent.com/standard-webhooks/standard-webhooks/main/spec/standard-webhooks.md
f rfc7519.txt https://www.rfc-editor.org/rfc/rfc7519.txt
f rfc8725.txt https://www.rfc-editor.org/rfc/rfc8725.txt
f rfc9700.txt https://www.rfc-editor.org/rfc/rfc9700.txt
f owasp-pw.md https://raw.githubusercontent.com/OWASP/CheatSheetSeries/master/cheatsheets/Password_Storage_Cheat_Sheet.md
f owasp-jwt.md https://raw.githubusercontent.com/OWASP/CheatSheetSeries/master/cheatsheets/JSON_Web_Token_Cheat_Sheet.md
f svix-retries.html https://docs.svix.com/retries
f svix-rel.html https://www.svix.com/resources/guides/webhook-reliability/
f svix-add.html https://www.svix.com/resources/guides/add-webhooks-to-your-api/
for p in concepts/database adapters/mongo adapters/sqlite plugins/jwt concepts/session-management; do f ba-$(echo $p|tr / -).html https://www.better-auth.com/docs/$p; done
python3 -I ../../html2txt.py svix-*.html ba-*.html
cp ../../webhooks/ts/node_modules/standardwebhooks/dist/index.js sw-ts-lib-index.js
cp "$(go env GOMODCACHE)/github.com/standard-webhooks/standard-webhooks/libraries@v1.4.2/go/webhook.go" sw-go-lib-webhook.go
cp "$(go env GOMODCACHE)/github.com/go-ozzo/ozzo-validation/v4@v4.7.0/minmax.go" ozzo-minmax.go
