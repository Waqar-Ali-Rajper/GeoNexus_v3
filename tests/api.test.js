import { test, before, after } from "node:test";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { pool } from "../server/db.js";
let child, server;
before(async () => {
  // Use a separate loopback port to avoid interfering with the user's running demo.
  child = spawn(process.execPath, ["server/index.js", "--test-port"], {
    stdio: ["ignore", "pipe", "inherit"],
  });
  server = await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Error("API startup timed out")),
      12000,
    );
    child.stdout.on("data", (buf) => {
      const m = buf.toString().match(/http:\/\/127\.0\.0\.1:\d+/);
      if (m) {
        clearTimeout(timer);
        resolve(m[0] + "/api/");
      }
    });
    child.on("exit", () => {
      clearTimeout(timer);
      reject(Error("API stopped"));
    });
  });
});
after(async () => {
  child?.kill();
  await pool.end();
});
test("reject unknown year, invalid codes and comparisons with self", async () => {
  for (const suffix of [
    "atlas/2025",
    "atlas/2019",
    "compare/PAK/IND/2017",
    "paths/PAK/2018",
    "compare/PAK/PAK/2024",
    "paths/123/2024",
  ]) {
    assert.equal((await fetch(server + suffix)).status, 400);
  }
});
test("sign-in and bookmarks are removed", async () => {
  assert.equal((await fetch(server + "bookmarks")).status, 404);
  assert.equal(
    (await fetch(server + "auth/login", { method: "POST" })).status,
    404,
  );
});
test("public endpoints serve the live database", async () => {
  const get = async (path) => {
    const r = await fetch(server + path);
    assert.equal(r.status, 200);
    return r.json();
  };
  assert.equal((await get("atlas/2024")).countries.length, 27);
  assert((await get("compare/PAK/IND/2022")).some((t) => t.market === "CHN"));
  assert((await get("paths/PAK/2024")).some((t) => t.org === "SCO"));
});
