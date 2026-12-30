#!/usr/bin/env bash
# Read APEX DROP: RIYADH visitor counts (read-only, does not increment).
# See VISITORS.md for how counting works.
NS="apex-drop-riyadh-le-8f42kq"
echo -n "visitors (once per browser per day): "
curl -s -m 10 "https://abacus.jasoncameron.dev/get/${NS}/visitors"
echo
echo -n "loads (every game open):             "
curl -s -m 10 "https://abacus.jasoncameron.dev/get/${NS}/loads"
echo
