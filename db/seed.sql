-- Input files are read by the psql client from the project root.
SET search_path = atlas, ag_catalog, public;
\copy sources(id,title,url) FROM 'data/sources.csv' CSV HEADER
INSERT INTO regions VALUES ('South Asia'),('East Asia'),('Central Asia'),('Western Asia'),('Southeast Asia');
\copy countries FROM 'data/countries.csv' CSV HEADER
INSERT INTO organizations VALUES
 ('SCO','Shanghai Cooperation Organisation'),
 ('SAARC','South Asian Association for Regional Cooperation'),
 ('APEC','Asia-Pacific Economic Cooperation'),
 ('ASEAN','Association of Southeast Asian Nations');
\copy memberships(country,org,since,source) FROM 'data/memberships.csv' CSV HEADER
\copy economic_indicators(country,year,gdp) FROM 'data/gdp.csv' CSV HEADER
\copy population_statistics(country,year,population) FROM 'data/population.csv' CSV HEADER
\copy trade_statistics(exporter,destination,year,usd) FROM 'data/trade.csv' CSV HEADER
INSERT INTO historical_events(year,country,title,source)
 SELECT since,country,'Joined '||org,source FROM memberships;
