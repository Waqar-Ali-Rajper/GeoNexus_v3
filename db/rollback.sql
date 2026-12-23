-- Run as the database administrator in a test session. No changes are committed.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path=ag_catalog,atlas,public;
DO $test$
DECLARE n int; initial_count int;
BEGIN
 SELECT count(*) INTO initial_count FROM atlas.trade_statistics WHERE usd>0;
 BEGIN
  CALL atlas.record_export('PAK','CHN',2024,0);
  EXECUTE $q$SELECT c::text::int FROM cypher('geonet',$$MATCH ()-[e:EXPORTS_TO]->() RETURN count(e)$$) AS g(c agtype)$q$ INTO n;
  IF n<>initial_count-1 THEN RAISE EXCEPTION 'Wrong graph count during update'; END IF;
  UPDATE atlas.trade_statistics SET usd=-1 WHERE exporter='PAK' AND destination='CHN' AND year=2024;
  RAISE EXCEPTION 'The check constraint did not reject negative exports';
 EXCEPTION WHEN check_violation THEN
  RAISE NOTICE 'Expected negative amount rejected. Subtransaction rolled back.';
 END;
 EXECUTE $q$SELECT c::text::int FROM cypher('geonet',$$MATCH ()-[e:EXPORTS_TO]->() RETURN count(e)$$) AS g(c agtype)$q$ INTO n;
 IF n<>initial_count OR (SELECT count(*) FROM atlas.trade_statistics WHERE usd>0)<>initial_count
 THEN RAISE EXCEPTION 'Mismatch after rollback'; END IF;
 RAISE NOTICE 'PASS. SQL and graph counts restored to %',initial_count;
END $test$;
ROLLBACK;
