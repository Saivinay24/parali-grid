#!/usr/bin/env bash
# Live smoke test: every page and data file returns 200, live fires API answers, CSP header present.
# Usage: bash scripts/smoke.sh [base-url]
set -u
U=${1:-https://parali-grid.vercel.app}
fail=0
for p in / /plant/bhopal /plant/jabalpur "/plant/new?lat=25.81&lon=78.53" /replay /accuracy /why /how /maplibre-gl-worker.mjs /data/regions.json /data/results.json /data/state_today.json /data/state/t78_25.json; do
  r=$(curl -s -o /dev/null -w '%{http_code} %{time_total}' "$U$p"); echo "$r  $p"; [[ $r == 200* ]] || fail=1
done
n=$(curl -s "$U/api/live?days=1" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("count","ERR"))'); echo "live fires last 24h: $n"; [[ $n =~ ^[0-9]+$ ]] || fail=1
curl -sI "$U" | grep -qi "content-security-policy" && echo "CSP header: present" || { echo "CSP header: missing"; fail=1; }
curl -sI "$U" | grep -i "x-vercel-id" | sed 's/\r//'
[[ $fail == 0 ]] && echo "SMOKE PASS" || { echo "SMOKE FAIL"; exit 1; }
