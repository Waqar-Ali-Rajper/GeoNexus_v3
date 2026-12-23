import { pool, rows } from "../server/db.js";
import assert from "node:assert/strict";
// Same directed graph, same start and year. Exclude repeated vertices in both versions.
const sql = `WITH RECURSIVE links(a,b,step) AS (
 SELECT country,org,1 FROM memberships WHERE since<=2024 AND coalesce(until,9999)>=2024
 UNION ALL SELECT org,country,2 FROM memberships WHERE since<=2024 AND coalesce(until,9999)>=2024
 UNION ALL SELECT exporter,destination,3 FROM trade_statistics WHERE year=2024 AND usd>0
), walk(id,depth,seen) AS (
 SELECT 'PAK'::text,0,ARRAY['PAK'::text]
 UNION ALL SELECT b,depth+1,seen||b FROM walk JOIN links ON a=id AND step=depth+1
 WHERE depth<$1 AND NOT b=ANY(seen)
) SELECT DISTINCT id FROM walk WHERE depth=$1 ORDER BY id`;
const patterns = [
  '(p:Country {code:"PAK"})-[e:MEMBER_OF]->(o:Organization)',
  "<-[f:MEMBER_OF]-(c:Country)",
  "-[t:EXPORTS_TO]->(d:Country)",
];
const tests = [
  "e.since<=2024 AND e.until>=2024",
  "c.code<>p.code AND f.since<=2024 AND f.until>=2024",
  "t.year=2024 AND d.code<>p.code AND d.code<>c.code",
];
const median = (times) => {
  times.sort((a, b) => a - b);
  return +((times[4] + times[5]) / 2).toFixed(3);
};
const results = [];
try {
  for (const depth of [1, 2, 3]) {
    const query = `SELECT DISTINCT trim('"' from val::text) id FROM cypher('geonet',$$
 MATCH ${patterns.slice(0, depth).join("")} WHERE ${tests.slice(0, depth).join(" AND ")}
 RETURN ${["o", "c", "d"][depth - 1]}.code $$) AS g(val agtype) ORDER BY id`;
    const methods = [() => rows(sql, [depth]), () => rows(query)];
    const times = [[], []];
    for (let i = 0; i <= 10; i++) {
      const out = [];
      for (const n of i % 2 ? [0, 1] : [1, 0]) {
        const start = performance.now();
        out[n] = await methods[n]();
        if (i) times[n].push(performance.now() - start);
      }
      assert.deepEqual(out[0], out[1]);
      if (!i) results.push({ depth, endpoints: out[0].length });
    }
    Object.assign(results.at(-1), {
      sql_ms: median(times[0]),
      age_ms: median(times[1]),
    });
  }
  console.log(
    "PAK, 2024 · identical endpoint sets · 10 runs after warm-up · median client time",
  );
  console.table(results);
} finally {
  await pool.end();
}
