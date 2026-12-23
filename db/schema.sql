-- Run as bootstrap administrator in a NEW database. Do not run the API as this role.
CREATE EXTENSION IF NOT EXISTS age;
LOAD 'age';
SET search_path = ag_catalog, public;
CREATE SCHEMA atlas;
SET search_path = atlas, ag_catalog, public;

CREATE TABLE sources(id text PRIMARY KEY, title text NOT NULL, url text NOT NULL, retrieved date NOT NULL DEFAULT '2026-12-17');
CREATE TABLE regions(name text PRIMARY KEY);
CREATE TABLE countries(
 code text PRIMARY KEY CHECK(code ~ '^[A-Z]{3}$'), iso2 text NOT NULL UNIQUE,
 map_id integer NOT NULL UNIQUE, name text NOT NULL UNIQUE, capital text NOT NULL,
 region text NOT NULL REFERENCES regions, currency text NOT NULL,
 lon real NOT NULL CHECK(lon BETWEEN -180 AND 180), lat real NOT NULL CHECK(lat BETWEEN -90 AND 90)
);
CREATE TABLE economic_indicators(country text REFERENCES countries, year int, gdp bigint NOT NULL CHECK(gdp>=0),
 source text NOT NULL DEFAULT 'gdp' REFERENCES sources, PRIMARY KEY(country,year));
CREATE TABLE population_statistics(country text REFERENCES countries, year int, population bigint NOT NULL CHECK(population>0),
 source text NOT NULL DEFAULT 'pop' REFERENCES sources, PRIMARY KEY(country,year));
CREATE TABLE organizations(code text PRIMARY KEY, name text UNIQUE NOT NULL);
CREATE TABLE memberships(
 country text REFERENCES countries, org text REFERENCES organizations, since int,
 source text NOT NULL REFERENCES sources, until int CHECK(until>=since),
 PRIMARY KEY(country,org,since)
);
CREATE TABLE trade_statistics(
 exporter text REFERENCES countries, destination text REFERENCES countries, year int,
 usd bigint NOT NULL CHECK(usd>=0), source text NOT NULL DEFAULT 'trade' REFERENCES sources,
 PRIMARY KEY(exporter,destination,year), CHECK(exporter<>destination)
);
CREATE INDEX trade_rank ON trade_statistics(year,exporter,usd DESC);
CREATE INDEX trade_inbound ON trade_statistics(year,destination);
CREATE INDEX membership_dates ON memberships(org,since,until);
-- Reserved for reviewed evidence. Relationship status is not inferred from trade.
CREATE TABLE diplomatic_relations(a text REFERENCES countries,b text REFERENCES countries, since date,
 status text NOT NULL, until date CHECK(until>=since),source text NOT NULL REFERENCES sources,
 PRIMARY KEY(a,b,since),CHECK(a<b));
CREATE TABLE agreements(id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, title text NOT NULL,
 signed date NOT NULL,source text NOT NULL REFERENCES sources);
CREATE TABLE agreement_parties(agreement int REFERENCES agreements,country text REFERENCES countries,PRIMARY KEY(agreement,country));
CREATE TABLE disputes(id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,a text NOT NULL REFERENCES countries,b text NOT NULL REFERENCES countries,
 title text NOT NULL, source text NOT NULL REFERENCES sources,CHECK(a<b));
CREATE TABLE historical_events(id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,year int NOT NULL,
 country text REFERENCES countries, title text NOT NULL,source text NOT NULL REFERENCES sources);
CREATE TABLE audit_logs(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, target text NOT NULL, operation text NOT NULL,
 actor text DEFAULT session_user, logged_at timestamptz DEFAULT now());
CREATE FUNCTION atlas.log_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path=pg_catalog AS $$
BEGIN
 INSERT INTO atlas.audit_logs(target,operation) VALUES(TG_TABLE_NAME,TG_OP);
 RETURN NULL;
END $$;
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['trade_statistics','memberships','economic_indicators','population_statistics']
 LOOP
  EXECUTE format('CREATE TRIGGER audit_stmt AFTER INSERT OR UPDATE OR DELETE ON atlas.%I FOR EACH STATEMENT EXECUTE FUNCTION atlas.log_change()',t);
 END LOOP;
END $$;
CREATE VIEW ranked_exports AS
 SELECT *, dense_rank() OVER(PARTITION BY exporter,year ORDER BY usd DESC) AS position
 FROM trade_statistics WHERE usd>0;
