import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";

export function service(file, verified = new Set()) {
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE IF NOT EXISTS votes(
 actor TEXT NOT NULL, target TEXT NOT NULL, value INTEGER NOT NULL,
 PRIMARY KEY(actor,target)) WITHOUT ROWID`);
  const add = db.prepare("INSERT OR IGNORE INTO votes VALUES(?,?,?)");
  const remove = db.prepare("DELETE FROM votes WHERE actor=? AND target=?");
  const server = createServer((req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    const fail = (code) => {
      res.writeHead(code);
      res.end("{}");
    };
    const token = /^Bearer ([a-f0-9-]{36})$/.exec(
      req.headers.authorization ?? "",
    )?.[1];
    if (!token || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(token))
      return fail(401);
    const actor = createHash("sha256").update(token).digest("hex");
    const id = /^\/([1-9]\d{0,19})$/.exec(req.url)?.[1];
    try {
      if (id && req.method === "DELETE") remove.run(actor, id);
      else if (
        id &&
        req.method === "PUT" &&
        ["ai", "human"].includes(req.headers["x-vote"])
      ) {
        add.run(actor, id, req.headers["x-vote"] === "ai" ? 1 : -1);
      } else if (req.method !== "GET" || req.url !== "/") return fail(400);
      const votes = {};
      for (const row of db.prepare("SELECT * FROM votes").iterate()) {
        const t = (votes[row.target] ??= {
          yes: 0,
          no: 0,
          anonymous: 0,
          mine: null,
        });
        if (row.actor === actor) t.mine = row.value === 1 ? "ai" : "human";
        if (verified.has(row.actor)) t[row.value === 1 ? "yes" : "no"]++;
        else t.anonymous += row.value;
      }
      res.end(JSON.stringify({ votes, verified: verified.has(actor) }));
    } catch {
      fail(500);
    }
  });
  server.on("close", () => db.close());
  return server;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  service(
    "community.sqlite",
    new Set((process.env.VERIFIED_HASHES ?? "").split(",")),
  ).listen(37841, "127.0.0.1", () =>
    console.log("BiliHuman http://127.0.0.1:37841"),
  );
}
