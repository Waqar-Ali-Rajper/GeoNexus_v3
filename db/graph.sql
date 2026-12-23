SET search_path = ag_catalog,atlas,public;
SELECT create_graph('geonet');
-- Only the import owner may reconstruct this projection. ISO3 and org codes are controlled seed values.
CREATE PROCEDURE atlas.refresh_graph() LANGUAGE plpgsql AS $proc$
DECLARE r record; stmt text;
BEGIN
 LOCK TABLE atlas.countries,atlas.memberships,atlas.trade_statistics,atlas.organizations IN SHARE MODE;
 EXECUTE $q$SELECT * FROM cypher('geonet', $$ MATCH (n) DETACH DELETE n $$) AS (v agtype)$q$;
 FOR r IN SELECT code FROM atlas.countries LOOP
  EXECUTE format($q$SELECT * FROM cypher('geonet', $$CREATE (:Country {code: "%s"})$$) AS (v agtype)$q$,r.code);
 END LOOP;
 FOR r IN SELECT code FROM atlas.organizations LOOP
  IF r.code !~ '^[A-Z]{2,10}$' THEN RAISE EXCEPTION 'Invalid organization code'; END IF;
  EXECUTE format($q$SELECT * FROM cypher('geonet', $$CREATE (:Organization {code: "%s"})$$) AS (v agtype)$q$,r.code);
 END LOOP;
 FOR r IN SELECT * FROM atlas.memberships LOOP
  EXECUTE format($q$SELECT * FROM cypher('geonet', $$
   MATCH (a:Country {code:"%s"}),(b:Organization {code:"%s"})
   CREATE (a)-[:MEMBER_OF {since:%s,until:%s}]->(b)$$) AS (v agtype)$q$,r.country,r.org,r.since,coalesce(r.until,9999));
 END LOOP;
 -- One edge per positive, observed, directed annual flow. Zero values remain in SQL.
 FOR r IN SELECT * FROM atlas.trade_statistics WHERE usd>0 LOOP
  stmt:=format($q$SELECT * FROM cypher('geonet', $$
    MATCH (a:Country {code:"%s"}),(b:Country {code:"%s"})
    CREATE (a)-[:EXPORTS_TO {year:%s}]->(b)$$) AS (v agtype)$q$,r.exporter,r.destination,r.year);
  EXECUTE stmt;
 END LOOP;
END $proc$;
REVOKE ALL ON PROCEDURE atlas.refresh_graph() FROM PUBLIC;
CALL atlas.refresh_graph();
CREATE PROCEDURE atlas.record_export(a text,b text,y int,amount bigint) LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO atlas.trade_statistics(exporter,destination,year,usd) VALUES(a,b,y,amount)
 ON CONFLICT(exporter,destination,year) DO UPDATE SET usd=excluded.usd;
 CALL atlas.refresh_graph();
END $$;
REVOKE ALL ON PROCEDURE atlas.record_export(text,text,int,bigint) FROM PUBLIC;
