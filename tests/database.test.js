import { test, after } from "node:test";
import assert from "node:assert/strict";
import { pool, health, snapshot, compare, paths, rows } from "../server/db.js";
after(() => pool.end());
test("least-privileged runtime and matching graph counts", async () => {
  const h = await health();
  assert.equal(h.current_user, "geonexus_app");
  assert.equal(h.flows, h.edges);
  assert.equal(
    (
      await rows(
        "SELECT has_table_privilege(current_user,'atlas.countries','delete') AS can_delete",
      )
    )[0].can_delete,
    false,
  );
});
test("27 profiles and real data for every indicator in 2020–24", async () => {
  for (let y = 2020; y <= 2024; y++) {
    const d = await snapshot(y);
    assert.equal(d.countries.length, 27);
    assert(d.countries.every((c) => c.gdp > 0 && c.population > 0));
  }
});
test("year-end SCO membership is date-sensitive", async () => {
  for (const [country, year] of [["IRN", 2023]]) {
    for (const y of [year - 1, year])
      assert.equal(
        (await snapshot(y)).members.some(
          (m) => m.country === country && m.org === "SCO",
        ),
        y === year,
      );
  }
});
test("hybrid query agrees with relational join and USD ranking", async () => {
  const result = await compare("PAK", "IND", 2022);
  const sql =
    await rows(`SELECT a.destination market,a.usd::float8 a,b.usd::float8 b,(a.usd+b.usd)::float8 total
 FROM trade_statistics a JOIN trade_statistics b USING(year,destination)
 WHERE a.exporter='PAK' AND b.exporter='IND' AND a.year=2022 AND a.usd>0 AND b.usd>0 ORDER BY total DESC`);
  assert.deepEqual(result, sql);
  assert(result.length > 0);
});
test("every third link is in the selected year, with no loop to the origin", async () => {
  const routes = await paths("PAK", 2024);
  assert(
    routes.length > 0 &&
      routes.every((r) => r.y === 2024 && r.destination !== "PAK"),
  );
});

test("one sourced government for each country and year", async () => {
  for (let year = 2020; year <= 2024; year++) {
    const d = await snapshot(year);
    assert.equal(new Set(d.governments.map((g) => g.country)).size, 27);
    assert(
      d.governments.every(
        (g) =>
          g.year === year && g.url.startsWith("https://") && g.bloc && g.leader,
      ),
    );
    assert(d.politics.every((e) => e.year >= 2020 && e.year <= year));
  }
});
test("caretaker and interim records are distinct", async () => {
  const a = await snapshot(2023),
    b = await snapshot(2024);
  assert.match(
    a.governments.find((g) => g.country === "PAK").office,
    /Caretaker/,
  );
  assert.match(b.governments.find((g) => g.country === "BGD").bloc, /Interim/);
});
test("AGE event participants equal SQL participants for all records", async () => {
  const d = await snapshot(2024);
  assert.equal(d.politics.length, 121);
  const result = await rows("SELECT event,country FROM event_countries");
  for (const e of d.politics)
    assert.deepEqual(
      e.actors,
      result
        .filter((r) => r.event === e.key)
        .map((r) => r.country)
        .sort(),
    );
});
test("war threshold and state pair distinctions", async () => {
  const { politics: p } = await snapshot(2024);
  assert.equal(
    p.find((e) => e.ucdp === 404 && e.year === 2023).kind,
    "Armed conflict",
  );
  assert.equal(p.find((e) => e.ucdp === 404 && e.year === 2024).kind, "War");
  assert.deepEqual(p.find((e) => e.kind === "Border strikes").actors, [
    "IRN",
    "PAK",
  ]);
  assert(
    p.some(
      (e) =>
        e.ucdp === 218 &&
        e.year === 2020 &&
        e.actors.includes("IND") &&
        e.actors.includes("PAK"),
    ),
  );
});

test("Middle East statistics and geographic keys cover five complete years", async () => {
  const added =
    "SAU ARE QAT KWT BHR OMN IRQ SYR LBN JOR PSE ISR YEM TUR EGY".split(" ");
  for (let year = 2020; year <= 2024; year++) {
    const d = await snapshot(year);
    assert.equal(new Set(d.countries.map((c) => c.map_id)).size, 27);
    for (const iso of added) {
      const c = d.countries.find((c) => c.code === iso);
      assert(c?.population > 0 && c?.gdp > 0);
      assert(d.trade.some((t) => t.exporter === iso));
      assert(
        d.governments
          .find((g) => g.country === iso)
          ?.url.startsWith("https://"),
      );
    }
  }
});
test("Syria returns to LAS in 2023 and GCC contains exactly six states", async () => {
  for (let year = 2020; year <= 2024; year++) {
    const d = await snapshot(year),
      members = (org) =>
        d.members
          .filter((m) => m.org === org)
          .map((m) => m.country)
          .sort();
    assert.deepEqual(members("GCC"), [
      "ARE",
      "BHR",
      "KWT",
      "OMN",
      "QAT",
      "SAU",
    ]);
    assert.equal(members("LAS").includes("SYR"), year >= 2023);
    assert.equal(members("OIC").includes("SYR"), false);
    assert.equal(members("OPEC").includes("QAT"), false);
    assert.equal(members("OPEC").includes("ARE"), true);
    assert.equal(members("OIC").includes("PAK"), true);
  }
});
test("New governments and updated event links reflect year-end changes", async () => {
  const a = await snapshot(2021),
    b = await snapshot(2024);
  assert.match(
    a.governments.find((g) => g.country === "ISR").leader,
    /Bennett/,
  );
  assert.match(b.governments.find((g) => g.country === "SYR").leader, /Bashir/);
  assert.deepEqual(b.politics.find((e) => e.key === "meRiyadh").actors, [
    "CHN",
    "IRN",
    "SAU",
  ]);
  for (const [id, actors] of [
    [234, ["ISR", "PSE"]],
    [426, ["ISR", "LBN"]],
    [14609, ["IRN", "ISR"]],
  ]) {
    const events = b.politics.filter((e) => e.ucdp === id);
    assert(events.length > 0);
    for (const e of events) assert.deepEqual(e.actors, actors);
  }
});
test("Every directed export key agrees across AGE and SQL, including multiplicity", async () => {
  const [r] = await rows(`WITH g AS (
 SELECT trim('"' FROM a::text) exporter,trim('"' FROM b::text) destination,y::text::int AS year
 FROM cypher('geonet',$$MATCH (c:Country)-[e:EXPORTS_TO]->(d:Country) RETURN c.code,d.code,e.year$$) AS t(a agtype,b agtype,y agtype)
 ), s AS (SELECT exporter,destination,year FROM trade_statistics WHERE usd>0)
 SELECT (SELECT count(*)::int FROM (TABLE s EXCEPT ALL TABLE g) a) missing,
 (SELECT count(*)::int FROM (TABLE g EXCEPT ALL TABLE s) b) extra`);
  assert.deepEqual(r, { missing: 0, extra: 0 });
});
test("Saudi and Emirati shared markets agree with SQL, GCC paths have an exporter", async () => {
  const a = await compare("SAU", "ARE", 2024);
  const b = await rows(
    `SELECT p.destination market,p.usd::float8 a,i.usd::float8 b,(p.usd+i.usd)::float8 total FROM trade_statistics p JOIN trade_statistics i USING(year,destination) WHERE p.year=2024 AND p.exporter='SAU' AND i.exporter='ARE' AND p.usd>0 AND i.usd>0 ORDER BY total DESC`,
  );
  assert.deepEqual(a, b);
  assert(a.some((t) => t.market === "CHN"));
  const routes = await paths("SAU", 2024);
  assert(
    routes.some(
      (r) => r.org === "GCC" && r.partner === "ARE" && r.destination === "IND",
    ),
  );
});
