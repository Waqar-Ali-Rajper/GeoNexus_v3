#!/usr/bin/env bash
# Copy only the database settings and port. Leave the existing folder intact.
set -euo pipefail
umask 077
old=${1:-../GeoNexus_v2}
if [[ ! -f .env ]]; then
  if [[ ! -f "$old/.env" ]]; then
    echo 'Cannot find the original .env. Run npm run upgrade -- "/full/path/to/GeoNexus_v2" from this new folder.'
    exit 1
  fi
  grep -E '^(PGHOST|PGUSER|PGPORT|PGDATABASE|PGPASSWORD|PORT)=' "$old/.env" >.env.tmp
  grep -qx 'PGDATABASE=geonexus' .env.tmp && grep -qx 'PGUSER=geonexus_app' .env.tmp || { echo 'Wrong project configuration.'; rm -f .env.tmp;exit 1; }
  mv .env.tmp .env
fi
port=$(sed -n 's/^PGPORT=//p' .env)
[[ "$port" =~ ^[0-9]+$ ]] || { echo 'Check PGPORT in .env';exit 1; }
if [[ "${GN_ADMIN_CURRENT:-0}" = 1 ]]; then admin=(psql); else admin=(sudo -u postgres psql); fi
admin+=(-X -v ON_ERROR_STOP=1 -p "$port" -d geonexus)
"${admin[@]}" -Atc "SELECT current_database(),extversion FROM pg_extension WHERE extname='age'; SELECT count(*) FROM atlas.countries;"
if [[ $("${admin[@]}" -Atc "SELECT EXISTS(SELECT 1 FROM atlas.sources WHERE id='unGDP')") == f ]]; then
  backup=$(mktemp ../geonexus-before-v3-XXXXXXXX.dump)
  if [[ "${GN_ADMIN_CURRENT:-0}" = 1 ]]; then dump=(pg_dump)
  elif [[ -x /opt/postgresql16/bin/pg_dump ]]; then dump=(sudo -u postgres /opt/postgresql16/bin/pg_dump)
  else dump=(sudo -u postgres pg_dump); fi
  if ! "${dump[@]}" -p "$port" -d geonexus -Fc > "$backup" || [[ ! -s "$backup" ]]; then
    echo "Backup failed. Database unchanged. Check pg_dump availability and version."
    rm -f "$backup"
    exit 1
  fi
  echo "Private pre-upgrade database backup: $(realpath "$backup")"
fi
file=$(mktemp)
trap 'rm -f "$file"' EXIT
node scripts/expand.js > "$file"
"${admin[@]}" -1 -f - < "$file"
npm run check
