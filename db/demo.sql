\pset pager off
\set ON_ERROR_STOP on
SET search_path=ag_catalog,atlas,public;
-- 1. Demonstrate the physical tables, AGE extension and graph.
SELECT extversion AS age_version FROM pg_extension WHERE extname='age';
\dt atlas.*
SELECT name FROM ag_graph ORDER BY name;
-- 2. Window-function view. Only destinations inside the pilot are ranked.
SELECT destination, usd, position FROM ranked_exports
 WHERE exporter='PAK' AND year=2024 AND position<=5 ORDER BY position;
-- 3. A two-link pattern. Membership intervals are inclusive.
SELECT * FROM cypher('geonet', $$
 MATCH (p:Country {code:'PAK'})-[a:MEMBER_OF]->(o:Organization)<-[b:MEMBER_OF]-(i:Country {code:'IND'})
 WHERE a.since<=2024 AND b.since<=2024 AND a.until>=2024 AND b.until>=2024
 RETURN o.code, a.since, b.since
$$) AS g(org agtype,pak_since agtype,ind_since agtype);
-- 4. Three links followed by a relational join for values and rank.
WITH paths AS (
 SELECT trim('"' from org::text) org,trim('"' from partner::text) exporter,
 trim('"' from market::text) destination
 FROM cypher('geonet',$$
 MATCH (:Country {code:'PAK'})-[a:MEMBER_OF]->(o:Organization)<-[b:MEMBER_OF]-(c:Country)-[t:EXPORTS_TO]->(m:Country)
 WHERE c.code<>'PAK' AND m.code<>'PAK' AND a.since<=2024 AND b.since<=2024 AND
 a.until>=2024 AND b.until>=2024 AND t.year=2024
 RETURN o.code,c.code,m.code
 $$) AS g(org agtype,partner agtype,market agtype)
)
SELECT org,exporter,destination,usd,position FROM paths
 JOIN ranked_exports USING(exporter,destination) WHERE year=2024 ORDER BY usd DESC LIMIT 10;

-- 5. Governments and changes over the five years.
SELECT year,office,leader,bloc FROM atlas.governments WHERE country='PAK' ORDER BY year;
-- 6. Cypher finds countries linked through the same event. SQL adds the evidence.
WITH paired AS (
 SELECT trim('"' FROM eid::text) id,trim('"' FROM peer::text) other_country
 FROM cypher('politics',$$
 MATCH (a:Country {code:'PAK'})-[:INVOLVED_IN]->(e:Event)<-[:INVOLVED_IN]-(c:Country)
 WHERE a.code<>c.code RETURN e.uid,c.code
 $$) AS g(eid agtype, peer agtype)
)
SELECT year,other_country,kind,title,source FROM paired JOIN atlas.political_events ON id=key ORDER BY year DESC;

-- 7. Verify Syria's readmission and the four new organizations.
SELECT org, count(*) FILTER (WHERE since<=2022 AND coalesce(until,9999)>=2022) AS in_2022,
 count(*) FILTER (WHERE since<=2023 AND coalesce(until,9999)>=2023) AS in_2023
 FROM atlas.memberships WHERE org IN ('GCC','LAS','OIC','OPEC') GROUP BY org ORDER BY org;
SELECT * FROM cypher('politics',$$
 MATCH (c:Country)-[:INVOLVED_IN]->(:Event {uid:'meRiyadh'}) RETURN c.code
$$) AS g(beijing_talks_2023 agtype);
SELECT year,office,leader FROM atlas.governments WHERE country='SYR' ORDER BY year;
