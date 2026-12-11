#!/bin/sh
# Runs every automated check. Needs: python3, playwright (pip install playwright && playwright install chromium),
# node + npm (for the local PeerJS server). Run from the repository root:  sh tests/run_all.sh
cd "$(dirname "$0")/.." || exit 1
python3 -m http.server 8131 >/dev/null 2>&1 & WEB=$!
( cd tests && [ -d node_modules ] || npm install --silent ) && ( cd tests && node peer-server.js >/dev/null 2>&1 ) & PEERSRV=$!
sleep 2
for t in mission1_full_run mission1_enemies mission1_barrel mission2_full_run skills_and_ring p2p_two_players; do
  echo "== $t"; python3 tests/$t.py 2>&1 | grep -E "^(PASS|FAIL)"
done
echo "== pvp_smoke"; python3 tests/pvp_smoke.py 844 390 2>&1 | grep -E "^(PASS|FAIL)"
kill $WEB $PEERSRV 2>/dev/null
pkill -f "node peer-server.js" 2>/dev/null
