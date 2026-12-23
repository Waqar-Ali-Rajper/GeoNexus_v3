import { health, snapshot, compare, paths, pool } from "../server/db.js";
import assert from "node:assert/strict";
try {
  console.table([await health()]);
  const [a, b, c] = await Promise.all([2022, 2023, 2024].map(snapshot));
  for (const code of ["IRN"]) {
    const has = (d) =>
      d.members.some((m) => m.org === "SCO" && m.country === code);
    assert(!has(a) && has(b));
  }
  assert.equal(c.members.length, 62);
  assert.equal(c.organizations.length, 8);
  assert(!a.members.some((x) => x.org === "LAS" && x.country === "SYR"));
  assert(b.members.some((x) => x.org === "LAS" && x.country === "SYR"));
  assert.equal(c.governments.length, 27);
  assert.equal(c.politics.length, 121);
  assert(c.politics.some((e) => e.kind === "War" && e.actors.includes("PAK")));
  const common = await compare("PAK", "IND", 2022);
  assert(common.some((r) => r.market === "CHN"));
  const p = await paths("PAK", 2024);
  assert(
    p.some(
      (r) => r.partner === "CHN" && r.org === "SCO" && r.destination === "JPN",
    ),
  );
  console.log(
    "PASS · historical membership, shared exports and 3-link traversal",
  );
} finally {
  await pool.end();
}
