import { readFileSync } from "node:fs";
const read = (p) => readFileSync(p, "utf8").replaceAll("\r", "").trimEnd();
console.log(
  read("db/seed.sql").replace(
    /^\\copy (.+) FROM '([\w/.]+)' CSV HEADER$/gm,
    (_, columns, file) =>
      "COPY " + columns + " FROM STDIN CSV HEADER;\n" + read(file) + "\n\\.",
  ),
);
