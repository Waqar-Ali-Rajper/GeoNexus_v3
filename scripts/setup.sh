#!/usr/bin/env bash
# Local Linux PostgreSQL. Never drop databases or overwrite credentials.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
port=${PGPORT:-5432}
[[ "$port" =~ ^[0-9]+$ ]] || exit 1
for t in psql node npm; do command -v "$t" >/dev/null || { echo "Missing $t. See README.md."; exit 1; }; done
node -e 'const [a,b]=process.versions.node.split(".").map(Number);if(a<22||a===22&&b<13){console.error("Use Node 22.13+ or 24 LTS.");process.exit(1)}'
if [[ -f .env ]]; then echo "Existing .env retained. Running the database check."; npm run check; exit; fi
if [[ "${GN_ADMIN_CURRENT:-0}" = 1 ]]; then admin=(psql); else admin=(sudo -u postgres psql); fi
admin+=(-X -v ON_ERROR_STOP=1 -p "$port")
"${admin[@]}" -d postgres -Atc "SELECT default_version FROM pg_available_extensions WHERE name='age'" | grep -q . || { echo "Apache AGE not available on this cluster. Check PGPORT."; exit 1; }
exists=$("${admin[@]}" -d postgres -Atc "SELECT 1 FROM pg_database WHERE datname='geonexus' UNION SELECT 1 FROM pg_roles WHERE rolname='geonexus_app'")
[[ -z "$exists" ]] || { echo "Database geonexus or role geonexus_app already exists. Stopping without changing it. See README.md."; exit 1; }
pass=$(node -p 'require("crypto").randomBytes(24).toString("hex")')
# Expand COPY input on the client so the postgres OS user need not read your home directory.
sql=$(mktemp)
trap 'rm -f "$sql"' EXIT
{
 printf "CREATE ROLE geonexus_app LOGIN PASSWORD '%s';\n" "$pass"
 cat db/schema.sql
 node scripts/inline.mjs
 cat db/graph.sql db/access.sql
 node scripts/politics.js
 node scripts/expand.js
} > "$sql"
"${admin[@]}" -d postgres -c 'CREATE DATABASE geonexus'
"${admin[@]}" -d geonexus -1 -f - < "$sql"
cat >.env <<ENV
PGHOST=127.0.0.1
PGPORT=$port
PGDATABASE=geonexus
PGUSER=geonexus_app
PGPASSWORD=$pass
PORT=4100
ENV
npm run check
echo "Database initialized. Run npm start."
