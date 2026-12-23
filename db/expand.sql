-- v2 -> v3, inside a single psql transaction. Keep the original SQL keys and amounts.
\set ON_ERROR_STOP on
SET search_path = ag_catalog, atlas, public;
LOAD 'age';
SELECT pg_advisory_xact_lock(24062024);
DO $$
BEGIN
 IF current_database()<>'geonexus' OR to_regclass('atlas.political_events') IS NULL THEN
   RAISE EXCEPTION 'GeoNexus v2 is required for the Middle East upgrade';
 END IF;
END $$;
CREATE TEMP TABLE incoming_trade (exporter text, destination text, year int, usd bigint) ON COMMIT DROP;
-- TRADE
SELECT EXISTS (SELECT FROM atlas.sources WHERE id='unGDP') AS expanded \gset
\if :expanded
  \echo 'Middle East data already imported. Verifying records.'
\else
LOCK TABLE atlas.political_events, atlas.event_countries, atlas.trade_statistics,
 atlas.countries, atlas.organizations, atlas.memberships IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE expansion(payload jsonb) ON COMMIT DROP;
-- PAYLOAD
DO $$
BEGIN
 IF (SELECT count(*) FROM atlas.countries)<>12 OR
    (SELECT count(*) FROM atlas.governments)<>60 OR
    (SELECT count(*) FROM atlas.political_events)<>79 THEN
   RAISE EXCEPTION 'Expected the complete v2 seed. No changes applied.';
 END IF;
 IF EXISTS (
  SELECT 1 FROM expansion x CROSS JOIN LATERAL jsonb_array_elements(x.payload->'previous') p
  LEFT JOIN atlas.political_events e ON e.key=p->>'key'
  WHERE to_jsonb(e) IS DISTINCT FROM (p - 'actors')
 ) THEN RAISE EXCEPTION 'A v2 event that needs a regional update was edited. Stopping without replacing it.'; END IF;
END $$;
INSERT INTO atlas.sources(id,title,url)
 SELECT r.id,r.title,r.url FROM expansion x CROSS JOIN LATERAL jsonb_populate_recordset(NULL::atlas.sources,x.payload->'sources') r;
INSERT INTO atlas.regions VALUES ('North Africa') ON CONFLICT DO NOTHING;
INSERT INTO atlas.countries
 SELECT r.* FROM expansion x CROSS JOIN LATERAL jsonb_populate_recordset(NULL::atlas.countries,x.payload->'countries') r;
INSERT INTO atlas.organizations
 SELECT r.* FROM expansion x CROSS JOIN LATERAL jsonb_populate_recordset(NULL::atlas.organizations,x.payload->'organizations') r;
WITH added AS (
 INSERT INTO atlas.memberships
 SELECT r.* FROM expansion x CROSS JOIN LATERAL jsonb_populate_recordset(NULL::atlas.memberships,x.payload->'memberships') r RETURNING *
)
INSERT INTO atlas.historical_events(year,country,title,source)
 SELECT since,country,CASE WHEN source='las23' THEN 'Rejoined LAS' ELSE 'Joined '||org END,source FROM added;
INSERT INTO atlas.population_statistics
 SELECT r.* FROM expansion x CROSS JOIN LATERAL jsonb_populate_recordset(NULL::atlas.population_statistics,x.payload->'population') r;
INSERT INTO atlas.economic_indicators
 SELECT r.* FROM expansion x CROSS JOIN LATERAL jsonb_populate_recordset(NULL::atlas.economic_indicators,x.payload->'gdp') r;
INSERT INTO atlas.trade_statistics(exporter,destination,year,usd) SELECT exporter,destination,year,usd FROM incoming_trade;
INSERT INTO atlas.governments
 SELECT r.* FROM expansion x CROSS JOIN LATERAL jsonb_populate_recordset(NULL::atlas.governments,x.payload->'governments') r;
INSERT INTO atlas.political_events
 SELECT r.* FROM expansion x CROSS JOIN LATERAL jsonb_populate_recordset(NULL::atlas.political_events,x.payload->'events') r
 ON CONFLICT(key) DO UPDATE SET title=EXCLUDED.title,detail=EXCLUDED.detail;
INSERT INTO atlas.event_countries
 SELECT e->>'key', country FROM expansion x CROSS JOIN LATERAL jsonb_array_elements(payload->'events') e
 CROSS JOIN LATERAL jsonb_array_elements_text(e->'actors') countries(country)
 ON CONFLICT DO NOTHING;
-- Only the two application projections are rebuilt. Original tables and grants stay in place.
CALL atlas.refresh_graph();
DO $build$
DECLARE r record;
BEGIN
 EXECUTE $q$SELECT * FROM cypher('politics',$$MATCH (n) DETACH DELETE n$$) AS g(v agtype)$q$;
 FOR r IN SELECT code FROM atlas.countries LOOP
   EXECUTE format($q$SELECT * FROM cypher('politics',$$CREATE (:Country {code:"%s"})$$) AS g(v agtype)$q$,r.code);
 END LOOP;
 FOR r IN SELECT key,year FROM atlas.political_events LOOP
   EXECUTE format($q$SELECT * FROM cypher('politics',$$CREATE (:Event {uid:"%s",year:%s})$$) AS g(v agtype)$q$,r.key,r.year);
 END LOOP;
 FOR r IN SELECT * FROM atlas.event_countries LOOP
   EXECUTE format($q$SELECT * FROM cypher('politics',$$MATCH (a:Country {code:"%s"}),(b:Event {uid:"%s"}) CREATE (a)-[:INVOLVED_IN]->(b)$$) AS g(v agtype)$q$,r.country,r.event);
 END LOOP;
END $build$;
\endif
DO $validate$
DECLARE n int;
BEGIN
 IF (SELECT count(*) FROM atlas.countries)<>27 OR (SELECT count(*) FROM atlas.governments)<>135
  OR (SELECT count(*) FROM atlas.organizations)<>8 OR (SELECT count(*) FROM atlas.memberships)<>62
  OR (SELECT count(*) FROM atlas.political_events)<>121 OR (SELECT count(*) FROM atlas.event_countries)<>194
  OR (SELECT count(*) FROM atlas.economic_indicators WHERE year BETWEEN 2020 AND 2024)<>135
  OR (SELECT count(*) FROM atlas.population_statistics WHERE year BETWEEN 2020 AND 2024)<>135
  OR (SELECT count(*) FROM atlas.trade_statistics)<3104 THEN RAISE EXCEPTION 'Incomplete v3 dataset'; END IF;
 EXECUTE $q$SELECT c::text::int FROM cypher('politics',$$MATCH ()-[r:INVOLVED_IN]->() RETURN count(r)$$) AS g(c agtype)$q$ INTO n;
 IF n<>194 THEN RAISE EXCEPTION 'Inconsistent event links'; END IF;
 EXECUTE $q$SELECT c::text::int FROM cypher('geonet',$$MATCH ()-[r:EXPORTS_TO]->() RETURN count(r)$$) AS g(c agtype)$q$ INTO n;
 IF n<>(SELECT count(*) FROM atlas.trade_statistics WHERE usd>0) THEN RAISE EXCEPTION 'Inconsistent exports'; END IF;
END $validate$;
