#!/usr/bin/env bash
# One-command check of the Claude-backed features once ANTHROPIC_API_KEY is a Worker secret.
# Usage: scripts/verify-ai.sh [base_url]   (reads ADMIN_TOKEN from .dev.vars; never prints it)
set -u
U=${1:-https://outage-ready-detroit.markhpaik.workers.dev}
set -a; source "$(dirname "$0")/../.dev.vars"; set +a
RISK='{"worst_tier":"High","worst_window":"Fri 6 AM – 12 PM","drivers":["Gusts to 53 mph"],"flood_level":0,"heat":false,"cold":false,"alerts":[]}'
PLAN="{\"zip\":\"48205\",\"lang\":\"en\",\"answers\":{\"sump_pump\":true,\"fridge_meds\":true},\"risk\":$RISK,\"prep\":{\"deadline_local\":\"Fri 6 AM\",\"hours_until\":30}}"
check() { python3 -c "import sys,json; d=json.load(sys.stdin); ks=sys.argv[1].split(','); miss=[k for k in ks if k not in d]; print('OK ' if not miss and 'error' not in d else 'FAIL', sys.argv[2], (('missing '+str(miss)) if miss else ''), d.get('message','') if 'error' in d else '')" "$1" "$2"; }
echo "plan (en, miss expected):"; curl -s -D /tmp/h1 -X POST $U/api/plan -H 'content-type: application/json' -d "$PLAN" | check headline,explanation,groups plan-en; grep -i x-cache /tmp/h1
echo "plan (en, hit expected):"; curl -s -D /tmp/h2 -X POST $U/api/plan -H 'content-type: application/json' -d "$PLAN" | check headline,groups plan-en-cached; grep -i x-cache /tmp/h2
echo "plan (es):"; curl -s -X POST $U/api/plan -H 'content-type: application/json' -d "${PLAN/\"lang\":\"en\"/\"lang\":\"es\"}" | check headline,groups plan-es
echo "after:"; curl -s -X POST $U/api/after -H 'content-type: application/json' -d '{"zip":"48205","lang":"en","situation":{"hours_without_power":30,"food_lost":true,"medical":false,"damage":false}}' | check may_be_owed,steps,draft_message,sources after
echo "receipt-check:"; curl -s -X POST $U/api/receipt-check -H 'content-type: application/json' -d '{"zip":"48205","lang":"en","receipts":[{"start":"2026-03-13T10:00:00Z","end":"2026-03-14T04:00:00Z","hours":18}],"count_12mo":1,"longest_hours":18,"storm_context":{"replay_date":"2026-03-13","alerts_during":[]}}' | check verdict,explanation,draft_inquiry,sources receipt
echo "pulse refresh (Claude-structured):"; curl -s -X POST -H "x-admin: $ADMIN_TOKEN" $U/api/pulse/refresh; echo
