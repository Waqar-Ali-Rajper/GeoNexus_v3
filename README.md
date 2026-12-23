# GeoNexus 3.0 | Asia and the Middle East

Historical atlas of 27 countries, 2020–2024. PostgreSQL 16 with Apache AGE 1.6.0, a React interface and a read-only Express API. No sign-in, cloud account or Docker required.

![Middle East map](docs/MiddleEast.png)

## Upgrade an existing v2 installation on Arch Linux

1. Stop the old server with Ctrl+C. Keep the old GeoNexus_v2 folder including its hidden .env. Extract the new ZIP alongside it, so both folders have the same parent directory.
2. From a terminal inside GeoNexus_v3, run these commands as your usual Linux user. The upgrade will ask for sudo as needed.

```bash
npm ci
npm run upgrade
npm test
npm start
```

Open [GeoNexus](http://127.0.0.1:4100). Later, use npm start. Do not run setup over an existing database.

If your previous directory is elsewhere, replace the upgrade command above with the following and give the actual path.

```bash
npm run upgrade -- "/absolute/path/to/GeoNexus_v2"
```

The script copies the local connection settings into a private .env. It uses sudo -u postgres for pg_dump and psql. It prefers /opt/postgresql16/bin/pg_dump if present. Before the first expansion, it writes a private custom-format dump beside the project directories. Keep the dump and .env private. The database archive is separate from your PostgreSQL roles and extension binaries.

The upgrade **changes the existing geonexus database in place**. It adds data, updates selected v2 regional event descriptions and country links, and rebuilds both application graphs. The original 644 exports are retained. Upgraded installations retain retired users and bookmarks without application access. The v2 app checks for 12 countries, so use the v3 app after upgrading. A repeated upgrade verifies the import. The migration expects a complete standard v2 installation. It stops on unexpected record counts or conflicting edits to revised event records.

## First installation on a different machine

Install a running PostgreSQL server with matching Apache AGE, psql, Node.js 22.13+ and npm. On a machine with no geonexus database and no geonexus_app role, use npm ci, npm run setup, npm test and npm start in that order. Setup runs the original schema, initial data and both migrations. The packaged datasets are local. Opening external evidence links requires internet.

## Explore

- Choose Middle East on the map to focus on the region. This changes the camera. All 27 countries are searchable and links may cross the viewport. All 27 restores the overview. Search also accepts UAE, Turkey, Gaza and capitals.
- Compare Saudi Arabia with the UAE or use Network, choose UAE, filter to GCC and select India as a market. In Insights the regional control filters country rankings only.
- Run npm run check, npm run demo and npm run benchmark in a second terminal. Use the presentation machine's benchmark results for timing claims.
- For the 18 read-only psql exercises, run the following in the project folder.

```bash
sudo -u postgres psql -X -d geonexus < docs/GeoNexus_Practice_v3.sql
```

## Troubleshooting

- Test the database with pg_isready. The user's Arch installation uses systemctl status postgresql16. Verify the port in your existing settings if the server is unreachable.
- If the migration fails inside SQL, it rolls back automatically. Check the first error before retrying. A failed check after the commit can be repeated with npm run check.
- If port 4100 is busy, stop the older process and retry. Reload the browser with Ctrl+Shift+R after switching versions.
- Keep .env, backups, node_modules and dist out of submissions. The included ZIP already excludes them.

See [viva guide](docs/GeoNexus_v3_Viva_Guide.pdf), [walkthrough](docs/DEMO.md), [database design and sources](docs/DESIGN.md), [verification](docs/VERIFICATION.md) and [Postman collection](docs/GeoNexus.postman_collection.json).
