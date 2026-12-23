#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Read only the connection values generated during installation.
while IFS='=' read -r key value; do
 case "$key" in PGDATABASE|PGUSER|PGHOST|PGPORT|PGPASSWORD) export "$key=$value";; esac
done < .env
psql -X -f db/demo.sql
