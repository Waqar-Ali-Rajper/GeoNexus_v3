import pg from "pg";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
if (existsSync(".env")) {
  const config = parseEnv(readFileSync(".env", "utf8"));
  for (const key of [
    "PGUSER",
    "PGHOST",
    "PGDATABASE",
    "PGPORT",
    "PGPASSWORD",
    "PORT",
  ])
    if (config[key]) process.env[key] = config[key];
}
if (
  process.env.PGUSER !== "geonexus_app" ||
  process.env.PGDATABASE !== "geonexus"
)
  throw Error(
    "Use bash scripts/setup.sh first. The API requires the geonexus_app role.",
  );
export const pool = new pg.Pool({ max: 6, connectionTimeoutMillis: 5000 });
pool.on("error", (e) => console.error("Idle connection:", e.message));
export async function rows(sql, args = []) {
  return (await pool.query(sql, args)).rows;
}
export async function health() {
  const [r] = await rows(
    "SELECT current_user, (SELECT extversion FROM pg_extension WHERE extname='age') age, (SELECT count(*)::int FROM countries) countries,(SELECT count(*)::int FROM trade_statistics WHERE usd>0) flows, v::text::int edges FROM cypher('geonet',$$ MATCH ()-[e:EXPORTS_TO]->() RETURN count(e) $$) AS g(v agtype)",
  );
  if (!r.age || r.countries !== 27 || r.flows !== r.edges)
    throw Error("Graph and relational counts do not match");
  return r;
}
// No HTTP string enters Cypher. Graph queries are constants; filters bind on the SQL side.
export async function snapshot(year) {
  const [
    countries,
    members,
    trade,
    organizations,
    sources,
    events,
    governments,
    politics,
  ] = await Promise.all([
    rows(
      `SELECT c.*, p.population::float8 population, e.gdp::float8 gdp
 FROM countries c LEFT JOIN population_statistics p ON p.country=c.code AND p.year=$1
 LEFT JOIN economic_indicators e ON e.country=c.code AND e.year=$1 ORDER BY c.name`,
      [year],
    ),
    rows(
      `WITH edges AS (SELECT trim('"' from a::text) country,trim('"' from b::text) org,s::text::int since,u::text::int last_year
 FROM cypher('geonet',$$ MATCH (a:Country)-[e:MEMBER_OF]->(b:Organization) RETURN a.code,b.code,e.since,e.until $$)
 AS g(a agtype,b agtype,s agtype,u agtype))
 SELECT m.* FROM edges JOIN memberships m USING(country,org,since)
 WHERE $1 BETWEEN since AND last_year ORDER BY org,country`,
      [year],
    ),
    rows(
      "SELECT exporter,destination,usd::float8 usd,position::int position FROM ranked_exports WHERE year=$1 ORDER BY usd DESC",
      [year],
    ),
    rows("SELECT * FROM organizations ORDER BY code"),
    rows("SELECT * FROM sources ORDER BY id"),
    rows(
      "SELECT * FROM historical_events WHERE year BETWEEN 2020 AND $1 ORDER BY year DESC",
      [year],
    ),
    rows("SELECT * FROM governments WHERE year=$1 ORDER BY country", [year]),
    rows(
      `WITH participation AS (
       SELECT trim('"' from eventkey::text) id, trim('"' from nation::text) country
       FROM cypher('politics',$$ MATCH (c:Country)-[:INVOLVED_IN]->(e:Event) RETURN e.uid,c.code $$)
        AS g(eventkey agtype,nation agtype))
       SELECT e.*,coalesce(array_agg(p.country ORDER BY p.country) FILTER(WHERE p.country IS NOT NULL),ARRAY[]::text[]) actors
       FROM political_events e LEFT JOIN participation p ON e.key=p.id
       WHERE e.year BETWEEN 2020 AND $1 GROUP BY e.key ORDER BY e.year DESC,e.kind DESC,e.title`,
      [year],
    ),
  ]);
  return {
    year,
    countries,
    members,
    trade,
    organizations,
    sources,
    events,
    governments,
    politics,
  };
}
export async function compare(a, b, y) {
  // The graph identifies shared destinations. SQL supplies the exact values and ranking.
  return rows(
    `WITH paths AS (
 SELECT trim('"' from x::text) first_code,trim('"' from z::text) second_code,
 trim('"' from dest::text) market,yr::text::int yr_num
 FROM cypher('geonet',$$
 MATCH (a:Country)-[e:EXPORTS_TO]->(m:Country)<-[f:EXPORTS_TO]-(b:Country)
 WHERE e.year=f.year AND a.code<>b.code RETURN a.code,b.code,m.code,e.year
 $$) AS g(x agtype,z agtype,dest agtype,yr agtype))
 SELECT market,t.usd::float8 a,u.usd::float8 b,(t.usd+u.usd)::float8 total
 FROM paths JOIN trade_statistics t ON (t.exporter,t.destination,t.year)=(first_code,market,yr_num)
 JOIN trade_statistics u ON (u.exporter,u.destination,u.year)=(second_code,market,yr_num)
 WHERE first_code=$1 AND second_code=$2 AND yr_num=$3 ORDER BY total DESC`,
    [a, b, y],
  );
}
export async function paths(code, year) {
  return rows(
    `WITH routes AS (
 SELECT trim('"' from x::text) origin, trim('"' from o::text) org,trim('"' from z::text) partner,
 trim('"' from dest::text) destination, yr::text::int y
 FROM cypher('geonet',$$
 MATCH (a:Country)-[e:MEMBER_OF]->(o:Organization)<-[f:MEMBER_OF]-(b:Country)-[t:EXPORTS_TO]->(d:Country)
 WHERE a.code<>b.code AND a.code<>d.code AND e.since<=t.year AND f.since<=t.year AND e.until>=t.year AND f.until>=t.year
 RETURN a.code,o.code,b.code,d.code,t.year
 $$) AS g(x agtype,o agtype,z agtype,dest agtype,yr agtype))
 SELECT r.*,t.usd::float8 usd FROM routes r JOIN trade_statistics t ON
 (t.exporter,t.destination,t.year)=(r.partner,r.destination,r.y) WHERE origin=$1 AND y=$2 ORDER BY t.usd DESC,org`,
    [code, year],
  );
}
