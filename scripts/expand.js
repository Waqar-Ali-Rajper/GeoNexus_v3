// Emit SQL to the administrator's psql session. Only packaged files are read.
import { readFileSync } from "node:fs";
const read = (name) => readFileSync(name, "utf8");
const base = "data/middle-east/";
const records = Object.fromEntries(
  [
    "countries",
    "sources",
    "organizations",
    "memberships",
    "population",
    "gdp",
    "governments",
    "events",
  ].map((k) => [k, JSON.parse(read(base + k + ".json"))]),
);
// Identify the v2 records whose scope changes, to guard against overwriting a local edit.
const updates = new Set(records.events.map((e) => e.key));
records.previous = JSON.parse(read("data/events.json")).filter((e) =>
  updates.has(e.key),
);
const payload = Buffer.from(JSON.stringify(records)).toString("base64");
const csv = read(base + "trade.csv")
  .replaceAll("\r", "")
  .trimEnd();
if (
  !csv
    .split("\n")
    .slice(1)
    .every((row) => /^[A-Z]{3},[A-Z]{3},202[0-4],\d+$/.test(row))
)
  throw Error("Invalid export row");
console.log(
  read("db/expand.sql")
    .replace(
      "-- PAYLOAD",
      () =>
        `INSERT INTO expansion VALUES(convert_from(decode('${payload}','base64'),'UTF8')::jsonb);`,
    )
    .replace(
      "-- TRADE",
      () =>
        `COPY incoming_trade(exporter,destination,year,usd) FROM STDIN CSV HEADER;\n${csv}\n\\.`,
    ),
);
