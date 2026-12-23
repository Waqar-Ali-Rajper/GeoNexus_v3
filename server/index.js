import express from "express";
import { health, snapshot, compare, paths } from "./db.js";
import { z } from "zod";
const app = express(),
  year = z.coerce.number().int().min(2020).max(2024),
  iso = z.string().regex(/^[A-Z]{3}$/);
app.disable("x-powered-by");
app.use(express.json({ limit: "12kb" }));
app.use("/api", (_, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.get("/api/health", async (_, res) => res.json(await health()));
app.get("/api/atlas/:year", async (req, res) =>
  res.json(await snapshot(year.parse(req.params.year))),
);
app.get("/api/compare/:a/:b/:year", async (req, res) => {
  const {
    a,
    b,
    year: y,
  } = z.object({ a: iso, b: iso, year }).parse(req.params);
  if (a === b)
    return res.status(400).json({ error: "Choose two different countries." });
  res.json(await compare(a, b, y));
});
app.get("/api/paths/:country/:year", async (req, res) =>
  res.json(
    await paths(iso.parse(req.params.country), year.parse(req.params.year)),
  ),
);
app.use("/api", (_, res) =>
  res.status(404).json({ error: "Unknown endpoint." }),
);
app.use(express.static("dist"));
app.use((e, req, res, next) => {
  if (e instanceof z.ZodError || e.code === "23503" || e.status === 400)
    return res.status(400).json({ error: "Check the submitted values." });
  console.error(e.message);
  res.status(500).json({
    error: "Database request failed. Run npm run check in the project folder.",
  });
});
const port = process.argv.includes("--test-port")
  ? 0
  : Number(process.env.PORT || 4100);
console.log(await health());
const listener = app.listen(port, "127.0.0.1", () =>
  console.log("GeoNexus  http://127.0.0.1:" + listener.address().port),
);
