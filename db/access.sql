-- Database-specific AGE loading allows non-superuser connections.
ALTER DATABASE geonexus SET session_preload_libraries='age';
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA atlas, ag_catalog, geonet TO geonexus_app;
GRANT SELECT ON ALL TABLES IN SCHEMA geonet,ag_catalog TO geonexus_app;
GRANT SELECT ON atlas.sources,atlas.regions,atlas.countries,atlas.organizations,atlas.memberships,
 atlas.trade_statistics,atlas.population_statistics,atlas.economic_indicators,atlas.ranked_exports,
 atlas.historical_events TO geonexus_app;
ALTER ROLE geonexus_app IN DATABASE geonexus SET search_path=ag_catalog,atlas,public;
ALTER ROLE geonexus_app IN DATABASE geonexus SET statement_timeout='10s';
