import { readFileSync } from "node:fs";
const sql = readFileSync("db/upgrade.sql", "utf8");
const inserts = ["governments", "events"].map((k) => {
  const payload = Buffer.from(
    JSON.stringify(JSON.parse(readFileSync("data/" + k + ".json", "utf8"))),
  ).toString("base64");
  return (
    "INSERT INTO import_records VALUES('" +
    k +
    "',convert_from(decode('" +
    payload +
    "','base64'),'UTF8')::jsonb);"
  );
});
console.log(sql.replace("-- IMPORT_JSON", inserts.join("\n")));
