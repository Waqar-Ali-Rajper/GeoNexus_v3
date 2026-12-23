# GeoNexus 3.0 verification

Tests used an isolated Linux environment with PostgreSQL 16.15, Apache AGE 1.6.0 and Node.js 24. The test administrator used GN_ADMIN_CURRENT=1. The default Arch installation uses sudo -u postgres for the same administrative steps.

- Clean v3 installation and upgrade from the original application through v2 to v3 passed. Repeating the migration verified the same counts. The private pg_dump was readable by pg_restore -l. A full restore was not part of this test.
- A comparison of all 644 pre-upgrade trade rows found all 644 unchanged. A seeded test user and bookmark were preserved. The application still had no read privilege on the users table.
- npm test passed all 17 tests. The trade-key comparison includes duplicate detection in both directions using EXCEPT ALL. Every political event's country links matched the SQL rows.
- The administrator rollback test removed one positive edge temporarily. Rejection of the negative value restored 3,104 positive observations and 3,104 export edges.
- For Pakistan in 2024, npm run benchmark returned 3, 20 and 26 distinct endpoints for one, two and three hops. All sets matched between SQL and Cypher. The guide gives example timings from the isolated upgrade test.
- The read-only practice script ran through all 18 exercises. The production build and browser checks covered the new map shortcut, 2023 Saudi diplomacy, GCC filtering, country aliases, Palestine conflict records, trade, comparison, network, Insights and mobile layout. Screenshots show the local application.

Optional administrator demonstration in a quiet test session, from the project root

```bash
sudo -u postgres psql -X -d geonexus < db/rollback.sql
```

This exercise uses a transaction and intentionally attempts an invalid write. Its database rows are rolled back. Identity sequences can still advance.
