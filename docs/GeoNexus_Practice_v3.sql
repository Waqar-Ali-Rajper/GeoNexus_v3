-- GeoNexus v3 | read-only viva exercises for psql, from a fresh session
-- Run in a terminal from the folder containing this file
-- sudo -u postgres psql -X -d geonexus < GeoNexus_Practice_v3.sql
-- No data is inserted, updated or deleted. AGE is preloaded by the project.
\set ON_ERROR_STOP on
\pset pager off
BEGIN READ ONLY;
SET LOCAL search_path = ag_catalog, atlas, public;

\echo '01 | Identify your database, session role, AGE version and BOTH graphs.'
SELECT current_database(), current_user, extversion AS age_version
FROM pg_extension WHERE extname = 'age';
SELECT name FROM ag_catalog.ag_graph ORDER BY name;
\dt atlas.*

\echo '02 | Find the keys, checks, indexes and trigger on trade.'
\d atlas.trade_statistics
\d+ atlas.ranked_exports

\echo '03 | One country, one year. Change the year to 2023 and compare.'
SELECT c.code, c.capital, p.population, e.gdp, g.office, g.leader
FROM countries c
LEFT JOIN population_statistics p ON p.country=c.code AND p.year=2024
LEFT JOIN economic_indicators e ON e.country=c.code AND e.year=2024
LEFT JOIN governments g ON g.country=c.code AND g.year=2024
WHERE c.code='PAK';

\echo '04 | Use the window-function view. Which pilot destination ranks first?'
SELECT destination, usd, position FROM ranked_exports
WHERE exporter='PAK' AND year=2024
ORDER BY position, destination LIMIT 5;

\echo '05 | Show direction. The reverse flow has its own value.'
SELECT exporter, destination, usd FROM trade_statistics
WHERE year=2024 AND (exporter,destination) IN (('PAK','CHN'),('CHN','PAK'))
ORDER BY exporter;

\echo '06 | Membership intervals. Iran joined SCO in 2023 in this dataset.'
SELECT y, EXISTS (
  SELECT 1 FROM memberships
  WHERE country='IRN' AND org='SCO' AND y BETWEEN since AND COALESCE(until,9999)
) AS member_at_year_end FROM generate_series(2022,2024) AS t(y);

\echo '07 | Shared memberships in Cypher. Arrows point toward the organization.'
SELECT * FROM cypher('geonet', $$
  MATCH (:Country {code:'PAK'})-[a:MEMBER_OF]->(o:Organization)
        <-[b:MEMBER_OF]-(:Country {code:'IND'})
  WHERE a.since<=2024 AND a.until>=2024 AND b.since<=2024 AND b.until>=2024
  RETURN o.code, a.since, b.since
$$) AS g(org agtype, pak_since agtype, ind_since agtype);

\echo '08 | Shared export markets, with SQL amounts. Both countries export to m.'
WITH common AS (
  SELECT trim('"' FROM market::text) AS destination
  FROM cypher('geonet', $$
    MATCH (:Country {code:'PAK'})-[a:EXPORTS_TO]->(m:Country)
          <-[b:EXPORTS_TO]-(:Country {code:'IND'})
    WHERE a.year=2024 AND b.year=2024 RETURN m.code
  $$) AS g(market agtype)
)
SELECT c.destination, p.usd AS pak, i.usd AS ind, p.usd+i.usd AS combined
FROM common c
JOIN trade_statistics p ON p.destination=c.destination AND p.exporter='PAK' AND p.year=2024
JOIN trade_statistics i ON i.destination=c.destination AND i.exporter='IND' AND i.year=2024
ORDER BY combined DESC;

\echo '09 | Three links. The exporter here is a fellow member, not Pakistan.'
WITH paths AS (
  SELECT trim('"' FROM org::text) AS group_code, trim('"' FROM partner::text) AS exporter,
         trim('"' FROM market::text) AS destination
  FROM cypher('geonet', $$
    MATCH (:Country {code:'PAK'})-[a:MEMBER_OF]->(o:Organization)
          <-[b:MEMBER_OF]-(c:Country)-[t:EXPORTS_TO]->(m:Country)
    WHERE a.since<=2024 AND a.until>=2024 AND b.since<=2024 AND b.until>=2024
      AND c.code<>'PAK' AND m.code<>'PAK' AND t.year=2024
    RETURN o.code,c.code,m.code
  $$) AS g(org agtype,partner agtype,market agtype)
)
SELECT group_code, exporter, destination, usd, position
FROM paths JOIN ranked_exports USING(exporter,destination)
WHERE year=2024 ORDER BY usd DESC, group_code LIMIT 5;

\echo '10 | Compare 2023 and 2024. These are year-end snapshots.'
SELECT year, office, leader, bloc FROM governments WHERE country='PAK' ORDER BY year;
SELECT year, kind, ucdp FROM political_events WHERE ucdp=404 ORDER BY year;

\echo '11 | Use the second graph. Read the evidence before interpreting a shared event.'
WITH paired AS (
  SELECT trim('"' FROM eid::text) AS id, trim('"' FROM peer::text) AS other_country
  FROM cypher('politics', $$
    MATCH (:Country {code:'PAK'})-[:INVOLVED_IN]->(e:Event)<-[:INVOLVED_IN]-(c:Country)
    WHERE c.code<>'PAK' RETURN e.uid,c.code
  $$) AS g(eid agtype,peer agtype)
)
SELECT year, other_country, kind, title, source
FROM paired JOIN political_events ON id=key ORDER BY year DESC, other_country;

\echo '12 | Stronger than counting edges. Check every export key in BOTH directions.'
-- EXCEPT ALL preserves differences in multiplicity. Expected result is 0 and 0.
WITH graph_keys AS (
  SELECT trim('"' FROM a::text) AS exporter, trim('"' FROM b::text) AS destination,
         y::text::int AS year
  FROM cypher('geonet', $$
    MATCH (c:Country)-[e:EXPORTS_TO]->(d:Country) RETURN c.code,d.code,e.year
  $$) AS g(a agtype,b agtype,y agtype)
), sql_keys AS (
  SELECT exporter,destination,year FROM trade_statistics WHERE usd>0
)
SELECT (SELECT count(*) FROM (TABLE sql_keys EXCEPT ALL TABLE graph_keys) x) AS missing_in_age,
       (SELECT count(*) FROM (TABLE graph_keys EXCEPT ALL TABLE sql_keys) y) AS extra_in_age;

\echo '13 | Read existing audit entries. Check the app role separately from the administrator.'
SELECT * FROM audit_logs ORDER BY id DESC LIMIT 5;
SELECT has_table_privilege('geonexus_app','atlas.trade_statistics','SELECT') AS can_read,
       has_table_privilege('geonexus_app','atlas.trade_statistics','UPDATE') AS can_update,
       has_function_privilege('geonexus_app','atlas.record_export(text,text,integer,bigint)','EXECUTE') AS can_call;

\echo '14 | Inspect the plan. The chosen plan can change with table size and statistics.'
EXPLAIN (ANALYZE, BUFFERS)
SELECT destination,usd FROM trade_statistics
WHERE year=2024 AND exporter='PAK' ORDER BY usd DESC LIMIT 5;
\echo '15 | One year changes two membership results. Compare Syria and Iran in 2022 and 2023.'
SELECT c.name, m.org, m.since, years.y AS year_end,
       years.y BETWEEN m.since AND coalesce(m.until,9999) AS active
FROM atlas.memberships m JOIN atlas.countries c ON c.code=m.country
CROSS JOIN generate_series(2022,2023) years(y)
WHERE (m.country,m.org) IN (('SYR','LAS'),('IRN','SCO'))
ORDER BY c.name,years.y;

\echo '16 | Which three countries are linked to the 2023 Beijing talks?'
SELECT * FROM cypher('politics',$$
  MATCH (c:Country)-[:INVOLVED_IN]->(e:Event {uid:"meRiyadh"})
  RETURN c.code,e.year
$$) AS g(country agtype,year agtype);

\echo '17 | Follow an export link from a GCC partner and join the amount.'
WITH partner AS (
  SELECT trim('"' FROM code::text) exporter FROM cypher('geonet',$$
    MATCH (:Country {code:"ARE"})-[a:MEMBER_OF]->(:Organization {code:"GCC"})
          <-[b:MEMBER_OF]-(c:Country)-[t:EXPORTS_TO]->(:Country {code:"IND"})
    WHERE c.code<>"ARE" AND t.year=2024 AND a.since<=2024 AND a.until>=2024
      AND b.since<=2024 AND b.until>=2024 RETURN c.code
  $$) AS g(code agtype)
)
SELECT exporter, destination, year, usd FROM partner JOIN trade_statistics USING(exporter)
WHERE destination='IND' AND year=2024 ORDER BY usd DESC;

\echo '18 | Count coverage by year. Missing observations are not zeros.'
SELECT year, count(*) AS observations, 27*26-count(*) AS missing
FROM atlas.trade_statistics WHERE year BETWEEN 2020 AND 2024 GROUP BY year ORDER BY year;
ROLLBACK;
