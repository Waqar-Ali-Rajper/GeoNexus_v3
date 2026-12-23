-- Executed under psql -1. Both installation paths use this file.
SET search_path=ag_catalog,atlas,public;
LOAD 'age';
SELECT pg_advisory_xact_lock(24062024);
SELECT to_regclass('atlas.political_events') IS NOT NULL AS installed \gset
\if :installed
  \echo 'Politics migration already installed. Checking existing records.'
\else
CREATE TABLE atlas.governments (
 country text REFERENCES atlas.countries, year int CHECK(year BETWEEN 2020 AND 2024),
 office text NOT NULL, leader text NOT NULL, bloc text NOT NULL, note text NOT NULL,
 url text NOT NULL, reference text NOT NULL, PRIMARY KEY(country,year)
);
CREATE TABLE atlas.political_events (
 key text PRIMARY KEY CHECK(key ~ '^[A-Za-z0-9]+$'),year int NOT NULL CHECK(year BETWEEN 2020 AND 2024),
 kind text NOT NULL CHECK(kind IN ('War','Armed conflict','Diplomacy','Agreement','Border strikes')),
 title text NOT NULL,detail text NOT NULL,url text NOT NULL,source text NOT NULL,ucdp int,
 UNIQUE(ucdp,year)
);
CREATE TABLE atlas.event_countries(
 event text REFERENCES atlas.political_events, country text REFERENCES atlas.countries,
 PRIMARY KEY(event,country)
);
CREATE INDEX event_year ON atlas.political_events(year,kind);
CREATE INDEX event_by_country ON atlas.event_countries(country,event);
CREATE TEMP TABLE import_records (kind text, payload jsonb) ON COMMIT DROP;
-- IMPORT_JSON
INSERT INTO atlas.governments SELECT g.* FROM import_records i
 CROSS JOIN LATERAL jsonb_populate_recordset(NULL::atlas.governments,i.payload) g
 WHERE i.kind='governments';
INSERT INTO atlas.political_events SELECT e.* FROM import_records i
 CROSS JOIN LATERAL jsonb_populate_recordset(NULL::atlas.political_events,i.payload) e
 WHERE i.kind='events';
INSERT INTO atlas.event_countries SELECT ev->>'key',iso FROM import_records i
 CROSS JOIN LATERAL jsonb_array_elements(i.payload) ev
 CROSS JOIN LATERAL jsonb_array_elements_text(ev->'actors') AS a(iso)
 WHERE i.kind='events';
-- A separate projection keeps the original geonet refresh and its data untouched.
SELECT create_graph('politics');
DO $create$
DECLARE r record;
BEGIN
 FOR r IN SELECT code FROM atlas.countries LOOP
  IF r.code !~ '^[A-Z]{3}$' THEN RAISE EXCEPTION 'Invalid country code'; END IF;
  EXECUTE format($q$SELECT * FROM cypher('politics', $$CREATE (:Country {code:"%s"})$$) AS (v agtype)$q$,r.code);
 END LOOP;
 FOR r IN SELECT key,year FROM atlas.political_events LOOP
  EXECUTE format($q$SELECT * FROM cypher('politics', $$CREATE (:Event {uid:"%s",year:%s})$$) AS (v agtype)$q$,r.key,r.year);
 END LOOP;
 FOR r IN SELECT * FROM atlas.event_countries LOOP
  EXECUTE format($q$SELECT * FROM cypher('politics', $$
   MATCH (a:Country {code:"%s"}),(b:Event {uid:"%s"}) CREATE (a)-[:INVOLVED_IN]->(b)$$) AS (v agtype)$q$,r.country,r.event);
 END LOOP;
END $create$;
GRANT USAGE ON SCHEMA politics TO geonexus_app;
GRANT SELECT ON ALL TABLES IN SCHEMA politics TO geonexus_app;
GRANT SELECT ON atlas.governments,atlas.political_events,atlas.event_countries TO geonexus_app;
-- Preserve legacy records without exposing them to the new application.
DO $restrict$
BEGIN
 IF to_regclass('atlas.users') IS NOT NULL THEN
   REVOKE ALL ON atlas.users FROM geonexus_app;
 END IF;
 IF to_regclass('atlas.bookmarks') IS NOT NULL THEN
   REVOKE ALL ON atlas.bookmarks FROM geonexus_app;
 END IF;
END $restrict$;
\endif
DO $check$
DECLARE n int;
BEGIN
 IF (SELECT count(*) FROM atlas.governments)<>60 OR (SELECT count(*) FROM atlas.political_events)<>79 THEN RAISE EXCEPTION 'Incomplete political dataset'; END IF;
 EXECUTE $q$SELECT c::text::int FROM cypher('politics',$$MATCH ()-[r:INVOLVED_IN]->() RETURN count(r)$$) AS g(c agtype)$q$ INTO n;
 IF n<>(SELECT count(*) FROM atlas.event_countries) THEN RAISE EXCEPTION 'Inconsistent political graph'; END IF;
END $check$;
