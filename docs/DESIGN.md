# Database design and implementation

## Architecture

The React interface uses Vite, Tailwind CSS and local styles. MapLibre GL JS renders Natural Earth polygons. D3 projects connection arcs and supplies a fallback when WebGL is unavailable. Cytoscape.js displays membership and trade paths. Recharts draws rankings.

The browser calls a loopback Express API. Node's pg pool connects to PostgreSQL as geonexus_app. Apache AGE runs in the same database. PostgreSQL preloads AGE when a session connects to this project database. Node never uses a superuser account. Graph reads use fixed Cypher query text. SQL parameters carry request values, and Zod validates years and codes.

## Relational model

A fresh v3 database has 17 atlas tables. Databases originating in v1 retain two retired tables without runtime access. The following diagram covers the active relationships. Sources also link to observations and events.

```mermaid
erDiagram
 REGIONS ||--o{ COUNTRIES : contains
 COUNTRIES ||--o{ ECONOMIC_INDICATORS : records
 COUNTRIES ||--o{ POPULATION_STATISTICS : records
 COUNTRIES ||--o{ MEMBERSHIPS : holds
 ORGANIZATIONS ||--o{ MEMBERSHIPS : includes
 COUNTRIES ||--o{ TRADE_STATISTICS : exports
 COUNTRIES ||--o{ TRADE_STATISTICS : receives
 COUNTRIES ||--o{ HISTORICAL_EVENTS : experiences
 SOURCES ||--o{ MEMBERSHIPS : supports
 SOURCES ||--o{ TRADE_STATISTICS : supports
 COUNTRIES ||--o{ GOVERNMENTS : has
 COUNTRIES ||--o{ EVENT_COUNTRIES : participates
 POLITICAL_EVENTS ||--o{ EVENT_COUNTRIES : includes
```

| Table | Key and purpose |
| --- | --- |
| regions | name. Reference group for each country |
| countries | code. Unique ISO2, map identifier and name. Capital, currency and pin coordinates |
| population_statistics | country, year. Annual population |
| economic_indicators | country, year. Nominal GDP in current USD |
| trade_statistics | exporter, destination, year. Directional merchandise exports in USD |
| organizations | code. Full organization name |
| memberships | country, org, since. Inclusive year range with optional end year |
| historical_events | id. Membership accession history from the initial import |
| sources | id. Source URL and retrieval date |
| governments | country and year. Political office, incumbent, party or governing arrangement, explanation and evidence |
| political_events | key. Event year, type, summary, citation URL and optional conflict ID |
| event_countries | event and country. Participation by a pilot country |
| audit_logs | id. Statement-level operation, timestamp and database role with no password data |
| diplomatic_relations, disputes, agreements, agreement_parties | Reserved schema for future sourced records. No claims or user-facing features have been seeded for these tables |

**Graph projection.** The geonet graph contains 27 Country and 8 Organization vertices, 62 MEMBER_OF edges and 3,104 EXPORTS_TO edges. A membership edge carries since and until. A missing end year maps to 9999. An export edge carries its year. The two endpoint codes plus year identify the SQL row. SQL remains authoritative for the dollar amount and source.

**Consistency.** During the bootstrap transaction, psql loads CSV records and calls atlas.refresh_graph(). For later export corrections, an administrator can call atlas.record_export within a transaction. It upserts an observation and rebuilds the small graph under table locks. The runtime role cannot perform these imports. Direct administrative edits require a refresh in the same transaction. Membership edits also require updating the historical event record. A full graph rebuild is suitable for this pilot and should be replaced with incremental updates for larger datasets.

**Query planning.** Composite keys prevent duplicate annual observations. Indexes cover inbound trade, annual export rankings and membership dates. The ranked_exports view uses DENSE_RANK. In this small dataset the planner may prefer a sequential scan. The benchmark compares identical distinct endpoint sets with a warm-up and ten alternating timed runs per depth. It measures end-to-end local query time, including driver overhead. No result establishes that one query language is universally faster.

## Data and limitations

| Data | Source and processing |
| --- | --- |
| GDP and population | [GDP](https://github.com/datasets/gdp/blob/master/data/gdp.csv) and [population](https://github.com/datasets/population/blob/master/data/population.csv) from World Bank data mirrors. Five years per country. Syria and Yemen use the [UN National Accounts Main Aggregates Database](https://unstats.un.org/unsd/snaama/Downloads) throughout for GDP because the World Bank mirror has gaps. Use [current USD workbook](https://unstats.un.org/unsd/amaapi/api/file/2), country IDs 760 and 887, Gross Domestic Product (GDP). These estimates can differ substantially by source and currency conversion. All series are rounded to whole units. |
| Merchandise exports | [IMF Direction of Trade Statistics via DBnomics](https://db.nomics.world/IMF/DOT). Annual TXG_FOB_USD series, 2020–2024. Values in millions of USD multiplied by 1,000,000 and rounded to the nearest dollar. Estimates may occur. Of 3,510 possible directed country-pair years, 3,104 had observations. The other 406 are omitted. |
| Memberships | [SCO](https://eng.sectsco.org/20210917/782639.html), [2017 accessions](https://eng.sectsco.org/20170615/299812.html), [Iran](https://eng.sectsco.org/20230908/UNGA-adopts-a-new-resolution-entitled-Cooperation-between-the-United-Nations-and-the-Shanghai-954979.html), [SAARC](https://www.saarc-sec.org/), [ASEAN](https://asean.org/about-asean/), [APEC](https://www.apec.org/who-we-are/our-members). Only full memberships in the pilot, recorded at year-end. |
| Geography | [Natural Earth via world-atlas](https://github.com/topojson/world-atlas), 1:50m, converted to GeoJSON. Names, capitals, currencies, broad regions and pin locations are manually curated static references. Boundaries are illustrative. |

Example trade series for auditing the Pakistan to China records [A.PK.TXG_FOB_USD.CN](https://api.db.nomics.world/v22/series/IMF/DOT/A.PK.TXG_FOB_USD.CN?observations=1). The 2024 observation in the bundled dataset is USD 2,301,854,267. The seed files preserve a snapshot. Upstream revisions may differ.

The proposal identified UN Comtrade as a planned source. The implemented pilot uses a single IMF series family because the preview requests to Comtrade did not provide complete, consistent coverage. The atlas shows export destinations, not physical transport routes or political alignment.

## Political data

A second AGE graph, **politics**, holds Country and Event vertices connected by INVOLVED_IN edges. The API uses Cypher to recover participants and joins on the event key to obtain SQL summaries. The map draws links only between pilot countries associated with the same event. A conflict with a non-state group appears in the country panel. No foreign counterpart is inferred. The Conflicts layer also colors other pilot countries with their own records that year. Network links show associations with the same record, including mediators and locations. The comparison timeline includes records from 2020 through the selected year.

The initial v2 graph is created by db/upgrade.sql and expanded by db/expand.sql. Re-running the installer does not overwrite the dataset. Changes to event participation require a coordinated migration of event_countries and the politics graph. The original export refresh procedure only rebuilds geonet.

### Scope and evidence

- **135 profiles** cover all 27 countries at the end of each year. The country reports in [Freedom in the World](https://freedomhouse.org/report/freedom-world) are identified by the following publication year. Additional sources are linked for selected transitions. The office and political arrangement are labeled separately. In Kazakhstan the label identifies the parliamentary majority. In Iran it describes the presidential camp and the profile also identifies the supreme leader. China's and Vietnam's profiles use the party general secretary.
- **88 annual conflict observations** derive from the [UCDP/PRIO Armed Conflict Dataset v25.1](https://ucdp.uu.se/downloads/ucdpprio/ucdp-prio-acd-251-csv.zip) and its [codebook](https://ucdp.uu.se/downloads/replication_data/2025_ucdp-prio-acd-251.pdf). Use the conflict ID and year in the app to trace a row. The selected period is 2020–2024. This selection includes state-based conflict records and additional war-level observations in Afghanistan and Myanmar, which appear as regional context without links. The intensity categories are 25–999 battle-related deaths and 1,000 or more in a single conflict-year. There are 16 war-level rows and 72 other armed-conflict rows. Repeated years are observations of the same conflict, not separate wars.
- **33 additional records** describe 18 diplomatic events, 14 agreement observations and one exchange of border strikes. The latter does not imply a UCDP war classification. Sources include the foreign ministries, Associated Press, Reuters and the [Australian RCEP chronology](https://www.dfat.gov.au/trade/agreements/in-force/rcep). RCEP signing and year-end participation are separate observations. Multi-country records include only the relevant pilot countries.
- The included JSON files contain the source URL for every government snapshot and event. Data was compiled on 17 December 2026. This is a historical classroom dataset, with selective coverage of diplomacy and conflict. It omits live news and political developments after 2024.

UCDP/PRIO dataset references include Gleditsch et al. (2002), [Armed Conflict 1946–2001](https://doi.org/10.1177/0022343302039005007), and the UCDP 2025 annual update linked from the [download centre](https://ucdp.uu.se/downloads/olddw.html).

## Middle East extension

The new files in data/middle-east augment the original v2 seed. scripts/expand.js encodes JSON for a temporary JSONB table and loads 2,460 additional IMF annual export observations via client COPY. db/expand.sql applies the extension and verifies coverage inside a transaction. A database advisory lock serializes concurrent upgrades. The unGDP source row marks a completed import. The existing 17-table schema did not need new permanent tables.

The region shortcut includes Iran and the 15 additions. It is a viewing convention. Country profiles retain distinct geographic regions, including North Africa for Egypt. PSE corresponds to West Bank and Gaza in the World Bank series and PS in IMF DOT. Jerusalem's final status is disputed. Office labels distinguish the Palestinian Authority from Gaza administration and Yemen's internationally recognized authorities from those in Sana’a. Political affiliations include governing houses where appropriate. All profiles describe year-end snapshots. The linked annual reports provide context. Event links identify locations, hosts and mediators as well as parties. For UCDP 234 and 426 the country tags PSE and LBN provide geographic context for the armed groups. They do not imply that either government was a belligerent.

Geonet now includes GCC, LAS, OIC and OPEC. Full membership is measured at year-end within 2020–24. For countries with earlier gaps or state succession, accession labels use the source chronology. Syria is counted in LAS from its return in 2023. [Its OIC suspension continued through 2024](https://new.oic-oci.org/Lists/ConferenceDocuments/Attachments/2723/FINAL%20DECISION%20on%20Syria%20FOR%20THE%20TWENTIETH%20EXTRAORDINARY%20CFM%204-3-2025.pdf). Qatar and Indonesia are excluded from OPEC for the entire window. The app does not reconstruct pre-2020 periods.

### Additional sources

- [UN Statistics Division · Current-price GDP (Syria and Yemen)](https://unstats.un.org/unsd/snaama/Downloads)
- [GCC · Foundation and members](https://gcc-sg.org/en/AboutUs/Pages/FoundingDay.aspx)
- [League of Arab States · Member chronology](https://www.opensocietyfoundations.org/uploads/ca527652-82a1-4416-80f0-b50424fdcc5f/league-arab-states-manual-20151125.pdf#page=12)
- [UN · Syria returns to the Arab League](https://documents.un.org/doc/undoc/gen/g23/155/49/pdf/g2315549.pdf#page=4)
- [Organisation of Islamic Cooperation · Member dates](https://www.oic-oci.org/en/members)
- [OPEC · Membership history through 2024](https://opec.org/assets/assetdb/children-book-english-1.pdf#page=57)
- [UCDP/PRIO · Armed Conflict Dataset 25.1](https://ucdp.uu.se/downloads/olddw.html)
- [Freedom House · Annual country reports](https://freedomhouse.org/report/freedom-world)
